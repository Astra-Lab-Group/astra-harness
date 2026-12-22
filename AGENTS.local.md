# AGENTS.local.md — 私有层（仅 L1 及更低信任层级可见）

本文件承载**不能进入公开层级**的操作事实：远端地址、机器拓扑、路径、凭据指向。
公开投影（≥ L2）必须整体剔除本文件。治理规则本身见 `GOVERNANCE.md`。

## 远端

| 名称 | 地址 | 层级 | 角色 |
|:--|:--|:--|:--|
| `origin` | 私有 Forgejo，`astra-harness`（私有仓） | L1 | **唯一权威**；`main` 与发行 tag 的推送目标 |
| `upstream` | `https://github.com/deepseek-ai/deepseek-harness.git` | — | 只读上游；push URL 为禁用哨兵，推送必失败 |

- 权威只有一个：任何机器的改动必须先落到 `origin`，构建机只从 `origin` 取代码。
- 当前尚无公开远端（L3）。公开化时须先确定投影名称，再按 `GOVERNANCE.md` §2 的投影规则产出。

## 机器与路径

| 机器 | 编排者 | 角色 | 开发副本路径 |
|:--|:--|:--|:--|
| dev-node（learn-node） | Iris | 当前的 L0 开发副本 + 构建机（32 核 / 30G，`/home` 余 ~160G） | `~/Projects/astra/astralab-dsh` |
| ops-host（home-centre） | Angelia | 舰队运维、凭据域；**本仓不在此保留副本**（`/home` 仅余 ~12G） | — |
| 未来工作站（X11DPi-NT 双路 6250/6254） | 待命名 | 接管 L0 与构建主战场 | 届时登记 |

- 构建用户与 `act_runner` 容器**不持身份密钥**；密钥挂在承载编排者的用户下。
- 签名按机分布、不跨机搬运：该机的构建/调试/发行签名由该机编排者就地完成。

## 凭据指向

- Forgejo 推送凭据：按 `credential-store-management` 技能的三层查法（KeePassXC → GPG YAML → `.env`）取用；条目名待登记于该技能，**不在此处写值**。
- GPG 身份密钥：`B01ECDF27D2D156D`（`Alrcatraz <alrcatraz@gmx.com>`），dev-node 与 ops-host 各持一份私钥。

## 层归属（Layer attribution）

- **允许携带实例事实**：`AGENTS.local.md`（本文件）、`UPSTREAM`（仅含公开可得的 tag 与 sha）
- **必须干净**：`GOVERNANCE.md`、`README*`、`docs/**`、`apps/**`、`scripts/**`、`packages/**`
- 默认规则：不在允许清单内的一切内容，进入任何 ≥ L2 投影前都必须干净。
