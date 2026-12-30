# Session tools

English | [中文](session-tools.zh.md)

The model-facing session surface. Function decides the plugin split: five read tools come from the upstream `tool-session-query` plugin, and `session_rewind` ships as the `rewind` subpath of `@astra-lab-group/astra-dsh-session`. Consumption stays one surface — all six tools register through `tools.register`, so the model and any plugin that reads the tool catalog meet the same registry; they share one authorization rule and open no socket.

## Tools

| Tool | Input | Output | Rule |
|:--|:--|:--|:--|
| `session_search` | query, optional filters | the strongest matching event per session | cursor-free; capped by `maxSearchResults` |
| `session_event_search` | session id (default: the caller) and query | matching events | the current session excludes the step performing the call |
| `session_trace` | session id | the visible lineage | ancestors and descendants the caller may see |
| `session_event_trace` | session id and seq | replacements and relationships of one event | shadowed ranges included |
| `session_event_read` | session id and seq, optional before/after | one unabridged event plus neighbour summaries | shadowed ranges included |
| `session_rewind` | session id (default: the caller) and inclusive seq | the new branch id | forks through the session service; the source keeps every event |

## Authorization

One rule for all six: a target is authorized when it is the caller's own session or its header `cwd` equals the caller's. Anything else fails with `SESSION_QUERY_TOOL_UNAUTHORIZED`.

## Rewind

- The fork primitive stays private to the session service, so the protocol host, the UI and these tools share one implementation.
- The branch inherits the prefix through the inclusive seq and closes open turns as forked; the source session is untouched.
- The result names both ids and states which conversation keeps running: the source. Resuming the branch is a separate act — open it, or remap a protocol key to it through the host control plane.
- A rejected rewind surfaces as `SESSION_REWIND_REJECTED` with the session service's reason: unknown session, or a sequence outside `0..last`.
- Rewind is not concurrency safe: it mutates the session store.

## Composition

The `astra-harness` bundle mounts both plugins — `tool-session-query` for the reads, `tool-session-rewind` for the fork — each enabled because it opens no socket. A profile disables either by restating its row with `disabled: true`.
