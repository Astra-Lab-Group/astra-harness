# 发行版模型

[English](distribution.md) | 中文

状态：第一版

范围：本派生的分层、所有权、同步流程与 bundle 集。插件类别以下的行为不在范围内。

## 分层

| 层 | 内容 | 归属 | 规则 |
|:--|:--|:--|:--|
| INFRA | 构建、打包、部署、CI | 我们 | 自由改动；不出信任域 |
| ADAPT | 品牌、路径、发行说明 | 我们 | 逐项判定；可公开 |
| PATCH | 对上游代码的实质修改 | 我们 | 需要记录；优先做成插件 |
| BASE | 上游快照 | 上游 | 只读 |

1. 新行为先做插件，其次是配置，最后才是补丁。
2. 补丁写明为什么不能是插件，以及什么条件会移除它。
3. 补丁必须能单独移除；邻近工作不得依赖它。

## 插件类别

| 类别 | 例子 | 兼容要求 |
|:--|:--|:--|
| 宿主服务 | agent 循环、会话、工具注册 | 服务名与形状不变 |
| 协议 | ACP、A2A | 线协议与 Remote API 不变 |
| 界面目标 | Web 客户端、桌面壳 | 槽位 id 与语义不变 |
| 工具 | MCP server、内建工具 | 工具名与 schema 不变 |
| 策略 | 沙箱、审批、权限 | 判定点与事件不变 |

## 性能边界

| 路径 | 用途 |
|:--|:--|
| 进程内 TypeScript | 编排、协议翻译、界面胶水 |
| sidecar 二进制（Rust、C、C++） | CPU 密集型工作：解析、索引、嵌入、媒体、压缩 |
| WebAssembly 模块 | 沙箱化、可移植的计算，带类型化契约 |

1. 时间主要花在 CPU 上的插件，把计算部分做成 sidecar 或 WASM 模块；TypeScript 那半边只做输入输出的编解码。
2. sidecar 暴露带版本的接口（长度前缀消息或 stdio 上的 JSON-RPC），插件声明自己支持的版本。
3. CPU 密集的循环不得跑在 JavaScript 事件循环上：它会阻塞流式输出、工具分发与审批。
4. 新计算组件默认用 Rust；只有在既有库强制时才用 C 或 C++；汇编只用于孤立的热点。
5. 计算产物随 bundle 一起发布，其 ABI 由包版本钉死。
6. **移植规则**：当发行版需要锚定 tag 之后上游才加入的能力时，先在本地移植或重实现，**外部接口与上游将来的形态对齐**；下一次同步时若接口一致，换回上游代码。移植前先核实锚定 tag 里是否已有该能力。

## 所有权

| 部件 | 归属 | 规则 |
|:--|:--|:--|
| Cordis 内核 | 上游 | 不打补丁 |
| `packages/**` | 上游 | 只允许带记录的补丁 |
| 客户端 UI 插件 | 我们 | 打补丁；槽位 id 只增不改 |
| 协议插件 | 我们 | 替换，保持线协议 |
| 桌面壳 | 我们 | fork，补丁集最小 |
| 新增插件 | 我们 | 叠加式 bundle |
| 构建与部署 | 我们 | Guix manifest |

## 上游同步

1. 拉取上游 tag，更新 `upstream/master` 镜像与上游锚点 tag。
2. 从 `development` 切出 `sync/upstream-<tag>`。
3. 在该分支合并 tag 并解决冲突。
4. 运行契约清单与兼容性测试。
5. 合回 `development`，再开 `development → main` 的 PR。

用合并而非 rebase：`main` 已发布且构建机跟随，改写历史会让副本、签名与 tag 溯源链同时失效。

## 扩展面优先级

1. 现有插件行：配置、bundle、profile。
2. 现有槽位与服务：换一个座位、复用既有事件。
3. 我方新增插件。
4. 补丁或上游改动。

缺座位时记进 `critique.md`；插件不得改用 DOM 探测。

## Bundle 集

bundle 是组合而非代码：一个包，用 `cordis.patch.yml` 把插件行插入 profile，并在自身 manifest 里依赖它挂载的插件。发行版只提供**一个** bundle。

| Bundle | 行 | 说明 |
|:--|:--|:--|
| `astra-harness` | 协议宿主、审批、沙箱、压缩、记忆、花名册、会话工具、a2a、acp | 我们自己的行，叠加在 profile 选定的上游 bundle 之上 |

