# GOVERNANCE.md — 本派生的治理声明

`astra-harness` 是 Astra Harness（DSH）的私有派生，用于 **Linux 桌面产物构建**与本地定制。
上游的 `AGENTS.md` 及其指向的文档仍然是改上游代码时的行为准则；**本文件只管辖派生层**：分支、版本、信任层级、同步节奏、构建方式。冲突时：涉及上游代码质量以上游为准，涉及拓扑与发布以本文件为准。

> 机器名、远端地址、目录路径、凭据指向属于私有层，写在 `AGENTS.local.md`（仅 L1 及更低层级可见），本文件保持可公开。

## 1. 上游

| 项 | 值 |
|:--|:--|
| 上游 | `deepseek-ai/deepseek-harness`（GitHub） |
| 基准 | 仓库根 `UPSTREAM`：tag + commit sha + 同步时间 |
| 取用方式 | 直连长期不可用；经代理或镜像取回，**取回后必须与上游 API 的 tag ref sha 比对**，不一致即拒绝采信 |
| 同步节奏 | **只在需要时同步**，不追每个 commit；见 `scripts/sync-upstream.sh` |

上游远端的 push URL 被设为不可用哨兵，**推送必失败**——刻意的护栏，不是配置错误。

## 2. 信任层级（Tower Model）

| 层级 | 内容 |
|:--|:--|
| L0 | 权威开发副本：BASE + PATCH + ADAPT + INFRA，真值不脱敏 |
| **L1** | 私有 Git 服务（唯一远端，地址见 `AGENTS.local.md`）：同 L0 全塔；INFRA 完整、ADAPT 保持具体值 |
| L3 | 未来的公开仓库（名称届时另定）：仅 BASE + PATCH（+ 已批准 ADAPT），**零私有标识**，全树泄漏 grep 通过 |

硬规则：

- **内容只能向上增、不能向上缺**：更公开的层级不得携带更私密层级没有的内容。
- **投影人工触发**，只允许 cherry-pick / replay / 脱敏重建，**永不 merge**（merge 会把祖先 INFRA 拖过边界）。
- **禁止自动同步到公开远端**。
- 当前只有 L1，不存在投影工作。

## 3. 分支模型

三层：工作分支合入 `development`，`development` 经 PR 合入 `main`。

| 引用 | 角色 | 规则 |
|:--|:--|:--|
| `main` | 发行线 | 只接受 `development → main` 的 PR；禁止直接推送与强推；发行 tag 落在这里 |
| `development` | 集成分支 | `feat/*`、`fix/*` 的合入处；允许直接推送，禁止强推；CI 必须绿 |
| `feat/*`、`fix/*` | 工作分支 | 从 `development` 切出、合回 `development`；合并后删除 |
| `upstream/master`（remote 名 `upstream`） | 上游默认分支的只读镜像 | **fetch-only**；用于查看领先/落后与合并锚点，永不提交 |
| 上游 tag（`dsh-v*`） | 上游快照锚点 | 原样保留，不重写、不改名 |

- `fix/*` 用于缺陷与兼容性修复（潜在可回馈上游者）；新能力一律 `feat/*`。
- 构建机只认 `main`；版本号与 tag 只在 `main` 上产生。
- 上游回馈通道（`up/<topic>-pr`）**休眠**：上游目前不开放 PR；命名保留，未来若开放无需改结构。

## 4. 版本方案（清单版本与构建版本分离）

| 项 | 形式 | 例 |
|:--|:--|:--|
| 清单版本（`package.json` ×2） | 上游产品版本，**不追加任何后缀** | `0.2.2-alpha.2` |
| 我方修订（构建版本） | 产品版本 + `.astralab.<N>` | `0.2.2-alpha.2.astralab.1` |
| 发行 tag | 与构建版本同一字符串，**不用 `+`** | `dsh-v0.2.2-alpha.2.astralab.1` |

注意：

1. **build metadata（`+…`）不得进入清单。** 更新器以 `semver.gt` 比较已装版本与 feed 版本，而 build metadata 不参与优先级：`0.2.2-alpha.2+alrcatraz.1.0.0` 与 `0.2.2-alpha.2` 判为**相等**，我方修订既排不出序、也永远触发不了更新。上游 `apps/desktop/scripts/desktop-build-version.mjs` 对此有硬校验（`cannot carry build metadata`），带 `+` 的版本连打包都过不去——清单曾写作 `0.2.2-alpha.2+alrcatraz.1.0.0`，打包链正是在版本校验处提前失败。
2. 我方修订标识只以**构建版本**存在：`<产品版本>.astralab.<N>`，由上游支持的 `DSH_DESKTOP_BUILD_VERSION` 注入。它是产品版本的 prerelease 延伸，`semver` 排序正确（`…astralab.2` > `…astralab.1` > `0.2.2-alpha.2`），每次我方修订因此都能发布并触发更新。
3. `package.json` 与 `apps/desktop/package.json` 的 version 必须始终相等（上游 `writeReleaseRecord` 校验），且都等于上游产品版本。
4. 本地副本的试验段 `.angelia.*` 同样只经构建版本注入，**绝不写入清单或发行 tag，绝不推到任何远端**。

