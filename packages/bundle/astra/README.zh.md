---
description: "发行版自己的 profile 层：在上游核心之上挂载 astra 行，供组合或定制 profile 的用户阅读。"
kind: "package-bundle"
---

# astra-harness

[English](README.md) | 中文

## 概述

每个 Astra Harness 表面都叠三层：`@deepseek-ai/dsh-base` 提供上游核心，本 bundle 加上属于我们的行，profile 自己的补丁再加实例的表面与绑定。 发行版已自带它，因此增删靠编辑 profile，而不是 import——这个包不是库。 会开监听套接字的行默认关闭，直到有 profile 显式启用。

## 目录

- [使用这个包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [已知限制与延后工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用这个包

profile 按顺序叠层：

```
@deepseek-ai/dsh-base        the upstream core — not ours, and not edited
        ↓
astra-harness                this bundle: the distribution's own rows
        ↓
profile cordis.patch.yml     the instance's surface and bindings
        ↓
identity layer               the instance's name, model and capability scope
```

### 本 bundle 加了什么

| 行 | 用途 | 默认 |
|:--|:--|:--|
| `astra-protocol-host` | 会话之上的六操作控制面 | 开 |
| `astra-session`、`astra-credentials`、`astra-sandbox`、`astra-compaction` | 替换上游行；各自先 disable 被替换的上游行 | 开 |
| `vault`、`keyring` | 凭据的两个域（新增能力，不是替换） | 开 |
| `astra-approval`、`astra-memory` | 上游没有的补充 | 开 |
| `astra-constellation` | 共享事实层之上的舰队名册 | 开 |
| `rsi` | 按实例观察与复核；在显式配置前不执行改进或写入账本 | 开 |
| `astra-a2a`、`astra-acp`、`acp-ws` | 智能体间传输；两者都面向网络 | **关** |
| `astra-access-gate` | 统一的工具服务鉴权 | 开 |
| `mcp-client`、`mcp-manager` | 连接外部工具服务的 MCP | 开 |
| `schedule` | 主机级持久提醒 | 开 |

### 面向网络的行默认关闭

在有人开口之前，发行版不该打开监听套接字。 profile 以 `disabled: false` 加配置重述该行即可启用。

<a id="understand-the-implementation"></a>
## 理解实现

### 中间层为什么存在

上游核心是我们追踪的定义；往里加东西会让每次上游同步都变成冲突。 属于我们的行放这里，rebase 才干净。

<a id="dev-note"></a>
## 开发备注

`cordis.patch.yml` 里每一行都指向本 manifest 声明的包，因此不会有行挂载到 bundle 未依赖的东西。 插件入口是子路径导出（`/plugin`、`/ws`）；根 `tsdown.config.ts` 的入口必须产出它们， 否则干净检出会发出一个加载不了这些行的 bundle，而开发者机器上陈旧的 `lib/` 会把问题藏起来。

## 模型体验

间接地，经由本 bundle 挂载的插件；每一个都拥有自己面向模型的贡献。

#### KV Cache 效应

bundle 自身不发起请求也不改写内容；被挂载插件贡献的任何东西都经由该插件自己的路径追加。

## 已知限制与延后工作

<a id="known-limitations-and-deferred-work"></a>

- 身份层按实例施加，本 bundle 不携带身份行。
- **是组合而非能力** — 每个面向模型的行为都属于某个被挂载的包，所以本 bundle 的限制是它们限制的并集。
- **网络表面出厂即关** — a2a、acp 与 acp-ws 默认禁用，直到某个 profile 启用它们。