profile 在上游 bundle 之后引用它：

```yaml
dsh:
  profile:
    bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-headless', 'astra-harness']
```

`astra-dsh-a2a` 与 `astra-dsh-acp` 默认 `disabled: true`。发行版不应在无人配置时打开 监听端口；profile 通过重述该行并写 `disabled: false` 与配置来启用。

`tool-session-query` 与 `tool-session-rewind` 两行挂载面向模型的会话工具—— 五个读取工具与分叉。两者都不打开套接字，因此默认启用；profile 通过重述对应行 来禁用。

可选插件——压缩后端、消息平台适配器、KeePass 保险库——不在 bundle 内：需要时由 profile 自行安装并启用。

**命名约定。** `astra-` 表示由我们提供，`dsh` 表示所扩展的平台，因此 `astra-dsh-*` 读作"我们的、用于 DSH 的"。产品名是 Astra Harness；上游名称只出现在出处标注中。

## 压缩

上游的缝（`ctx.compaction`，每个上下文一个实现）及其 `compaction/*` 事件保持不变。 发行版通过 `@astra-lab-group/astra-dsh-compaction` 提供这条缝（组合级替换，与 ACP 同一模式）：触发策略、 可关闭的有损默认实现、基于宿主会话查询的检索工具，以及后端契约。后端是**替换**提供者 而非叠加：`astra-dsh-compaction-lcm`（确定性的结构化摘要；无损、可审计、与模型无关） 与 `astra-dsh-compaction-babeltele`（实验性的稠密编码；有损、不可审计、依赖模型， 永不作为默认）。各包仓库的 `docs/design/` 下保存完整契约。

## 提供的包

发行版提供上游没有的包、直接替换部分上游包、并 fork 了三个包。全部登记在此；每个包的 详细契约放在它自己仓库的 `docs/design/` 下。本文档是登记册——与 DSH、Hermes 相同的 分工：中心文档面向插件开发者，各包仓库承载实现细节。

| 包 | 类型 | 上游 | 契约 | 状态 |
|:--|:--|:--|:--|:--|
| `@astra-lab-group/astra-dsh-protocol-host` | 新增（host service） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-util-sexp` | 新增（共享读取器） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-a2a` | 新增（协议适配） | — | 仓库 `docs/design/main.md` | `0.1.0-alpha.3` 已 stage；插件改名 `astra-dsh-a2a` |
| `@astra-lab-group/astra-dsh-acp` | **替换**（协议适配） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.3` |
| `@astra-lab-group/astra-dsh-access` | **替换**（访问控制） | `@deepseek-ai/dsh-client-connection` | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-constellation` | 新增（host service） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.3` |
| `@astra-lab-group/astra-dsh-compaction` | **替换**（压缩提供者） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.3` |
| `astra-dsh-compaction-lcm` | 新增（压缩后端） | — | 仓库 `docs/design/main.md` | 已实现 |
| `astra-dsh-compaction-babeltele` | 新增（实验性后端） | — | 仓库 `docs/design/main.md` | 已实现 |
| `astra-dsh-messaging-core` | 新增（共享消息行为） | — | 仓库 `docs/design/main.md` | 已实现 |
| `astra-dsh-messaging-telegram` | 新增（聊天适配器） | — | 仓库 `docs/design/main.md` | 已实现，mock 验证 |
| `astra-dsh-messaging-matrix` | 新增（聊天适配器） | — | 仓库 `docs/design/main.md` | 已实现，mock 验证 |
| `astra-dsh-messaging-discord` | 新增（聊天适配器） | — | 仓库 `docs/design/main.md` | 已实现，mock 验证 |
| `astra-dsh-messaging-qq` | 新增（聊天适配器） | — | 仓库 `docs/design/main.md` | 已实现，mock 验证 |
| `astra-dsh-messaging-wecom` | 新增（聊天适配器） | — | 仓库 `docs/design/main.md` | 已实现，mock 验证 |
| `@astra-lab-group/astra-dsh-memory` | 新增（提示节 + 工具） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-approval` | 新增（审批决策链） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-sandbox` | 新增（OS 沙箱后端） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-ui-theme` | 内部（桌面主题） | — | `packages/astra/ui-theme` | 按设计留在树内 |
| `astra-dsh-credentials-keepassxc` | 新增（保险库后端） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-session` | **fork**（核心会话） | `@deepseek-ai/dsh-session` | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.5` |
| `astra-dsh-keyring` | 新增（harness 凭据域） | — | 待定 | 计划中，0.1.0 |
| `@astra-lab-group/astra-dsh-session-query` | **fork**（检索服务） | `@deepseek-ai/dsh-session-query` | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-credentials` | **fork**（凭据缝与本地层） | `@deepseek-ai/dsh-credentials` | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `astra-dsh-credentials-local` | **fork**（本地凭据存储） | `@deepseek-ai/dsh-credentials-local` | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |
| `astra-dsh-credentials-vault-entry` | 新增（凭据组合条目） | — | 仓库 `docs/design/main.md` | 已发布 `0.1.0-alpha.2` |

