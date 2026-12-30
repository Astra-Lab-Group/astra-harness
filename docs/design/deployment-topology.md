# 部署拓扑

English | [中文](deployment-topology.zh.md)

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

**Two roots, two jobs.** The instance root holds what belongs to one agent and nobody else. The shared root holds what several agents read but none of them owns.

## 2. Why not put instances under `~/.agents`

`~/.agents` is the community's conventional home for agent configuration — the place other tools look. Nesting a product namespace inside it (`~/.agents/astra-harness/<name>`) would move the meaning of the directory from "agents live here" to "products live here", and push the actually-shared content down into `~/.agents/shared`. That is redefining an existing convention rather than using it.

`~/.ah` is ours, unambiguous, and leaves `~/.agents` meaning what it means.

## 3. What each instance owns

| Path | Owner | Written by |
|:--|:--|:--|
| `~/.ah/<name>/profiles/<surface>/package.json` | the instance | the plugin market, `dsh plugin` |
| `~/.ah/<name>/profiles/<surface>/cordis.patch.yml` | the instance | the user; surface-specific |
| `~/.ah/<name>/cordis.patch.yml` | the instance | the user; identity that survives surface changes |
| `~/.ah/<name>/sessions/`, `settings.yaml` | the instance | the harness |
| `~/.agents/skills-src/` | shared | whoever maintains the shared skills |

**Nothing is written by two parties.** That is the point of splitting the roots: capabilities follow the instance, shared material is read-only to it.

## 4. Four write paths, no overlap

| Layer | Carrier | Written by |
|:--|:--|:--|
| upstream core | `@deepseek-ai/dsh-base` bundle | upstream |
| distribution capabilities | `astra-harness` bundle | us |
| surface | the profile's `dsh.profile.bundles` | the surface definition |
| **identity** | **`$DSH_HOME/cordis.patch.yml`** | the instance |
| runtime installs | `profiles/<surface>/package.json` | the market, `dsh plugin` |

The market appends to a bundles list; identity writes a home-level patch. They touch different files, so neither can clobber the other.

## 5. Brand aliases

`AH_HOME` and `AH_AGENTS_HOME` are aliases of `DSH_HOME` and `DSH_AGENTS_HOME`. An alias here means **one value with two names**, not two variables to keep in step:

- either name alone resolves the root;
- both set to the same path resolves that path;
- both set to different paths is an error, because a silent winner would make the other name a lie.

Upstream's names stay authoritative in code: the upstream interface is what other DSH tooling reads, and renaming it would create exactly the two-variable problem the alias avoids.

## 6. The current DSH deployment, and what changes

Today every instance on a machine shares `~/.dsh/profiles/<surface>`, and each instance's identity is rendered into that shared profile patch inside marker blocks. It works, and it is a compromise:

| Today | Why it is a compromise |
|:--|:--|
| one `~/.dsh` for every instance | two instances cannot have different capabilities without a renderer |
| identity rendered into a shared file | a second writer would have to know the marker convention |
| surface and identity interleaved | an identity change rewrites a surface file |

Moving to `DSH_HOME=~/.ah/<name>` removes all three: each instance gets its own profile tree, identity becomes a home-level patch nobody else writes, and the renderer is no longer needed.

## 7. Migration is a deployment change, not a code change

The harness already honours `DSH_HOME` and `DSH_AGENTS_HOME`. Adopting this topology means changing what the launcher sets:

```ini
Environment=DSH_HOME=/home/<user>/.ah/<instance>
Environment=DSH_AGENTS_HOME=/home/<user>/.agents
```

then moving the existing profile tree into the instance directory. No code path changes.

## 8. 插件如何声明兼容性

`AH_HOME` 与 `DSH_HOME` 归一化后同值，因此**插件选择读哪个名字，本身就是一份兼容性声明**：

| 插件读 | 声明 | 含义 |
|:--|:--|:--|
| `AH_HOME` / `AH_AGENTS_HOME` | **AH 专属** | 依赖 AH 在进程入口做的归一化；在裸 DSH 上会读不到 |
| `DSH_HOME` / `DSH_AGENTS_HOME` | **AH 与 DSH 通用** | 上游名字在任何组合下都成立 |

**建议**：

- **我们自己的插件**读 `AH_HOME`，声明它是 AH 生态的一部分；
- **我们希望也能在裸 DSH 上工作的插件**读 `DSH_HOME`，这样它不需要 AH 的归一化就能定位 home；
- **两种都读是错的**——那是两套变量，正是别名设计要消除的东西。

**这条规则的来源**：归一化让两个名字在任何时刻都指向同一个值，所以读哪个在 AH 上都不影响正确性； 差别只在**离开 AH 之后是否仍然工作**。声明因此是免费的，也是诚实的。

## 9. 插件兼容性矩阵

**判据是依赖，不是命名。** 一个插件在裸 DSH 上能否安装并运行，取决于它是否要求发行版 fork 的会话层（`@astra-lab-group/astra-dsh-session`）。

| 插件 | 是否需要 `@astra-lab-group/astra-dsh-session` | 在裸 DSH 上 |
|:--|:--|:--|
| `rsi` | 否 | 可安装、可运行 |
| `a2a` | 否 | 可安装、可运行 |
| `constellation` | 否 | 可安装、可运行 |
| `memory` | 否 | 可安装、可运行 |
| `approval` | 否 | 可安装、可运行 |
| `sandbox` | 否 | 可安装、可运行 |
| `access-gate` | 否 | 可安装、可运行 |
| `protocol-host` | 否 | 可安装、可运行 |
| `acp` | **是** | 安装被阻止，并指出缺哪个包 |
| `compaction` | **是** | 安装被阻止，并指出缺哪个包 |

### 怎么表达这个依赖

要求会话 fork 的插件在 `peerDependencies` 里声明它：

```json
{
  "peerDependencies": {
    "@astra-lab-group/astra-dsh-session": "workspace:*"
  }
}
```

DSH 的安装器会检查 `engines.dsh` 与 DSH peer 依赖，**不满足就阻止安装并说明原因**， 而不是装完在启动时崩溃。

**在 AH 上**：base bundle 已把 `session` 行替换为 `@astra-lab-group/astra-dsh-session`，peer 满足。 **在裸 DSH 上**：官方装的是 `@deepseek-ai/dsh-session`，peer 不满足，安装器拒绝并提示。

### 读哪个 home 变量同样是声明

| 读 | 声明 |
|:--|:--|
| `DSH_HOME` / `DSH_AGENTS_HOME` | 上游名字成立即可运行 → **AH 与 DSH 通用** |
| `AH_HOME` / `AH_AGENTS_HOME` | 依赖 AH 在进程入口做的归一化 → **AH 专有** |

上表八个通用插件读的都是 `DSH_HOME`。若某个插件将来只有在 AH 归一化之后才正确， 它才应该改读 `AH_HOME`；两种都读是两套变量，正是别名设计要消除的东西。