## 5. 构建

- 工具链由 **Guix** 控制（`astra-guix` 仓的 `manifests/dsh-desktop-build.scm`）。
- 构建脚本必须同时接受 **Guix/Nix shell** 与 **系统环境**：只声明能力（node 版本与头文件、pnpm 必须是 **JS 入口**、gcc、patchelf、git），不假设发行版。
- 已知硬约束：上游编排用 `node $npm_execpath` 调 pnpm，因此 `@pnpm/exe`（独立 ELF）必崩。
- 网络：官方源走代理为默认；镜像仅用于**可校验**产物（lockfile integrity / `lock.json` 的 sha256 / `SHASUMS256`）。

## 6. 身份与签名

- 提交与 tag 一律签名；署名身份为该仓声明的 owner，**不得以 agent 身份提交**。
- 身份密钥按机器分布（每台承载编排者的主机各一份），**不跨机搬运**；构建用户与 CI 容器不持钥。
- 构建、调试与最终签名的整包任务，通过 A2A 委托给该机编排者就地执行。
- 本仓库不承载任何凭据。

## 7. 依赖偏离

- 对已发布依赖的任何修改，必须以补丁文件形式放在 `apps/desktop/patches/`，并在 `apps/desktop/scripts/dependency-patches.mjs` 登记：包名、**精确版本**、理由、验证谓词。
- 应用点固定在 `prepare-dsh` 的 `dependencies:patches` 阶段（运行时树装配完成、打包进 asar 之前）。补丁不得依赖人工执行。
- 版本不符、补丁无法干净应用、应用后验证不成立——三者任一发生即**中止构建**，不允许静默降级。
- 每条偏离都是上游缺陷的本地证据：若上游将来开放 PR，连同复现步骤与补丁一并回馈。
- 现行偏离只有一条：`@deepseek-ai/libreoffice-kit@0.1.5` 用它是否能在目录里 `lstat` 到包来判断"原生引擎已安装"，而 asar 归档内该判断对所有路径都成立；Linux 从不发布原生包，于是被误判为"装了一半"并抛错，永远走不到它的 WASM 回退。

## 8. Linux 发行形态

- 产物是 `linux-unpacked/` 加 `tar.gz`，不带发行版专用安装器，也不做代码签名。
- **不自我更新**：目标 descriptor 的 `selfUpdate` 为 `false`，因此打包不附加强制更新策略，运行时也就没有更新界面。
- 是否附加更新策略由目标 descriptor 的 `selfUpdate` 决定，**不按主机平台特判**。

## 9. 发行版层文档

派生层的设计文档在 [`docs/design/`](docs/design/README.md)：分层与所有权见 `distribution.md`，兼容性规则见 `contracts.md`，子系统判定见 `critique.md`，协议层见 `protocol-host.md`。

发行版决策记录在 [`.agents/notes/proposed/architecture/2026-11-12-cordis-distribution-model.md`](.agents/notes/proposed/architecture/2026-11-12-cordis-distribution-model.md)；实施顺序与未完成事项见 [`PLAN.md`](PLAN.md)。

## 10. Change ladder

Every change is graded by its effect on the third-party-visible surface; the
grade fixes the process, and the process is never skipped.

| Grade | Trigger | Process |
|:--|:--|:--|
| L0 | bug fix; the visible surface is unchanged | fix directly; add the regression test with the fix |
| L1 | behaviour changes; the contract does not | tests first, code second; update docs if they are affected |
| L2 | the third-party-visible surface changes (protocol, slots, services, tool schema, wire format) | docs → CI tests → code, landed in one batch |

The line: if something a third-party plugin references changes, it is L2 (see
`docs/design/contracts.md`). "Docs first" means written first and merged in the
same batch as the code — never merged ahead of it, so the repository never
claims behaviour that does not exist yet. Documents carry rules that cannot be
auto-tested; CI carries the rules that can. The same rule is never written in
both places.