替换包不与上游对应包同时挂载：profile 声明替换并移除上游包。fork 的定义见上方的 "Fork 的包"。

## 能力仓库

这个发行版提供的每个包都写在自己的仓库里。这棵树就是发行版：文档、组合 （bundle、app、script），以及它从上游取来的包。我们写的东西，在树外定版本。

其中两项持有服务不止一个宿主的能力，对这样的仓库，规格与每个宿主的适配器也一并 放在其中：`astra-norma` 与 `astra-harness-rsi`。其余各项只服务本发行版，它们离开 是另一个理由——拥有自己仓库的组件拥有自己的版本线，于是它的契约可以在发行版不动的 情况下移动，而组合已经表达了这条依赖：bundle 声明一个版本，profile 可以覆盖它。

它们是被分发的，不是被 vendor 的。这个区分是本节其余部分所依赖的：vendored 副本 由我们修改、由我们手工保持同步；而依赖由他们定版本、由我们钉住。这些是依赖。

### 每个仓库交付什么

一个能力仓库交付它的规格、它的核心，以及每个宿主一份适配器。规格与核心是共享的； 只有适配器不同，而适配器的形式就是该宿主无需额外步骤即可安装的形式。

Python 宿主在同一个分发里拿核心与适配器，由一个 extra 选择：

```sh
pip install astra-norma              # core
pip install "astra-norma[hermes]"    # core plus the Hermes adapter
```

这个 extra 正是「一份分发而非两份」的原因：适配器是同一包的一个可选特性，而 Python 宿主索要它的方式，与 Python 索要任何可选特性的方式相同。

JavaScript 宿主把核心与适配器作为独立的包。npm 没有 extras——该机制是一个开放的 RFC 而非已发布的功能——所以「要哪些」只能由 profile 列出哪些包来表达，而这本来也是 DSH 的 profile 唯一能表达它的地方：

```sh
dsh plugin add astra-norma-dsh        # the DSH adapter, and the core it needs
```

一个带子路径导出的单包会一次装上所有适配器，而 profile 无从表达「我只要其中一个」。 独立的包让 profile 的依赖清单继续作为「装了什么」的陈述。

tarball 是构建产物，因此发布在仓库的 release 上，而不是包注册表里。它被解压到 宿主所期望的位置，从那里即可工作；宿主是否解决它还需要的其余部分，是宿主自己的事， 由宿主自己的文档说明，而不是由本文档说明。

| 仓库 | 宿主 | 包 | tarball |
|:--|:--|:--|:--|
| `astra-norma` | Python 宿主 | 一份分发，适配器为 extra | `astra-norma-<version>.tar.gz` |
| `astra-norma` | DSH | 核心加适配器，独立的包 | `astra-norma-dsh-<version>.tgz` |
| `astra-harness-rsi` | Python 宿主 | 一份分发，适配器为 extra | `astra-harness-rsi-<version>.tar.gz` |
| `astra-harness-rsi` | DSH | 核心加适配器，独立的包 | `astra-harness-rsi-dsh-<version>.tgz` |

每个宿主都拿到两种形式。包是正常安装所用的；tarball 是就地解压所用的。两个宿主 在「之后发生什么」上不同，而那个差异由它们各自定义：DSH 把 tarball 交给 pnpm，后者在 够得到注册表时解决依赖；Hermes 解压进它的插件目录，什么也不解决——插件自带自己的 manifest，而它的 Python 依赖由安装者提供。

形式遵循宿主的生态，而非对某一种机制的偏好。一个生态若有办法在同一分发内把适配器 做成可选，适配器就是一份；若没有办法，适配器就是一个包。

### 一个仓库一个版本

一个仓库的两个包携带同一个版本。适配器是它所实现契约的一部分：一个 `0.2.0` 的 DSH 适配器和一个 `0.1.3` 的 Hermes 适配器会暗示一次发布里有两个契约层级，而读者 无法判断规格描述的是哪一个。

