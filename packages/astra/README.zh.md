---
description: "astra 包组：Astra Harness 新增或改写的若干能力——准入、审批、记忆、沙箱、递归自我改进、桌面主题与 ACP 适配器。"
kind: "package-group"
---

# astra/ — Astra Harness 新增的能力

[English](README.md) | 中文

## 概述

`astra/` 组承载本发行版在上游 DSH 之上新增或改写的若干能力。每个包保留上游缝，并贡献自己的策略：按调用方身份准入、有序审批决策链、按字符预算注入的持久 markdown 记忆层、带资源限制的沙箱后端、递归自我改进、桌面主题，以及 ACP 适配器。已迁至独立仓库的包不在此列出。

## 目录

- [包](#packages)
- [相关文档](#related-documentation)
- [开发备注](#dev-note)

-----

<a id="packages"></a>
## 包

| 包 | 职责 |
|---|---|
| [`../bundle/astra/`](../bundle/astra/README.zh.md) | 由发行版 profile bundle 启用的递归自我改进能力 |
| [`ui-theme/`](ui-theme/README.zh.md) | 桌面主题：配色、字体、图标替换与外观设置行 |

<a id="related-documentation"></a>
## 相关文档

- [凭据子系统参考](../../docs/subsystems/credentials.zh.md) — 这些包所解析的凭据缝。
- [审批子系统参考](../../docs/subsystems/approval.zh.md) — 该链所置于之前的用户审批缝。
- [沙箱子系统参考](../../docs/subsystems/sandbox.zh.md) — 该后端所实现的文件效应缝。

<a id="dev-note"></a>
## 开发备注

无。
