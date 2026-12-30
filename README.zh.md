# Astra Harness

[English](README.md) | 中文

Astra Harness（`ah`）是 [Astra Harness](https://github.com/deepseek-ai/deepseek-harness) 的发行版，后者是由 [DeepSeek AI](https://deepseek.com) 开发的开源 agent harness（智能体框架）。运行时命令仍为 `dsh`，上游文档与插件照常可用。

它构建于**一切皆插件**的架构之上，由 [Cordis](https://github.com/cordiverse/cordis) 驱动，其设计参见论文 [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512)。

文档：[https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)

## 本发行版新增了什么

上游交付的一切都保留。在此之上，发行版钉定了自己的插件层与组合方式。

**树内包**（`packages/`）：

| 类别 | 包 |
|:--|:--|
| 核心插件（`packages/astra/`） | `protocol-host`（六操作控制面）、`a2a`、`acp`、`access-gate`、`approval`、`sandbox`、`constellation`、`memory`、`compaction` |
| 上游 fork | `core/session`（rewind）、`session-query/session-query`（多后端检索）、`credentials/*`（凭据链与本地层） |
| 发行 bundle | `bundle/astra` —— profile 安装的 `astra-harness` bundle |

**独立仓库**保存可选组件，它们留在树外、按 profile 安装：消息组件集（`astra-dsh-messaging-core` 与 `telegram`、`matrix`、`discord`、`qq`、`wecom` 适配器）以及替代压缩后端（`astra-dsh-compaction-lcm`、`astra-dsh-compaction-babeltele`）。

每个插件的契约以中英双语放在 `docs/design/`，发行版所对照的组合记录在 `baseline/`，路线图与决策记录在 [PLAN.md](PLAN.md)。fork 与同步策略见 [GOVERNANCE.md](GOVERNANCE.md)。

### 自我改进及其代价

本发行版把递归式自我改进作为一项 harness 能力交付，默认开启。在运行它之前，值得先弄清楚这意味着什么。

**它做什么。** 每个实例观察自己的失败，把它们归类为反复出现的模式——当一个模式持续复现且在增长时，就提交一份报告。做决定的实例对照证据审查该报告，接受、推迟或拒绝。被接受的报告交给拥有开发副本的实例，由它产出变更、用预先注册的一组用例加以验证，并记录结果。

**它写什么。** `<agent-workdir>/rsi/observations/` 下的观察片段，每次观察一个小 XML 文件。账本与决策以 S 表达式存放在旁边。任何东西都不离开机器；除该目录外不写入任何地方。

**它不做什么。** 它从不编辑验证套件、安全规则或契约——判断者按构造就接触不到改进者。除非实例的身份启用了它（`canImprove: true`），否则它不会改进任何东西；发行版在那一半上默认关闭：每个实例都观察和报告，只有表明自己身份且拥有开发副本的实例才执行变更。

**如何关闭。** 一个设置，无需智能体参与：

```yaml
- id: rsi
  config:
    disabled: true
```

观察停止、摄入停止、决策被拒绝，不再写入任何东西。已在进行中的工作不会被打断——这个开关停止的是新工作；当你因为它出了问题而停止它时，这正是你要的。

## 开发者预览

本发行版跟随 Astra Harness，后者处于 _开发者预览_ 阶段，正在快速迭代。**未来将出现破坏兼容性的变更。**

运行本项目前，请阅读[安全说明](SAFETY.zh.md)。

<a id="run"></a>

## 运行

发行版 bundle 以 `astra-harness` 之名发布在 npm 的预发布线（`next`）上，每次发行打一个 `ah-v<version>` 标签。用 `dsh plugin add astra-harness` 安装，或从源码检出运行。

<a id="run-from-source"></a>

### 从源码运行

```sh
git clone <this repository>
cd astra-harness
guix shell -m .guix/manifest.scm   # the pinned toolchain: Node, pnpm
pnpm install
pnpm run build
pnpm dsh web
```

`guix shell -m .guix/manifest.scm` 提供钉定的工具链，`pnpm` 命令请在其内部执行。`pnpm run build` 准备仓库产物，`pnpm dsh web` 直接使用这些产物而不会重新构建。

该命令默认在 `http://127.0.0.1:3080` 启动 Web UI，本机启动时还会用默认浏览器打开页面。通过 SSH 启动时只打印宿主机 URL，因为本地转发地址由 SSH 客户端或编辑器持有。传入 `--no-open` 可仅运行服务器而不打开浏览器。详见 [Web UI 指南](docs/user/guide/index.zh.md)。

## 社区与支持

- 通过 [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions) 提交反馈或 bug 报告。
- 为你的插件仓库添加 [`dsh-plugin`](https://github.com/topics/dsh-plugin) 话题，便于被发现。


以上是上游项目的渠道；关于本发行版的问题请提到它自己的 issue 跟踪器。

## 参与贡献

参见 [CONTRIBUTING.md](CONTRIBUTING.zh.md)。

## 开发

请先阅读[开发指南](docs/development.zh.md)与[架构文档](docs/architecture.zh.md)。

`pnpm run dev:web` 会在一个终端里完成构建、启动，并在源码修改时重建 client bundle；`make help` 列出 Web 与 Desktop 对应的 Make target。完整表格见开发指南的「应用命令」一节。

面向 agent：请遵循 [AGENTS.md](AGENTS.md)。

## 引用

```bibtex
@misc{deepseek-harness2026,
  title={Astra Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## 许可证

[AGPL-3.0-or-later](LICENSE)。

第三方依赖及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
