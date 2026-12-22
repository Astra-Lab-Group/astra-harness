# The constellation snapshot and service

English | [中文](constellation-service.zh.md)

## Scope

How a distribution gives an agent the team picture — which agents exist, what each is for, how to reach it — without spending context on ad-hoc discovery. This document fixes the SSOT shape, the two surfaces that carry it, and the rules both obey. The registry's own operational rules stay in the constellation project.

## Problem

An agent that does not know its team will try to find out: `curl`, `ping` or a guessed hostname, one tool call at a time, burning context on a question that has a stable answer. Active discovery also fails in ways the model reads as a task failure. The team already knows who is in it; the harness should hand that answer over before the first turn needs it.

## Decision

One file per team is the source of truth, consumed two ways from a single load:

1. **Pre-provisioned context (primary).** A rendered, deterministic snapshot of the team lands in the prompt assembly path, so every turn starts knowing the roster, the roles, the routing rule and the delegation trigger. Concretely: a prompt section named `constellation:roster`, placed at the team-policy order slot, whose text is re-evaluated at every assembly — a registry reload is picked up by the next turn with no invalidation step. An empty roster renders no section (fail-open).
2. **Read-only service (secondary).** The same records are published as `constellation` for adapters and tools that need a programmatic answer. The service returns pre-provisioned facts; it is not a discovery protocol and never probes anything.
3. **Drop-in directory (optional).** Operator-owned extra facts — ordered files, add-to-enable, rename-to-disable — merged after the snapshot. Content belongs to the operator, never to the plugin.

The snapshot is preferred over discovery by design: discovery is reserved for a future where membership changes faster than a file can, and is not implemented now.

## The SSOT shape

One YAML file per team, resolved by `path` or `url`.

Operator drop-ins: a `dropInDir` of `*.md` files, sorted by name and appended to the roster snapshot, re-read at every assembly — adding a file enables it, renaming it out disables it, and the content belongs to the operator wholesale. An unreadable directory contributes nothing but a warning; the snapshot never fails because of it.

A local file is re-read when it changes (`reloadOnChange`, default on). A URL is fetched at mount and re-fetched every `refreshIntervalMs` (default five minutes; `0` disables the refresh). Every successful fetch refreshes the last-known-good copy at `cachePath` when one is configured; a failed URL mount serves that copy with a warning — a stale roster beats no roster — and rejects `ready()` only when no cache exists.

| Field | Meaning |
|:--|:--|
| `meta.constellation` | Team name |
| `meta.registry_version` | Version of the file's shape, not of the team |
| `agents[]` | Enumerable roster — each entry is one agent |
| `agents[].name` | Stable identifier; the routing key and the `owner` target |
| `agents[].role` | `orchestrator`, `executor`, `guardian` — the routing hint |
| `agents[].host` | Device reference; the connection layer resolves it |
| `agents[].model` | Model-tier reference; the model layer resolves it |
| `agents[].channel` | Channel reference |
| `agents[].owner` | Another agent's `name` |
| `agents[].version` | The deployment's version string |
| `agents[].patches` | Applied patch identifiers |
| `agents[].deploy_def`, `agents[].restart` | Pointers into the deployment documentation |
| `agents[].health_check` | Data describing how the owner probes it; not an instruction to this plugin |
| `agents[].card` | The agent's advertised card, as described below |

Every reference field (`host`, `model`, `channel`, `owner`) stays a reference. The snapshot reports it verbatim; resolving it belongs to the layer that owns that namespace.

## The agent card, and its extension

`card` carries what a peer needs before it calls: `description`, `skills`, and `capabilities`. When the SSOT knows something the A2A card has no field for — role, owner, device reference — that fact rides in `capabilities.extensions` under one namespaced URI:

```
urn:astra:constellation:v1
```

The extension entry is a URI plus a description; the extra facts live in the agent record. A peer that does not understand the URI ignores it, which is the point: the formal channel carries the fact, and no peer is required to parse it. `required` stays false — the card is complete without the extension.

The snapshot renders the same facts for the model, in prose: roster, role, routing rule, delegation trigger. Two surfaces, one load, no second source.

## Rendering rules

- **Deterministic.** Agents sorted by `name`; fields in a fixed order; no timestamps, no counts that change between loads. A byte-identical snapshot keeps the prompt cache warm.
- **Bounded.** The snapshot is a roster, not a transcript: one line per agent (name, role, and the exchange it takes — A2A between orchestrators, ACP for executor task hand-over), then the routing rule. Detail lives in the service and in the agents' own cards.
- **Roles describe the exchange, not a dispatch permission.** An orchestrator is the thinking counterpart (investigation, analysis, acceptance); the guardian is the maintenance counterpart (upgrades, migrations, skill and plugin updates, deployment) and is contacted like any peer — maintenance work is delegated to it too. What differs by role is who initiates what, never whether the agent may be contacted.
- **Fail-open.** An unreadable registry or an empty drop-in directory yields no snapshot and a warning; the turn proceeds without it. It never yields an empty roster that reads as "the team is empty".

## Service surface

```
ready(): Promise<void>
list(): AgentRecord[]
get(name: string): AgentRecord | undefined
registryVersion(): string | undefined
```

`ready()` resolves once the registry is loaded and rejects when the initial load failed, so a consumer that awaits it can tell "could not be read" from "no agents". Consumers inject the service softly and fall back to their configured path when it is absent. No consumer may require it.

## Non-goals

Active discovery (DNS walks, `curl`, `ping`, port scans), health probing, trust levels, capability negotiation and role-based policy are not part of this design. The snapshot answers "who is my team and how do I hand work over"; it does not verify, rank or negotiate.
