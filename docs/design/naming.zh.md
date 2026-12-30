# 命名

[English](naming.md) | 中文

状态：第一版

范围：产品名、缩写，以及每个名字允许出现的层。

## 名字

| 项 | 值 | 用途 |
|:--|:--|:--|
| 产品名 | Astra Harness | 文档标题、GUI 标题、发行说明；不作为命令 |
| 缩写 | `ah` / `AH_` | 命令别名、环境与配置前缀、release 文件 |
| 运行命令 | `dsh` | 唯一真实命令；上游文档、脚本、插件安装照常可用 |
| 命令别名 | `ah` | 指向 `dsh` 的软链，参数原样转发 |
| 发行标记 | `dsh --version` 输出 `Astra Harness <ver> (dsh <upstream>)` | 识别发行版 |

`astra-harness` 只作为产品名出现，不作为命令。

## 产品边界

发行版是完整产品：bundle 集、我方插件、品牌标记与构建链。profile 是部署实例；编排者与执行者各持自己的 profile，仍属于同一发行版。产品归属由 bundle 集与品牌标记决定，不由 profile 名决定。

## 层

| 层 | 名字 |
|:--|:--|
| 品牌层，可改 | 产品名、版本串、banner、文档标题、release 文件 |
| 兼容层，不改 | `dsh` 命令、`dsh.*` 清单键、profile 结构、事件名、槽位 id、`@deepseek-ai/*` |
| 我方新增 | `AH_*` 环境与配置前缀；插件包名 `astra-dsh-*`（树内核心包使用 `@astra-lab-group` scope） |

1. 上游格式键不重命名：第三方插件按 `dsh.bundle.patch` 声明，改名即破坏生态。
2. `ASTRA_*` 已被更广的生态占用，不得承载产品专属变量。
3. 不使用 `ash`：与 ash shell 冲突。
4. 任何重命名都需要兼容开关，默认保持旧行为。

## 迁移

插件包名统一为 `astra-dsh-*`。存量 `dsh-astra-a2a` 已随部署切换迁移为 `astra-dsh-a2a`；树内不再保留转发包。