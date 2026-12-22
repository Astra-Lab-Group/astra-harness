# Messaging

English | [中文](messaging.zh.md)

Status: contract. Scope: the platform adapters that let a person talk to an agent from a chat product, and the shared code those adapters build on. The session mapping itself belongs to [`protocol-host.md`](protocol-host.md); an adapter translates a platform protocol into `ensureSession` and `prompt` calls and never keeps its own mapping.

## What this distribution adds

Two things, and only two:

1. **A shared messaging core** — the behaviour every platform needs and none of them should reimplement: admission, deduplication, per-conversation serialisation, chunking, backoff, and the call into the Protocol Host.
2. **One adapter per platform** — a translation layer. Telegram, Discord, Matrix, QQ (the official bot platform) and WeChat (the enterprise channel). Every adapter uses the platform's official API; personal-account automation is out of scope, by policy.

## Platform matrix

| Platform | Official channel | Transport | Real-connection verification |
|:--|:--|:--|:--|
| Telegram | Bot API | HTTP long polling | **not verified** (no bot token in the fleet) |
| Discord | Bot API (Gateway + REST) | WebSocket + REST | **not verified** |
| Matrix | Client-Server API | HTTP `/sync` loop | **not verified** |
| QQ | QQ 机器人开放平台 | WebSocket/webhook + REST | **not verified** (needs platform review) |
| WeChat | 企业微信 (WeCom) | callback + REST | **not verified** (needs enterprise credentials) |

The "not verified" column is part of the contract, not an apology: each adapter ships with protocol-level tests against a local mock, and its README repeats that a real connection has not been exercised. A profile that mounts one of these adapters is choosing behaviour that has been tested against the protocol, not against the service.

## Shared behaviour

| Behaviour | Rule |
|:--|:--|
| Admission | **Default deny.** A conversation is served only when its id appears in the allowlist. An empty allowlist serves nobody. |
| Deduplication | Each platform delivers an ordered update id. The adapter persists the last accepted id per conversation and ignores anything at or below it, so a restart cannot replay a turn. |
| Serialisation | One in-flight turn per conversation. A second message queues behind the first; it never runs concurrently. |
| Chunking | Platform message caps are respected by splitting on a boundary the platform tolerates, and the split is deterministic so a retry sends the same pieces. |
| Backoff | Platform rate limits are honoured from the value the platform returns; no fixed sleep is invented. |
| Failure | A platform error is surfaced to the conversation in one short line and logged with its code. The adapter never exits the host process. |
| Session ownership | The mapping `(protocol, external conversation id) -> session` lives in the Protocol Host. An adapter that loses its cursor re-establishes the conversation through `ensureSession`, which is idempotent. |
| Untrusted input | Message text is data, never instruction. Nothing from a platform is interpolated into a system prompt. |

## Secrets

Every adapter reads its credential from the environment (`TELEGRAM_BOT_TOKEN`, `DISCORD_BOT_TOKEN`, `MATRIX_ACCESS_TOKEN`, and their platform equivalents). No token is written to a profile, a log line, or a decision record. A missing token fails the adapter's load with a named error rather than starting a half-configured bot.

## Non-goals

- Personal-account automation for WeChat or QQ. It breaks the platforms' terms and cannot be audited; it does not enter the distribution.
- Media messages in v1. Text in, text out; attachments and voice are a later contract.
- Rich interactive surfaces (buttons, cards, modals) in v1.
- A second session model. Adapters do not group, fork or rename sessions.

## Removal condition

Delete an adapter when the platform retires its official API, or when upstream ships an adapter for that platform with the same Protocol Host contract.
