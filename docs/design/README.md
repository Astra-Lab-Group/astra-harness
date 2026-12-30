# Design documents

English | [中文](README.zh.md)

Status: first version

Scope: index of the distribution-layer documents for this derivation. Upstream product documentation lives in the repository `docs/`; governance lives in `GOVERNANCE.md`.

## Documents

| Document | Type | Content |
|:--|:--|:--|
| [`distribution.md`](distribution.md) | reference | layers, plugin classes, ownership, sync flow, bundle set |
| [`contracts.md`](contracts.md) | reference | contract classes, the two contract owners, rules, change procedure |
| [`critique.md`](critique.md) | reference | one verdict per subsystem with its evidence |
| [`protocol-host.md`](protocol-host.md) | reference | control-plane operations and the adapter contract |
| [`constellation-service.md`](constellation-service.md) | reference | the read-only registry service contract |
| [`naming.md`](naming.md) | reference | product name, abbreviation, command alias, layers |

## Reading order

1. `distribution.md` for the boundary.
2. `contracts.md` for what must keep working.
3. `critique.md` for the verdict per subsystem.
4. `protocol-host.md` for the protocol layer.

## Generated inventories

The package and contract inventories are generated, never hand-edited:

```bash
python3 scripts/distro-contract-inventory.py > snapshots/design/contracts.md
python3 scripts/distro-plugin-inventory.py    > snapshots/design/plugin-inventory.md
```

## Decisions

The distribution decision is recorded as an Agent Note under `.agents/notes/proposed/architecture/`. Implementation order and open work live in the repository `PLAN.md`.