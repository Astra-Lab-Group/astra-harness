# 凭据：同一个保险库缝上的两个域

[English](credentials.md) | 中文

状态：草案

## 范围

本文档固定**哪个域持有哪些秘密**、保险库后端必须实现什么、以及后端无法交付时发生什么。它也记下这个拆分为什么存在——因为上游的单一服务名正是它偏离的地方。

## 拆分：谁读这个秘密

一条规则决定每一个归属：**谁读这个值**。

| 读者 | 域 | 服务 | 持有 |
|:--|:--|:--|:--|
| harness 自己，为它自己的事务 | `@astra-lab-group/astra-dsh-keyring` | `ctx.keyring`（同时响应 `ctx.credentials`） | OAuth 授权、浏览器会话签名密钥、提供者 API key、后端的解锁密码 |
| 智能体，代表模型 | `@astra-lab-group/astra-dsh-credentials` | `ctx.agentCredentials` | 模型通过 `credential` 工具按名索取的凭据 |

任何代表模型运行的组件都不读 keyring，任何 harness 子系统也不读智能体域。一个能读到 harness 授权的模型，就能把它当成自己的用——这正是拆分存在的全部理由。

keyring 故意响应两个名字。上游只发一个服务 `credentials`，而它的每个消费者都是 harness 子系统，所以那些消费者都注入 `credentials`。keyring 除了 `keyring` 也以这个名字提供——同一个实例，于是上游消费者无需自己的 fork 就能到达 harness 域。智能体域因此不能占用 `credentials`，它以 `agentCredentials` 挂载，一个没有上游行使用的名字。

## 上游提供什么，不提供什么

上游只发一个服务 `dsh-credentials`，声明两个密钥空间：`CredentialRef`（「这个环境变量名后面是什么」）和 `CredentialKey`（「本插件为这个 id 持有什么凭据」）。它随附的提供者 `dsh-credentials-local` 在四个环境层上实现了这两者。

这两个空间描述的都是 **harness 自己的**秘密——因为上游只有一个服务，而它的每一个消费者都是 harness 子系统。本发行版把它们拆开：引用空间留在智能体域，记录空间归 keyring。

缝本身的语义——按操作解析、「空存储值等于处处不存在」、`CredentialInfo` 可安全用于配置界面——归上游，本文不重述。

## 两个域

| 包 | 角色 |
|:--|:--|
| `@astra-lab-group/astra-dsh-vault` | 两个域共用的缝：`VaultBackend` 契约、`VaultHub` 注册表、以及内置的 `local` 后端 |
| `@astra-lab-group/astra-dsh-keyring` | harness 域：条目与记录，寻址方式保证两者读不到对方的载荷 |
| `@astra-lab-group/astra-dsh-credentials` | 智能体域：只有引用，加上 `credential` 工具 |

两个域都在 hub 上指名一个后端。部署可以把它们指向同一个介质——后端就是介质，一个库里同时放两者是寻常情形——各自域的命名空间前缀就是在那里把它们分开的东西：

| 域 | 条目命名空间 | 记录命名空间 |
|:--|:--|:--|
| keyring | `harness:<name>` | `record:<scope>/<id>` |
| credentials | `agent:<ref>` | ——（没有记录空间） |

智能体域故意没有记录空间。记录是拥有它的插件写入并读回的结构化值（OAuth 授权、令牌刷新），而本 harness 里每一个这样的拥有者都是 harness 的子系统。智能体按名索取一个值并得到它；它不持有结构化授权。

## 扩展点

```ts
import type { ResolvedSecret, VaultCapabilities, VaultOptions } from '@astra-lab-group/astra-dsh-vault'

interface VaultBackend {
  /** Stable id used in composition, e.g. `local`, `keepassxc`. */
  readonly id: string
  /** Declared matrix; the seam validates requests against it at load. */
  readonly capabilities: VaultCapabilities
  /** Unlock and warm up. Failure resolves to "unconfigured", never a crash. */
  init(options: VaultOptions): Promise<void>
  /** Resolve one name. Per call; staleness is the backend's concern. */
  resolve(name: string): Promise<ResolvedSecret | undefined>
  /** Describe without exposing values — configured state and source only. */
  describe(name: string): Promise<VaultDescription>
  /** Store one value, when the backend declares `write`. */
  set?(name: string, value: string): Promise<void>
  /** Remove one name, when the backend declares `write`. */
  unset?(name: string): Promise<void>
  /** Every name the backend holds, when it declares `list`. */
  list?(): Promise<readonly string[]>
  /** Release locks, sessions and temp files. */
  close(): Promise<void>
}
```

后端收到的是**带命名空间的名字**（`agent:GITHUB_PAT`、`record:llm-pi-ai/anthropic`、`harness:model.api-key`），它不解释这个名字：命名空间是域的，一个学会了这些前缀的后端就是一个知道是哪个域在问的后端。

## 字段种类与值形状

缝传递一套通用词汇；后端把它映射到自己的工具：

| 种类 | 含义 | 值形状 |
|:--|:--|:--|
| `attribute` | 具名自定义字段（本家约定的主通道） | string |
| `login` | 条目的用户名或密码 | string |
| `attachment` | 具名二进制附件 | 导出临时文件的**路径**（0600） |
| `totp` | 解析时计算的一次性密码 | string |

后端不具备的能力在矩阵里是 `false`；请求它的组合在加载期失败。后端声明，缝从不假设。

## 谁管什么

| 事项 | 归属 |
|:--|:--|
| `VaultBackend` 契约、hub、以及内置的 `local` 后端 | `@astra-lab-group/astra-dsh-vault` |
| 一个值落在哪个命名空间下、以及拆分本身 | 各自的域 |
| 解锁策略、种子属性名、会话生命周期、脏读检查 | 后端 |
| 热更新意图（「变更能到达下一次操作」） | 后端，写进它的契约 |

热更新规则按后端重述而非全局强制：一个 KeePass 后端可以 stat 数据库文件并在变化时重读，另一个可以每次调用重新拉取——两者都满足该意图，各自的契约说明它做的是哪一种。

## 失败语义

| 情形 | 结果 |
|:--|:--|
| 解锁失败或保险库不存在 | 后端报告未配置；启动继续 |
| 请求的字段种类不支持 | 加载失败，并指明该种类 |
| 后端 resolve 抛错 | 域把它当作未配置并记日志 |
| 只读后端被要求 `set`/`unset` | 后端抛错；`describe` 报 `writable=false` |

解锁失败从不阻塞启动，也从不暴露值。

## 非目标

- **智能体域没有记录空间。** 记录归 harness keyring；见上面的拆分。
- **不支持 passkey。** 调研过的每个 CLI 都能存但读不出 passkey。
- **不把明文缓存到磁盘。** 值只存在于内存与保险库中。

## 移除条件

当保险库缝有了稳定的已发布形状、且拆分已记录在各域自己的 README 中时，把本文档并入 `@astra-lab-group/astra-dsh-vault` 自己的契约。
