# Protocol Host

English | [中文](protocol-host.zh.md)

Status: first version

Scope: the control-plane operations, adapter contract, and boundary between control and data planes for external protocols.

## Planes

| Plane | Content | Path |
|:--|:--|:--|
| control | create, resume, close, prompt, cancel, model selection, mid-turn input | Protocol Host |
| data | token stream, session events, projections, attachments | native event and Remote API |

UI clients (Web, desktop, a future TUI) attach to the native control surface; they are not adapters. Adapters serve external protocols and external platforms only.

## Operations

| Operation | Input | Output | Rule |
|:--|:--|:--|:--|
| `ensureSession` | protocol, external session id, optional first prompt, optional per-call creation payload | internal session id | resume when mapped, create otherwise; on creation the per-call payload wins, else the per-call payload built from the adapter's configuration supplies the harness-specific creation payload, which the Host forwards without interpreting. The first prompt reaches that payload because it may derive from the message (a session title). Neither argument affects a resume; on a resume the Host still supplies the composition's default model selection as agent options, because an upstream resume does not inherit a model |
| `prompt` | session id, content, options | turn result (`state`, reply text, error text on failure, artifacts) | resolves at the turn's terminal state; the payload fields ride the native event plane until then |
| `listSessions` | protocol, optional `all` | session summaries | own protocol by default; `all` for UI aggregation |
| `closeSession` | internal session id | terminal state | history is kept |
| `cancel` | session id | terminal state | a separate path from `prompt` |
| `deleteSession` | key | mapping dropped, artifacts removed | idempotent on unknown keys; the sweeper and plugin storage retention build on it |
| `rewind` | key, inclusive event seq | new and previous session ids; the key now maps to the branch | the branch inherits the prefix through the seq and closes open turns as forked; the source session is untouched |
| `selectModel` | session id, provider, model, reasoning effort | confirmation | all three values are required; a missing effort silently falls back to the provider default. In a bare host process there is no client-plane remote surface, so model selection fails explicitly there; sessions created through the Host carry their model in the creation payload |

The Host owns one durable mapping: `(protocol, external session id) -> internal session id` plus the creation time and the last activity time; `prompt`, `cancel` and `selectModel` refresh the activity time, and `listSessions` reports it. The mapping is stored outside the upstream session schema so a restart restores it without touching upstream formats.

A future session sweeper is a policy plugin built on the existing operations (list, filter by idle time, close); the Host adds no sweep operation of its own. Retention thresholds and the sweep semantics are decided when that sweeper is designed.

Deletion is part of the contract: `deleteSession` removes a stored session's persistence artifacts and drops its mapping, and is idempotent on unknown ids — the session sweeper and plugin storage retention build on it. `rewind` is a host operation: it rewinds the mapped session to an inclusive event sequence, remaps the caller key to the resulting branch, and returns both ids. The session fork primitive stays private to the session service, so adapters and the UI share one implementation instead of each copying prefix selection.

## Adapter contract

| Member | Purpose |
|:--|:--|
| `id` | adapter identity, equal to the plugin id |
| `apply(host)` | registration entry; receives the Host handle |
| `onPrompt`, `onCancel`, `onList`, `onClose` | translate protocol events into Host calls |
| `handshake` | static fields required by the protocol handshake |

1. An adapter must not import harness internals; it depends on the Host and Cordis services.
2. An adapter must not keep a second session map.
3. An adapter must not cache agent-directory data; it reads the constellation service when needed.
4. Wire formats do not change, so external clients do not perceive the refactor.
5. The ACP adapter follows the ACP specification, not the current DSH implementation; capabilities the specification defines are implemented even when DSH lacks them.
6. Authentication follows the multi-agent blueprint: three A2A modes (off, loopback, key) and ANP as a stronger authentication tier behind the same policy.
7. Protocol task records (A2A tasks) belong to the adapter and carry the internal session id; the Host does not interpret protocol task semantics.

## Dependencies

- Required: `protocolHost` and the upstream session and agent services. The host plugin publishes itself with `ctx.provide('protocolHost')`, so adapters resolve it like any harness service.
- Optional: the read-only constellation service, injected softly; without it an adapter still works, only target discovery is unavailable.

## Non-goals for this version

- No directory, capability table, or trust levels; the constellation plugin and its SSOT own those.
- No SSOT parsing and no caching of agent data.
- No delivery queue, media conversion, or approval policy; approval uses the upstream approval events.
- No new wire protocol; the adapters implement existing ones.

## Migration

1. Keep the current plugins running.
2. Add the Host and move one protocol at a time.
3. A protocol is done when its wire tests pass, an external client sees no change, and only one session map exists.