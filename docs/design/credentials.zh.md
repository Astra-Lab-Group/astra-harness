# 凭据：保险库后端扩展点

[English](credentials.md) | 中文

状态：草案

## 范围

本文档固定保险库后端如何接入凭据缝、双方各管什么、以及后端无法交付时发生什么。缝本身的语义——引用、按操作解析、两个密钥空间——归上游；"空存储值等于处处不存在"这类规则也归上游。

## 上游提供什么

`dsh-credentials` 定义了 `CredentialProvider` 服务（一个名字固定的 Cordis 单例），覆盖两个密钥空间：`CredentialRef` 回答"这个环境变量名后面是什么"，`CredentialKey` 回答"本插件为这个 id 持有什么凭据"。`dsh-credentials-local` 用四个环境层（`env`、`file`、`project-env`、`user-env`）实现了它，是随附的提供者。

消费者每次操作都重新解析、绝不跨操作缓存——这次按操作的读取就是热更新机制。

## 本发行版新增什么

上游的服务名是单例，且随附的提供者直接继承缝，所以挂载第二个提供者会**替换**第一个。本发行版因此对缝做一次 fork：

| 包 | 角色 |
|:--|:--|
| `@astra-lab-group/astra-dsh-credentials` | 缝 + 保险库后端扩展点 + `保险库 → 本地` 的查询链 |
| `astra-dsh-credentials-local` | 从 `dsh-credentials-local` 吸收的四个环境层（`env`、`file`、`project-env`、`user-env`），查询链的本地委托 |
| `astra-dsh-credentials-keepassxc` | 第一个保险库后端（KeePassXC），很薄：只料理自己的约定 |

fork 不学习任何具体保险库。一切工具相关的细节——TOTP 种子属性名、附件导出、会话生命周期、脏读检查——都归声明该能力的后端。

## 扩展点

```ts
import type { CredentialInfo, CredentialRef } from '@astra-lab-group/astra-dsh-credentials/types'
import type { ResolvedCredential } from '@astra-lab-group/astra-dsh-credentials'
import type { VaultCapabilities, VaultOptions } from '@astra-lab-group/astra-dsh-credentials'

interface VaultBackend {
  /** Stable id used in composition, e.g. `keepassxc`. */
  readonly id: string
  /** Declared matrix; the seam validates requests against it at load. */
  readonly capabilities: VaultCapabilities
  /** Unlock and warm up. Failure resolves to "unconfigured", never a crash. */
  init(options: VaultOptions): Promise<void>
  /** Resolve one reference. Per call; staleness is the backend's concern. */
  resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined>
  /** Describe without exposing values — configured state and source only. */
  describe(ref: CredentialRef): Promise<CredentialInfo>
  /** Release locks, sessions and temp files. */
  close(): Promise<void>
}
```

## 字段种类与值形态

缝传递通用词汇表；后端把它映射到自己的工具：

| 种类 | 含义 | 值形态 |
|:--|:--|:--|
| `attribute` | 具名自定义字段（house 约定的主通道） | 字符串 |
| `login` | 条目的 username 或 password | 字符串 |
| `attachment` | 具名二进制附件 | 导出临时文件（0600）的**路径** |
| `totp` | 在解析时现算的一次性密码 | 字符串 |

后端不具备的能力在其矩阵中为 `false`；组合请求了它 → 加载失败。后端声明，缝绝不假设。

## 谁管什么

| 关注点 | 归属 |
|:--|:--|
| 查询链顺序（`保险库 → 本地`）与加载期校验 | fork（`@astra-lab-group/astra-dsh-credentials`） |
| 环境回落层（`env`、`file`、`project-env`、`user-env`） | fork |
| 解锁策略、种子属性名、会话生命周期、脏读 | 后端 |
| 热更新意图（"一次更改在下一个操作可见"） | 后端，写进自己的契约 |

热更新规则按后端复述而非全局强制：KeePass 后端可以 stat 库文件、变更才重读，另一个后端可以每次现取——两者都满足意图，各自契约写明自己做的是哪种。

## 失败语义

| 情形 | 结果 |
|:--|:--|
| 解锁失败或保险库不存在 | 后端报"未配置"；启动继续 |
| 请求了不支持的字段种类 | 加载失败，并指名该种类 |
| 后端 resolve 抛错 | 缝按"未配置"处理并记录日志 |
| 只读后端被要求 `set`/`unset` | 后端抛错；`describe` 报 `writable=false` |

解锁失败绝不阻断启动，也绝不暴露值。

## KeePassXC 后端

只读；矩阵：`attribute` ✓、`login` ✓、`attachment` ✓、`totp` ✓、`passkey` ✗、`bulkList` ✓。细节——命令、`open` 会话、stat 失效、TOTP 种子约定——属于后端自己的契约（`astra-dsh-credentials-keepassxc` 的 `docs/design/main.md`）。

## 非目标

- **v1 无写路径。** 保险库上的 `set`/`unset` 一律拒绝；凭据在保险库自己的工具里管理。
- **不支持 passkey。** 调研过的所有 CLI 都只能存、不能读。
- **不做 Bitwarden Secrets Manager 后端。** 它的扁平 key/value 模型不符合 house 约定；将来可经同一扩展点加入。
- **不在磁盘上缓存明文。** 值只存在于内存与保险库。

## 移除条件

当上游提供了带按后端能力声明的可插拔保险库扩展点时，把本文并入缝包自己的契约。
