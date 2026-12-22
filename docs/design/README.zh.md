# 设计文档

[English](README.md) | 中文

状态：第一版

范围：本派生层文档的索引。上游产品文档在仓库 `docs/`；治理规则在 `GOVERNANCE.md`。

## 文档

| 文档 | 类型 | 内容 |
|:--|:--|:--|
| [`distribution.md`](distribution.zh.md) | reference | 分层、插件类别、所有权、同步流程、bundle 集 |
| [`contracts.md`](contracts.zh.md) | reference | 契约类别、两类契约、规则、变更流程 |
| [`critique.md`](critique.zh.md) | reference | 每个子系统一个判定与证据 |
| [`protocol-host.md`](protocol-host.zh.md) | reference | 控制面操作与适配器契约 |
| [`constellation-service.md`](constellation-service.zh.md) | 参考 | 只读 registry 服务契约 |
| [`naming.md`](naming.zh.md) | reference | 产品名、缩写、命令别名、层 |

## 阅读顺序

1. `distribution.md` 看边界。
2. `contracts.md` 看什么必须继续工作。
3. `critique.md` 看每个子系统的判定。
4. `protocol-host.md` 看协议层。

## 生成物

包清单与契约清单由脚本生成，不手改：

```bash
python3 scripts/distro-contract-inventory.py > snapshots/design/contracts.md
python3 scripts/distro-plugin-inventory.py    > snapshots/design/plugin-inventory.md
```

## 决策

发行版决策记录在 `.agents/notes/proposed/architecture/` 的 Agent Note。实施顺序与未完成事项在仓库根的 `PLAN.md`。