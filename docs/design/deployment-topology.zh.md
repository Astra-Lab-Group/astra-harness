# 部署拓扑

[English](deployment-topology.md) | 中文

状态：设计；当前生产的 DSH 部署是妥协形态，本文定义 AH 的规范形态 范围：实例如何在磁盘上排布，以及为什么这样排。

## 1. 两个根

```
~/.ah/                          instance root — one directory per agent
├── instance-a/                    DSH_HOME for that instance
│   ├── profiles/web/           the profile this instance boots
│   │   └── package.json        bundles list; the market installs here
│   ├── cordis.patch.yml        home-level patch: this instance's identity
│   ├── sessions/
│   └── settings.yaml
├── executor-bc01/
│   ├── profiles/acp/
│   └── cordis.patch.yml
└── iris/

~/.agents/                      shared root — DSH_AGENTS_HOME
├── skills-src/                 skill sources shared by every instance
└── ...
```

**两个根，两种职责。** 实例根放只属于某一个智能体的东西；共享根放多个智能体读取、 但谁都不独占的东西。

## 2. 为什么不把实例放在 `~/.agents` 下

`~/.agents` 是社区约定的智能体配置之家——其他工具会往那里看。在产品命名空间里嵌套 （`~/.agents/astra-harness/<name>`）会把该目录的含义从“智能体住这里”改成“产品住这里”， 并把真正共享的内容挤到 `~/.agents/shared`。那是重新定义既有约定，不是利用它。

`~/.ah` 是我们的、无歧义，也让 `~/.agents` 保持它本来的含义。

## 3. 每个实例拥有什么

| 路径 | 归属 | 由谁写 |
|:--|:--|:--|
| `~/.ah/<name>/profiles/<surface>/package.json` | 实例 | 插件市场、`dsh plugin` |
| `~/.ah/<name>/profiles/<surface>/cordis.patch.yml` | 实例 | 用户；表面特定 |
| `~/.ah/<name>/cordis.patch.yml` | 实例 | 用户；跨表面存续的身份 |
| `~/.ah/<name>/sessions/`、`settings.yaml` | 实例 | harness |
| `~/.agents/skills-src/` | 共享 | 共享技能的维护者 |

**没有任何文件由两方写。** 这正是分根的目的：能力跟随实例，共享材料对实例只读。

## 4. 四条写路径，互不重叠

| 层 | 载体 | 写者 |
|:--|:--|:--|
| 上游核心 | `@deepseek-ai/dsh-base` bundle | 上游 |
| 发行版能力 | `astra-harness` bundle | 我们 |
| 表面 | profile 的 `dsh.profile.bundles` | 表面定义 |
| **身份** | **`$DSH_HOME/cordis.patch.yml`** | 实例 |
| 运行时安装 | `profiles/<surface>/package.json` | 市场、`dsh plugin` |

市场追加 bundles 列表；身份写 home 级 patch。两者碰的是不同文件，谁也覆盖不了谁。

## 5. 品牌别名

`AH_HOME` 与 `AH_AGENTS_HOME` 是 `DSH_HOME` 与 `DSH_AGENTS_HOME` 的别名。 这里的别名指**一个值、两个名字**，不是两个要同步的变量：

- 任一名字单独设置即可解析该根；
- 两个都设且路径相同，解析为该路径；
- 两个都设但路径不同是错误——静默地让某一个胜出，会让另一个名字成为谎言。

上游的名字在代码中仍是权威：上游接口是其他 DSH 工具读取的对象，改名会正好造出 别名想要避免的“两套变量”。

## 6. 当前的 DSH 部署，以及要改什么

今天同机的所有实例共用 `~/.dsh/profiles/<surface>`，每个实例的身份被渲染进那个共享 profile patch 的标记块里。它能工作，但是妥协：

| 今天 | 为何是妥协 |
|:--|:--|
| 所有实例共用一个 `~/.dsh` | 两个实例要有不同能力，就需要渲染器 |
| 身份渲染进共享文件 | 第二个写者必须知道标记块约定 |
| 表面与身份交织 | 改身份会重写表面文件 |

