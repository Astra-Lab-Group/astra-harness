# Compatibility contracts

English | [中文](contracts.zh.md)

Status: first version

Scope: the contract classes that decide whether a change breaks plugins, and the rules that keep replacements safe.

## Contract classes

| Class | Carrier | Breaking example |
|:--|:--|:--|
| host service | Cordis `inject` service name and object shape | rename, removed method, changed return value |
| event | `agent/*`, `session/*`, `fs/*` names and payloads | rename, removed field, changed meaning |
| client slot | `SlotMap` id, kind, scope, owner props | removed slot, single changed to list, narrowed props |
| Remote API | Typert descriptors generated from `@Remote` and `@RemoteScope` | changed method signature, changed lookup key, changed access policy |
| composition | profile layer order, `dsh.bundle.patch`, `package.json` `dsh` fields | changed patch syntax, changed layer order, changed registration owner |

Anything a third-party plugin references is a contract, regardless of the package that declares it.

## Two contract owners

| Class | Owner | Our promise |
|:--|:--|:--|
| inherited: upstream services, events, slots, Remote API | upstream | no independent promise; we follow upstream breakage and note it in release notes |
| owned: `AH_*`, Protocol Host, our added fields and formats | us | additive only; deprecation spans two minor versions |

We do not claim stability beyond upstream, because a longer promise cannot be kept and becomes debt.

## Rules

1. Owned contracts are additive; inherited contracts follow upstream, including breaking changes.
2. Owned deprecations add a replacement first, mark the old item deprecated, and remove it after one minor version; inherited contracts follow the upstream cadence.
3. A replacement plugin declares the contracts it consumes through existing `inject` declarations and its own documentation; no new manifest field is invented.
4. The compatibility test is a gate: official plugins and our plugins mount in one profile; a missing slot or service fails the gate.
5. The inventory is generated, never hand-written: `scripts/distro-contract-inventory.py` writes `snapshots/design/contracts.md`.

## Change procedure

Before changing a slot, service, or event, answer three questions:

1. Who still uses it? Check the generated inventory and upstream `packages/`.
2. Does one of our replacement plugins rely on the old meaning?
3. When a third-party plugin cannot obtain it, does it fail loudly or silently disappear? Silent disappearance is the dangerous case, so keep it.

## Inventory

```bash
python3 scripts/distro-contract-inventory.py > snapshots/design/contracts.md
```