仓库的版本随其契约移动。宿主钉住它，而一次钉住是关于兼容性的陈述，不是关于时间的。

这个版本是我们的，不是继承自上游的那个发布号。凡是从上游取了一部分代码的包—— `@astra-lab-group/astra-dsh-session`、`@astra-lab-group/astra-dsh-session-query`、`@astra-lab-group/astra-dsh-credentials`、桌面壳—— 报告的是自己契约的版本，并注明它最后一次取自上游哪个发布。若改为报告上游版本， 就是在声称一个它已不再完整持有的上游契约，因为我们那一半并不在上游。

### 本发行版如何依赖它们

核心包通过其发布的包依赖能力仓库，钉到某个版本。想要不同版本的 profile 重述该 依赖——这与组合分层已在用的机制相同：bundle 声明一个版本，profile 可以覆盖它， 两者都不为迁就对方而被编辑。

Python 宿主在同一条依赖上把适配器声明为 extra，于是这个钉同时覆盖核心与适配器：

```toml
dependencies = ["astra-norma[hermes]==0.1.0"]
```

DSH 的 profile 列出适配器包，核心随之而来。bundle 声明的那个钉对两者都适用， 因为它们是一起发布的。

这棵树里没有任何能力源码的副本。当一项能力需要改动，它落在自己的仓库、自己的 版本上，而这棵分布移动它的钉。

### 发布

Python 分发发布到 PyPI。JavaScript 包发布到 npmjs 的 `@astra-lab-group` 作用域。服务多个宿主的能力同时以自己的名字发布，`@astra-lab-group/astra-dsh-session` 与 `astra-norma` 都如此。

使一个包能在 DSH 的实验性「发现」页中被找到的索引，是一个 JSON 文件加图标，由任意 静态主机提供。它是一个独立于包的产物，在发布某个版本时更新，而不是在构建包时更新。

## 兼容性声明

替换或 fork 上游能力的包，声明它对应哪一个上游能力，以及最后同步到哪个上游发布：

```json
"upstream": {
  "package": "@deepseek-ai/dsh-session",
  "synced": "0.2.2-rc.5",
  "compat": ">=0.2.2-rc.3 <0.2.3"
}
```

`compat` 说明本包可以替代哪些上游发布；fork 重新同步时，这个区间随之更新。

三类包不带声明。上游没有对应物的包无物可声明；只为本发行版编写的包——桌面主题是其中之一——不是其他发行版的候选；服务多个宿主的能力，在自己的仓库里连同各宿主实现一起说明宿主要求。

能装到 DSH 上的组件，名字里带 `dsh`——包名与插件名皆然——这样无论出现在哪里，都能一眼看出它的宿主：`@astra-lab-group/astra-dsh-approval`、`astra-dsh-memory`、`@astra-lab-group/astra-dsh-session/rewind`。服务多个宿主的能力则把宿主放在目录里，插件名只写能力本身。

## 组合要求

协议宿主是一个服务。安装使用它的包不会启动它：服务由组合提供，profile 提供启动它的那一行。适配器声明包依赖，使包一起到达；它无法自行启动服务。

| 能力 | 包 | 组合需要启动的服务 |
|:--|:--|:--|
| 协议宿主 | `astra-dsh-protocol-host` | `protocolHost` |
| A2A | 上述 + `astra-dsh-a2a` | `protocolHost`、`webServer` |
| ACP | 上述 + `astra-dsh-acp` | `protocolHost`、`acpAppStartup`、`sessionPersistence` |
| A2A 与 ACP | 上述 + 两个适配器 | 以上全部 |

## 多宿主能力

在多个宿主上运行的能力，保留一份规范，并为每个宿主保留一个实现目录，互为兄弟：

```
<repository>/
  spec/            the contract both implementations follow
  impl-dsh/        the Astra Harness implementation
  impl-hermes/     the Hermes implementation
```

是兄弟目录，不是分支：两个长期存在的实现放在不同分支上会各自漂移，重新调和它们正是拆分本应避免的工作。

`astra-norma` 与 `astra-harness-rsi` 都承载多宿主能力。norma 带一个共享核心和每个宿主一个适配器；RSI 带一份规范和每个宿主一个实现。

## 拆出一个包

当一个包拥有自己的契约、自己的消费者、以及独立于发行版移动的版本线时，它离开这棵树。离开前满足四个条件：

