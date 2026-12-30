---
description: "The distribution's own profile layer: astra rows mounted over the upstream core, for users composing or customizing a profile."
kind: "package-bundle"
---

# astra-harness

English | [中文](README.zh.md)

## Summary

Every Astra Harness surface stacks three layers: `@deepseek-ai/dsh-base` supplies the upstream core, this bundle adds the rows that are ours, and the profile's own patch adds the instance's surface and bindings. Shipped profiles already include it, so you add or remove it by editing a profile rather than importing anything — this package is not a library. Rows that would open a listening socket stay off until a profile enables them.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

A profile stacks the layers in order:

```
@deepseek-ai/dsh-base        the upstream core — not ours, and not edited
        ↓
astra-harness                this bundle: the distribution's own rows
        ↓
profile cordis.patch.yml     the instance's surface and bindings
        ↓
identity layer               the instance's name, model and capability scope
```

### What this bundle adds

| Row | Purpose | Default |
|:--|:--|:--|
| `astra-protocol-host` | six-operation control plane over sessions | on |
| `astra-session`, `astra-credentials`, `astra-sandbox`, `astra-compaction` | our replacements for upstream rows; each disables the upstream row it replaces | on |
| `vault`, `keyring` | the credential domains (new capabilities, not replacements) | on |
| `astra-approval`, `astra-memory` | additions with no upstream equivalent | on |
| `astra-constellation` | the fleet roster over the shared fact layer | on |
| `rsi` | instance-scoped observation and review; improvement and ledger writes remain off until explicitly configured | on |
| `astra-a2a`, `astra-acp`, `acp-ws` | inter-agent transports; both are network-facing | **off** |
| `astra-access-gate` | unified tool-service authorisation | on |
| `mcp-client`, `mcp-manager` | MCP connections to external tool services | on |
| `schedule` | host-wide durable reminders | on |

### Network-facing rows are off by default

A distribution should not open listening sockets until someone asks it to. A profile enables a row by restating it with `disabled: false` and its configuration.

<a id="understand-the-implementation"></a>
## Understand the implementation

### Why the middle layer exists

Upstream's core is a definition we track; adding to it would turn every upstream sync into a conflict. Rows that are ours live here, where a rebase stays clean.

<a id="dev-note"></a>
## Dev Note

Each row in `cordis.patch.yml` names a package this manifest declares, so a row cannot mount something the bundle does not depend on. The plugin entries are subpath exports (`/plugin`, `/ws`); the root `tsdown.config.ts` entry must emit them, or a clean checkout ships a bundle that cannot load those rows while a stale `lib/` on a developer's machine hides it.

## Model Experience

Indirectly, through the plugins the bundle mounts; each one owns its own model-facing contribution.

#### KV Cache effect

The bundle itself issues no request and rewrites no content; whatever a mounted plugin contributes appends through that plugin's own path.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The identity layer is applied per instance; the bundle ships no identity rows.
- **Composition, not capability** — every model-facing behaviour belongs to a mounted package, so this bundle's limits are the union of theirs.
- **Network surfaces ship disabled** — a2a, acp, and acp-ws start disabled until a profile enables them.