迁到 `DSH_HOME=~/.ah/<name>` 后三者都消失：每个实例有自己的 profile 树，身份成为 无人与之竞争的 home 级 patch，渲染器不再需要。

## 7. 迁移是部署变更，不是代码变更

harness 已经支持 `DSH_HOME` 与 `DSH_AGENTS_HOME`。采用这套拓扑意味着改启动器设置什么：

```ini
Environment=DSH_HOME=/home/<user>/.ah/<instance>
Environment=DSH_AGENTS_HOME=/home/<user>/.agents
```

然后把现有 profile 树移进实例目录。**不涉及任何代码路径改动。**

## 8. 插件如何声明兼容性

`AH_HOME` 与 `DSH_HOME` 归一化后同值，因此**插件选择读哪个名字，本身就是一份兼容性声明**：

| 插件读 | 声明 | 含义 |
|:--|:--|:--|
| `AH_HOME` / `AH_AGENTS_HOME` | **AH 专属** | 依赖 AH 在进程入口做的归一化；在裸 DSH 上读不到 |
| `DSH_HOME` / `DSH_AGENTS_HOME` | **AH 与 DSH 通用** | 上游名字在任何组合下都成立 |

建议：

- 我们自己的插件读 `AH_HOME`，声明它是 AH 生态的一部分；
- 希望也能在裸 DSH 上工作的插件读 `DSH_HOME`，这样不依赖 AH 的归一化就能定位 home；
- **两种都读是错的**——那是两套变量，正是别名设计要消除的东西。

这条规则的来源：归一化让两个名字在任何时刻指向同一个值，所以读哪个在 AH 上都不影响正确性； 差别只在离开 AH 之后是否仍然工作。声明因此是免费的，也是诚实的。

## 9. 插件兼容性矩阵

判据是依赖，不是命名。一个插件在裸 DSH 上能否安装并运行，取决于它是否要求发行版 fork 的会话层（`@astra-lab-group/astra-dsh-session`）。

| 插件 | 需要 `@astra-lab-group/astra-dsh-session` | 在裸 DSH 上 |
|:--|:--|:--|
| `rsi` | 否 | 可安装、可运行 |
| `a2a` | 否 | 可安装、可运行 |
| `constellation` | 否 | 可安装、可运行 |
| `memory` | 否 | 可安装、可运行 |
| `approval` | 否 | 可安装、可运行 |
| `sandbox` | 否 | 可安装、可运行 |
| `access-gate` | 否 | 可安装、可运行 |
| `protocol-host` | 否 | 可安装、可运行 |
| `acp` | 是 | 安装被阻止，并指出缺哪个包 |
| `compaction` | 是 | 安装被阻止，并指出缺哪个包 |

### 如何表达这个依赖

要求会话 fork 的插件在 `peerDependencies` 中声明：

```json
{
  "peerDependencies": {
    "@astra-lab-group/astra-dsh-session": "workspace:*"
  }
}
```

DSH 安装器检查 `engines.dsh` 与 DSH peer 依赖，不满足即阻止安装并说明原因， 而不是装完在启动时崩溃。

在 AH 上：base bundle 已把 `session` 行替换为 `@astra-lab-group/astra-dsh-session`，peer 满足。 在裸 DSH 上：官方装的是 `@deepseek-ai/dsh-session`，peer 不满足，安装器拒绝并提示。

### 读哪个 home 变量同样是声明

| 读 | 声明 |
|:--|:--|
| `DSH_HOME` / `DSH_AGENTS_HOME` | 上游名字成立即可运行 → AH 与 DSH 通用 |
| `AH_HOME` / `AH_AGENTS_HOME` | 依赖 AH 在进程入口做的归一化 → AH 专有 |

上表八个通用插件读的都是 `DSH_HOME`。若某插件将来只有在 AH 归一化之后才正确， 它才应该改读 `AH_HOME`；两种都读是两套变量，正是别名设计要消除的东西。