1. **树内不再引用它。** 删除 workspace 条目、每一个曾命名它的 `package.json`、以及每一处 `tsconfig` 项目引用，包括 `../session` 这样的相对形式。
2. **Typert 能注册它。** 生成器通过 `packages/` 下的聚合 `tsconfig` 项目引用来注册包，从注册表安装的包则按其已发布的 manifest 注册。两者都不满足的包，每一处跨包引用都会以 TS2651 失败。
3. **消费者声明它导入的包。** 通过 `tsconfig.base.json` 路径解析的导入从来不是依赖条目；它需要成为条目。
4. **注册表立即接受它。** 发布年龄策略会扣留刚发布数分钟的包。本发行版发布的包必须进入自己的排除集，否则第一个消费者的安装会失败。

## Fork 的包

fork 是最后手段：只有当插件无法达成我们需要的契约时才使用。每个 fork 在此登记： 上游基线、我们的差异、为什么插件做不到、以及什么条件下可以移除。

| 包 | 上游基线 | 我们改什么 | 为什么插件做不到 | 移除条件 |
|:--|:--|:--|:--|:--|
| `@astra-lab-group/astra-dsh-session` | `@deepseek-ai/dsh-session` @ `upstream_base_tag` | 在会话服务上暴露 `rewind(sessionId, fromSeq)`；`forkSession` 保持模块私有 | rewind 是会话服务操作，protocol host 与 UI 都要消费；按消费者各写一遍会复制 fork 逻辑并让副本漂移 | 上游在会话服务上提供 rewind 操作 |
| `@astra-lab-group/astra-dsh-session-query` | `@deepseek-ai/dsh-session-query` @ `upstream_base_tag` | 注册两个后端（fulltext、vector），按请求 `mode` 路由；增加响应 `resolved`/`preferred`/`scoreKind` 契约 | 多后端与按查询选择策略是服务层契约；在单后端服务外包一层 wrapper 等于重写服务 | 上游支持多后端与按查询模式 |

**同步模型。** fork 只在我们更新时对齐**目标发行版**对应的上游提交，绝不实时跟随 主干。上游出现安全修复（CVE 类）时，我们不等下一次同步，直接发补丁小版本。每个 fork 记录 `upstream_base_tag`；同一上游 tag 的文件发生变化时 CI 告警，静默落后可见。

**身份。** fork 一律改名（`astra-dsh-*`），保留 AGPL-3.0-or-later，NOTICE 写明上游 包名与基线版本。我们拥有的是差异；其余是上游代码，按上游条款使用。

### `rewind` 契约

- `rewind(sessionId, fromSeq) → newSessionId`：新会话是源会话事件前缀 `[0, fromSeq]` 的副本；源会话永不被修改。
- 校验沿用 fork 原语自身的能力（replay 合法前缀、闭合回合）；非法 `fromSeq` 直接 失败，绝不静默截断。
- `forkSession` 只存在于实现内部：消费方只看到 `rewind`。

### 会话检索契约

```jsonc
// request
{ "query": "...", "mode": "fulltext" | "vector" | "auto" }   // omitted = fulltext

// response
{ "mode": "auto", "resolved": "fulltext", "preferred": "vector",
  "hits": [{ "score": 0.87, "scoreKind": "bm25" }] }
```

- `mode` 与 `resolved` 共用一套词汇；`resolved` 永远不会是 `auto`。
- 回落链是有序配置；`preferred` 是链的第一项。`auto` 发生回落当且仅当 `resolved !== preferred`——该判定与方法数量无关。
- 显式 `mode` 绝不回落：该方法不可用即失败，因为调用方明确要求了它。
- `scoreKind` 声明分数的单位，按方法登记；不同 `scoreKind` 的分数不可比较。
- 只有当 `auto` 回落、或显式请求了非默认方法时，才把结果方法渲染给模型； 默认路径保持安静。
- 回落链的外部定制暂不在范围内，先作为内部配置。

## 相关文档

| 文档 | 内容 |
|:--|:--|
| `contracts.md` | 契约类别与规则 |
| `critique.md` | 每个子系统一个判定 |
| `protocol-host.md` | 协议层操作与适配器契约 |
| `naming.md` | 产品名、缩写、别名 |
| `../../snapshots/design/contracts.md` | 生成的槽位、服务、事件清单 |
| `../../snapshots/design/plugin-inventory.md` | 生成的包清单 |