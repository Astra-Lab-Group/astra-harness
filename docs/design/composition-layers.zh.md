# 组合分层

[English](composition-layers.md) | 中文

状态：已实现；本文记录结构与职责边界 范围：一个 AH 实例如何被组装，每层写什么、谁写、为什么这样分。

## 1. 四层，自下而上

```
@deepseek-ai/dsh-base        上游核心        上游维护，我们不改（除两处必要 fork）
        ↓
astra-harness                 发行版组合      我们写：发行版自有插件
        ↓
profile cordis.patch.yml      表面配置        按表面（web / acp）写：UI、绑定、端口
        ↓
identity layer               实例身份        按实例写：名字、模型、能力范围
```

每层都是对上一层的补丁：同 id 覆写，新 id 插入，最后一层胜出。

## 2. 各层的职责

### 2.1 `@deepseek-ai/dsh-base` —— 上游核心

上游 DSH 的定义：LLM 接入、会话、工具执行、沙箱、审批、技能系统、MCP 资源接口等 99 行。

**我们不改它。** 这是与上游同步的基础——上游更新时这一层可以直接快进。

**唯一的例外是两处必要的 fork**：

| 行 | 从 | 到 | 为何必要 |
|:--|:--|:--|:--|
| `session` | `@deepseek-ai/dsh-session` | `@astra-lab-group/astra-dsh-session` | 我们加了 rewind（会话回退） |
| `credentials` | `@deepseek-ai/dsh-credentials-local` | `@astra-lab-group/astra-dsh-credentials/plugin` | 凭据是 Cordis 单例，不换会覆盖宿主 |

两处都写在 base 文件里，因为它们替换的是 base 的行。任何新增能力都必须进下一层。

**凭据的两个域在下一层**：`vault`（介质与解锁后端的引导秘密）和 `keyring`（harness 域：LLM key、OAuth 授权、设备记录）是**新增能力**，不是替换，所以它们挂在 `astra-harness` bundle 里，不在 base。`credentials` 行留在 base 只因为它替换了上游那一行。两个域都用 `backend: local`，读的是 vault 行注册的 hub。

### 2.2 `astra-harness` —— 发行版组合

我们的东西都在这里。它是一个 bundle（`packages/bundle/astra/`），profile 通过在 `dsh.profile.bundles` 中列出它来启用：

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

**网络面默认关闭**：`astra-a2a`、`astra-acp`、`acp-ws` 均为 `disabled: true`。发行版不应在 无人要求时打开监听端口；profile 通过重述该行并设 `disabled: false` 启用。

**命名约定**：bundle 名为 `astra-harness`；**插件包名保留 `astra-dsh-*`**。包名中的 `dsh` 声明“这是 AH/DSH 插件”，保证与上游生态兼容——部分插件最初就是为 DSH 写的。

### 2.3 profile —— 表面配置

profile 描述一种使用场合，而非一个实例：

| profile | 场合 | 有 UI |
|:--|:--|:--|
| `web` | 编排者 / 看护者的浏览器界面 | ✓ |
| `acp` | 执行者（ACP over stdio/ws） | ✗ |
| `headless` | 一次性任务 | ✗ |
| `desktop` | web 的 Electron 套壳 | ✓ |

`desktop` 不是独立场合，它是 `dsh-base` + `dsh-web-app` 加一组 UI 插件的组装。

这一层写：UI 布局、窗口行为、监听端口、模型选择器、各表面的绑定。

### 2.4 identity layer —— 实例身份

实例是运行中的 agent，它有名字。这是 profile 表达不了的：同机可能跑多个实例，共用 `web` profile。

身份层写：实例名、模型与 provider、能力范围（技能白名单），以及是否允许自我改进。

**为什么不用 `--patch` 传身份**：CLI 两种调用形式互斥——位置形式（`dsh web <app-options>`） 接受应用选项但拒绝 `--patch`，标志形式（`dsh --profile web --patch …`）接受叠加但丢弃应用 选项，桌面壳完全不转发。因此身份是渲染进 profile patch 文件的带标记块：

```
# >>> identity block — generated from <identity source>; do not edit inside the markers
...
# <<< identity block
```

渲染器处理表面排除（`exclusions.yml`）：某能力在某表面不兼容时，显式丢弃并记录， 而不是让启动崩溃。

## 3. 为什么是这个层数

| 层 | 合并后的后果 |
|:--|:--|
| 合并 base 与 astra-harness | 每次上游同步都变成冲突解决 |
| 合并 astra-harness 与 profile | 无法为不同场合选不同能力，发行版退化为单一形态 |
| 合并 profile 与 identity | 同机多实例无法区分身份 |
| 去掉 identity | 实例名、模型、能力范围无处安放 |

每一层存在的理由都是：上一层无法表达该维度的差异。

## 4. 配置格式

| 层 | 格式 | 权威性 |
|:--|:--|:--|
| base / astra-harness | YAML（上游约定） | 上游格式，不迁移 |
| profile | YAML（上游约定） | 上游格式，不迁移 |
| identity | 待迁移：YAML → Scheme | 我们私有，属约定管辖 |
| constellation registry | Scheme / XML / YAML | 已迁移 |
| RSI 策略与台账 | Scheme + XML 缓冲 | 已迁移 |

约定：私有配置与结构化数据以 Guile Scheme 为优先，XML 作为兼容与手写补充； 上游定义并消费的格式保持原样——兼容性优先于一致性。

## 5. 包的所有权

### 5.1 移动包会让按路径匹配的规则失效

内容由本发行版自有的包，使用我们的名字并位于 `packages/astra/`；仅被消费的包保留上游名字与位置。`ui-theme` 跨过了这条线：267 个 `--dsw-alias-*` 值、排版比例、动效、层级以及明暗级联都由我们决定，因此它成为 `packages/astra/ui-theme` 下的 `@astra-lab-group/astra-dsh-ui-theme`。同一套主题存两份正是令牌要防止的漂移，所以这是一次改名，而不是分叉后两份并存。

所有权决定令牌命名空间。`--dsw-alias-*` 仍是上游兼容契约：第三方 `ctx.theme` 覆盖以它为键，每个功能样式表消费它，设置 schema 持久化它——所以即便包是我们的，前缀仍保留 `--dsw-`。仅属于我们的令牌命名空间改用中性前缀：语法配色是 `--syntax-*`，名字描述令牌是什么，而不是渲染它的高亮器。

移动包破坏的不只是 import。按路径字符串匹配的规则会继续通过，却已静默地什么都不覆盖：

| 规则种类 | 所在位置 | 失效表现 |
|:--|:--|:--|
| 豁免路径表 | 测试规格（`*EXEMPT_FILES*`、`featureSource`） | 豁免或扫描不再匹配 |
| 聚合 `include`/`exclude` 通配 | 根 `tsconfig.*.json` | 测试辅助文件被排除，host 规格被纳入 |
| 相对 `references` | 各包 `tsconfig*.json` | 同级工程引用解析为空 |
| Markdown 链接目标 | `docs/**` | 正文读起来正常，链接 404 |

任何包移动之后，重读每一条按路径匹配的规则，确认新位置仍在预期范围之内或之外。移动前通过的运行结果不构成证据：匹配不到任何东西的规则会报告成功。
