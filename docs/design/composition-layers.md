# 组合分层

English | [中文](composition-layers.zh.md)

状态：已实现，本文档记录现状与职责边界 范围：一个 AH 实例是如何被组装出来的，每一层写什么、谁写、以及为什么这样分。

## 1. 四层，从下往上

```
@deepseek-ai/dsh-base        上游核心        上游维护，我们不改（除两处必要 fork）
        ↓
astra-harness                 发行版组合      我们写：发行版自有插件
        ↓
profile cordis.patch.yml      表面配置        按表面（web / acp）写：UI、绑定、端口
        ↓
identity layer               实例身份        按实例写：名字、模型、能力范围
```

每一层是**对上一层的补丁**：同 id 的行被覆写，新 id 的行被插入。最后一层赢。

## 2. 各层的职责

### 2.1 `@deepseek-ai/dsh-base`——上游核心

上游 DSH 的定义：LLM 接入、会话、工具执行、沙箱、审批、技能系统、MCP 资源接口等 99 行。

**我们不改它。** 这是与上游同步的基础：上游更新时，这一层可以直接 fast-forward。

**唯一的例外是两处必要的 fork**：

| 行 | 从 | 到 | 为什么必要 |
|:--|:--|:--|:--|
| `session` | `@deepseek-ai/dsh-session` | `@astra-lab-group/astra-dsh-session` | 我们加了 rewind（会话回退） |
| `credentials` | `@deepseek-ai/dsh-credentials-local` | `@astra-lab-group/astra-dsh-credentials/plugin` | 凭据是 Cordis 单例，不换会覆盖宿主 |

两处都写在 base 文件里，因为它们**替换的是 base 的行**。任何新增能力都必须进下一层。

**凭据的两个域在下一层**：`vault`（介质与解锁后端的引导秘密）和 `keyring`（harness 域：LLM key、OAuth 授权、设备记录）是**新增能力**，不是替换，所以它们挂在 `astra-harness` bundle 里，不在 base。`credentials` 行留在 base 只因为它替换了上游那一行。两个域都用 `backend: local`，读的是 vault 行注册的 hub。

### 2.2 `astra-harness`——发行版组合

我们的东西都在这里。它是**一个 bundle**（`packages/bundle/astra/`），一个 profile 通过在 `dsh.profile.bundles` 里列出它来启用：

```json
"bundles": ["@deepseek-ai/dsh-base", "astra-harness"]
```

**装什么**：

| 类别 | 行 |
|:--|:--|
| 控制面 | `astra-protocol-host` |
| 我们替换的上游等价物 | `astra-approval`、`astra-sandbox`、`astra-compaction`、`astra-memory` |
| 星座与传输 | `astra-constellation`、`astra-a2a`、`astra-acp`、`acp-ws` |
| 工具门禁 | `astra-access-gate` |
| 智能体必要能力 | `mcp-client`、`mcp-manager`、`schedule`、`rsi` |

**网络面默认关闭**：`astra-a2a`、`astra-acp`、`acp-ws` 都是 `disabled: true`。一个发行版不应 在没人要求时打开监听端口；profile 通过重述该行并设 `disabled: false` 来启用。

**命名约定**：bundle 叫 `astra-harness`；**插件包名保留 `astra-dsh-*`**。包名里的 `dsh` 声明 "这是 AH/DSH 插件"，保证与上游生态的兼容——有些插件最初就是写给 DSH 的。

### 2.3 profile——表面配置

一个 profile 描述**一种使用场合**，而不是一个实例：

| profile | 场合 | 有 UI |
|:--|:--|:--|
| `web` | 编排者 / 看护者的浏览器界面 | ✓ |
| `acp` | 执行者（ACP over stdio/ws） | ✗ |
| `headless` | 一次性任务 | ✗ |
| `desktop` | web 的 Electron 套壳 | ✓ |

**`desktop` 不是独立的场合**，它是 `dsh-base` + `dsh-web-app` 加一组 UI 插件的组装。

