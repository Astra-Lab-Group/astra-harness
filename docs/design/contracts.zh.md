# 兼容性契约

[English](contracts.md) | 中文

状态：第一版

范围：判定改动是否破坏插件的契约类别，以及保证替换安全的规则。

## 契约类别

| 类别 | 载体 | 破坏示例 |
|:--|:--|:--|
| 宿主服务 | Cordis `inject` 的服务名与对象形状 | 改名、删方法、改返回值 |
| 事件 | `agent/*`、`session/*`、`fs/*` 的名称与载荷 | 改名、删字段、改语义 |
| 客户端槽位 | `SlotMap` 的 id、kind、scope、owner props | 删槽位、single 改 list、缩窄 props |
| Remote API | 由 `@Remote` 与 `@RemoteScope` 生成的 Typert 描述 | 改方法签名、改 lookup key、改访问策略 |
| 组合 | profile 层序、`dsh.bundle.patch`、`package.json` 的 `dsh` 字段 | 改 patch 语法、改层序、改注册归属 |

第三方插件引用到的东西就是契约，不管它由哪个包声明。

## 两类契约

| 类别 | 归属 | 我们的承诺 |
|:--|:--|:--|
| 继承：上游服务、事件、槽位、Remote API | 上游 | 不做独立承诺；跟随上游破坏，并在发行说明中标注 |
| 自有：`AH_*`、Protocol Host、我们新增的字段与格式 | 我们 | 只增不改；弃用跨两个 minor 版本 |

不对上游之外额外承诺稳定：承诺越长越无法兑现，最后变成债。

## 规则

1. 自有契约只增不改；继承契约跟随上游，包括破坏性变更。
2. 自有契约弃用先加替代、标记 deprecated，跨一个 minor 再删；继承契约按上游节奏。
3. 替换插件通过现有 `inject` 声明与自身文档说明消费的契约；不新增清单字段。
4. 兼容性测试是门禁：官方插件与我方插件同装一个 profile，缺槽位或缺服务即失败。
5. 清单由脚本生成：`scripts/distro-contract-inventory.py` 写出 `snapshots/design/contracts.md`。

## 变更流程

改槽位、服务或事件之前，先回答三个问题：

1. 还有谁在用？查生成物与上游 `packages/`。
2. 我方替换插件是否依赖旧语义？
3. 第三方拿不到它时会明确报错还是静默消失？静默消失最危险，必须保留。

## 清单

```bash
python3 scripts/distro-contract-inventory.py > snapshots/design/contracts.md
```