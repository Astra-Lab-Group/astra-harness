# 沙箱：Linux 后端与能力矩阵

[English](sandbox.md) | 中文

状态：草案

## 范围

本文档固定发行版的 Linux 沙箱后端控制什么、后端如何声明自己能控制什么、以及 profile 请求了后端做不到的能力时发生什么。缝本身——策略如何包装子进程——属于上游。

## 上游提供什么

`dsh-sandbox` 用文件效果策略包装子进程 argv；`dsh-sandbox-local` 提供 Linux（bwrap/Landlock）、macOS（Seatbelt）与 Windows（ACL 受限令牌）后端；`dsh-sandbox-ssh` 通过远程后端施加同一策略。词汇表是三种模式——`read-only`、`workspace-write`、`danger-full-access`——且**只覆盖文件系统效果**：上游明确声明网络与进程可见性不在其中。

## 本发行版新增什么

一个额外的 Linux 后端（`astra-dsh-sandbox`），保留上游的文件效果策略，并补上缝未命名的三项控制：

| 控制 | 默认 | 作用 |
|:--|:--|:--|
| `resource-limits` | **关闭** | 整个进程树的内存与进程数上限，以 cgroup 属性施加 |
| `socket-mask` | **开启** | 让受限进程看不到 agent 与容器运行时的套接字 |
| `network-policy` | 关闭 | `none` / `host` / 声明的白名单，在 `SandboxMode` 之外施加 |

默认值的理由：

- **资源限制默认关闭。** 错误的上限会以"基础设施故障"的形式破坏正常构建。profile 必须显式给出数字才生效；后端从不猜测。
- **套接字掩蔽默认开启。** 能访问 agent 套接字的受限进程可以驱动整个 harness——这是更危险的默认。掩蔽按后端实现，做不到的后端必须声明，而不是假装。

## 能力声明

后端声明自己的能力；消费者绝不假设对等：

```ts
interface SandboxCapabilities {
  /** Always present: every backend enforces a file-effect policy. */
  fsPolicy: true
  resourceLimits?: { memory: boolean; pids: boolean }
  networkPolicy?: Array<'none' | 'host' | 'allowlist'>
  socketMask?: boolean
}
```

规则：

1. **请求了后端不具备的能力 → profile 加载即报错。** 不静默降级：请求了内存上限却什么也没得到的 profile，会误以为自己受保护。
2. **只有真正可降级的项才 warn。** 向后端请求它只能做 `none`/`host` 的白名单策略 → 失败；后端支持但保真度较低的项（macOS 内存上限）→ 警告一次并说明实际保真度。
3. **矩阵是数据，不是散文。** profile 校验器读取它；文档描述它。

4. **限制住进 cgroup，否则就不存在。** `prlimit` 不是替代品：它的进程数限制统计整个用户（设低会连命名空间都建不出来），地址空间限制是每进程的，子进程 fork 后即逃逸。slice 未委派的控制器只会导致加载被拒，绝不会被接受后静默无效。CPU 时间预算属于调用方定时器的超时，不是上限。

## 平台现实

| 控制 | Linux | macOS | Windows | SSH |
|:--|:--|:--|:--|:--|
| 文件策略 | bwrap/Landlock | Seatbelt | ACL 令牌 | 远程后端 |
| 资源限制 | cgroup v2，仅限父 slice 委派的控制器 | 无（没有树级机制） | Job Objects | 取决于远端 |
| 网络策略 | netns / Landlock ABI 4 | Seatbelt deny（机制不同） | AppContainer / WFP | 仅远端 |
| 套接字掩蔽 | 挂载命名空间覆盖 | 按路径拒绝（近似） | 无法做到 | 仅远端 |

macOS、Windows 与 SSH 继续使用上游后端；本发行版不重新实现它们。

## 非目标

- **不新增沙箱模式。** `SandboxMode` 保持三值；网络策略是独立配置键——正因为上游把词汇表限定在文件效果。
- **不做虚假对等。** 控制要么被施加、要么被拒绝、要么被报告为降级；矩阵从不声称平台做不到的事。
- **不放过文件工具。** 与 Hermes 的 bubblewrap 插件（其文件工具在沙箱之外运行）不同，本发行版施加限制的每条路径都包含文件工具的效果。
- **不混入容器后端。** `podman --network=none` 跨平台语义一致但执行模型不同（卷、路径）；它是独立选项，不是隐藏默认。

## 移除条件

当上游在已声明能力矩阵之后提供每进程资源限制、网络策略与套接字掩蔽时，删除本后端。

## 失败语义

| 情形 | 结果 |
|:--|:--|
| 后端缺少被请求的能力 | profile 加载失败，并指名该能力 |
| 请求资源限制但平台不支持 | 加载失败（不是静默无操作） |
| 不支持套接字掩蔽 | 加载时警告一次，说明套接字仍可达 |
| 命令执行中后端崩溃 | 命令失败；绝不假定策略已生效 |