这一层写：UI 布局、窗口行为、监听端口、模型选择器、每个表面的绑定。

### 2.4 identity layer——实例身份

**一个实例是一个运行中的 agent**，它有名字。这是 profile 表达不了的：同一台机器上可能跑着 多个实例，共用 `web` profile。

身份层写：实例名、模型与 provider、能力范围（技能白名单）、以及**是否允许自我改进**。

**为什么不用 `--patch` 传身份**：CLI 的两种调用形式互斥——位置形式（`dsh web <app-options>`） 接受应用选项但拒绝 `--patch`，标志形式（`dsh --profile web --patch …`）接受叠加但丢弃应用选项， 桌面壳则完全不转发。因此身份是**渲染进 profile 的 patch 文件**的一个带标记块：

```
# >>> identity block — generated from <identity source>; do not edit inside the markers
...
# <<< identity block
```

渲染器处理表面排除（`exclusions.yml`）：某个能力在某个表面不兼容时，**显式丢弃并记录**， 而不是让启动崩溃。

## 3. 为什么是这个层数

| 层 | 如果合并会怎样 |
|:--|:--|
| 合并 base 与 astra-harness | 每次上游同步都变成冲突解决 |
| 合并 astra-harness 与 profile | 无法为不同场合选择不同能力，发行版变成单一形态 |
| 合并 profile 与 identity | 同机多实例无法区分身份 |
| 去掉 identity | 实例名、模型、能力范围无处安放；同机多实例失去区分 |

**每一层的存在理由都是"上一层无法表达这个维度的差异"。**

## 4. 配置格式

| 层 | 格式 | 权威性 |
|:--|:--|:--|
| base / astra-harness | YAML（上游约定） | 上游格式，**不迁移** |
| profile | YAML（上游约定） | 上游格式，**不迁移** |
| identity | **待迁移**：YAML → Scheme | 我们私有，属约定管辖 |
| constellation registry | **Scheme / XML / YAML 三格式** | 已迁移 |
| RSI 策略与台账 | Scheme + XML 缓冲 | 已迁移 |

**约定**：我们私有的配置与结构化数据以 Guile Scheme 为优先，XML 作为兼容与手写补充。 上游定义并消费的格式**保持原样**——兼容性优先于一致性。

## 5. Package ownership

### 5.1 Moving a package invalidates path-shaped rules

A package whose contents this distribution authors carries our name and lives under `packages/astra/`; a package we merely consume keeps its upstream name and location. `ui-theme` crossed that line: its 267 `--dsw-alias-*` values, the typography scale, motion, elevation and the light/dark cascade are all ours to decide, so it became `@astra-lab-group/astra-dsh-ui-theme` in `packages/astra/ui-theme`. Two copies of one theme is the drift the tokens exist to prevent, so the move is a rename, not a fork-and-keep-both.

Ownership decides the token namespace. `--dsw-alias-*` remains the upstream compatibility contract: it is what `ctx.theme` third-party overrides are keyed by, what every feature stylesheet consumes, and what the settings schema persists, so the prefix stays `--dsw-` even though the package is ours. A token namespace that is ours alone uses a neutral prefix instead — the syntax palette is `--syntax-*`, named for what a token is rather than for the highlighter that renders it.

Moving a package breaks more than its imports. Rules that match on a path string keep passing while silently covering nothing:

| Rule kind | Where it lives | What breaks |
|:--|:--|:--|
| Exempt-path lists | test specs (`*EXEMPT_FILES*`, `featureSource`) | the exemption or the scan stops matching |
| Aggregate `include`/`exclude` globs | root `tsconfig.*.json` | test helpers fall out, host specs fall in |
| Relative `references` | per-package `tsconfig*.json` | sibling project links resolve to nothing |
| Markdown link targets | `docs/**` | rendered links 404 while the prose still reads correctly |

After any package move, re-read every rule that matches on a path and confirm the new location is still in or out of scope as intended. Runs that were green before the move are not evidence: a rule that matches nothing reports success.
