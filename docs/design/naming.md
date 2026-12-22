# Naming

English | [中文](naming.zh.md)

Status: first version

Scope: the product name, its abbreviation, and the layers each name may appear in.

## Names

| Item | Value | Use |
|:--|:--|:--|
| product name | Astra Harness | document titles, GUI title, release notes; not a command |
| abbreviation | `ah` / `AH_` | command alias, environment and configuration prefix, release file |
| runtime command | `dsh` | the only real command; upstream documents, scripts, and plugin installs keep working |
| command alias | `ah` | symlink to `dsh`, arguments forwarded unchanged |
| release marker | `dsh --version` prints `Astra Harness <ver> (dsh <upstream>)` | identify the distribution |

`astra-harness` appears only as the product name, never as a command.

## Product boundary

The distribution is a complete product: a bundle set, our plugins, a brand marker, and a build chain. A profile is a deployment instance; the orchestrator and an executor each keep their own profile and remain part of the same distribution. Product identity comes from the bundle set and the brand marker, not from a profile name.

## Layers

| Layer | Names |
|:--|:--|
| brand, changeable | product name, version string, banner, document titles, release file |
| compatibility, unchanged | `dsh` command, `dsh.*` manifest keys, profile structure, event names, slot ids, `@deepseek-ai/*` |
| ours | `AH_*` environment and configuration prefix; plugin package names `astra-dsh-*` (in-tree core packages carry the `@astra-lab-group` scope) |

1. Upstream format keys are not renamed: third-party plugins declare `dsh.bundle.patch`, so a rename breaks the ecosystem.
2. `ASTRA_*` is already used by the wider ecosystem and must not carry product-specific variables.
3. `ash` is not used: it collides with the ash shell.
4. Any rename needs a compatibility switch and keeps the old behaviour by default.

## Migration

Plugin package names converge on `astra-dsh-*`. The old `dsh-astra-a2a` package migrated to `astra-dsh-a2a` when the deployment switched; no forwarding package remains in the tree.