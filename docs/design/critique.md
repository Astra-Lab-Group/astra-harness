# Subsystem verdicts

English | [中文](critique.zh.md)

Status: first version

Scope: one verdict per subsystem, with the evidence that supports it. Implementation order and open work live in the repository `PLAN.md`.

## Verdict vocabulary

| Verdict | Meaning | Obligation |
|:--|:--|:--|
| keep | use the upstream part | none |
| patch | change upstream code | record the reason and the removal condition |
| replace | our plugin provides the same contract | declare the contracts and pass the compatibility test |
| add | upstream has no such part | declare the contracts |
| upstream | the gap belongs upstream | record the degraded path |

## Matrix

| Subsystem | Current state | Known gap | Verdict |
|:--|:--|:--|:--|
| agent loop | event-driven turns and steps; pre-step and prompt waterfalls; tool resolution per step | none known | keep |
| session and persistence | append-only event log; replay, fork, flush; versioned format migrations | none known | keep |
| compaction | capability seam with swappable backends: token policy, image offload, tool-result pruning | compacted content has no retrieval tool | keep |
| tools and MCP | canonical output schema, UI presenters, model-facing allowlist, conditional registration; MCP reconnects and re-syncs | none known | keep |
| sandbox and approval | three file-effect modes; `workspace-write` accepts explicit extra roots | no resource limits, network policy, or socket masking | keep |
| workspace model | a project maps to one directory; sessions group by cwd | no multi-directory project entity | upstream |
| client UI | generated inventory records the seat kinds | `single` seats can only be taken over; the hero row lacks a root-scoped list seat | patch |
| desktop shell | our fork with a minimal patch set | none known | patch |
| A2A | upstream has no A2A package; ours carries tasks across restarts | host services are read structurally, with no versioned capability contract | replace |
| ACP | official `dsh-acp` peers are `workspace:*`, so it cannot be published | capabilities stop at list, resume, close | replace |
| credentials | key-name references, hot rotation, writability reporting, authorization flows | no bundled secret sources | keep |
| telemetry | OTel channels that stay silent until a consumer sends | no consent or cost surface | keep |
| memory | upstream has no memory subsystem; MCP memory provides tools only | no automatic injection into prompt assembly | add |
| agent instructions | global and project chains, local overlays, per-chain byte budget | no prompt-injection scan | keep |
| protocol entry | ACP and A2A would duplicate session mapping | no shared session-map owner | add |
| UI surfaces | Web client is the only first-party surface; no TUI | three missing seats | patch |

## Evidence

| Claim | Source |
|:--|:--|
| seat counts and kinds | `../../snapshots/design/contracts.md` |
| package count per group | `../../snapshots/design/plugin-inventory.md` |
| ACP peers are `workspace:*` | `packages/acp/acp/package.json` |
| no TUI application | `apps/` directory listing |
| sandbox accepts extra roots | `docs/subsystems/sandbox.md` |
| project maps to one directory | `packages/workspace/README.md` |
| hero row seat kinds | `packages/client/ui-conversation/src/client/contract/slots.ts` |
| UI workaround in a plugin | plugin design note for the multi-folder plugin |

## Capability gaps

- **Session persistence stops at stat, list and resume.** Upstream has no operation to remove a stored session; the distribution's design adds `delete` to the persistence surface — the session sweeper and plugin storage retention are built on it. Fork (copying a stored session) follows with the rewind design.

## Decision rules

1. A verdict cites evidence; an impression is not a verdict.
2. A patch names the condition that removes it.
3. A replacement or addition names the contracts it consumes.