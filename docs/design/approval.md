# Approval: the decision chain

English | [中文](approval.zh.md)

Status: draft

## Scope

This document fixes the approval decision chain at rule granularity: which sources may decide, in what order, what each source may return, what happens when nobody decides, and what is recorded. Tool policy catalogues and sandbox mechanics are not here — the sandbox decides what is permitted; this chain decides whether a permitted call is asked about at all.

## What upstream provides, and what it lacks

DSH ships an approval seam: a session policy (`ask` / `never`) applied before any answerer, an answerer waterfall, and an audit pair (`approval/asked` + `approval/decided`). Its decision vocabulary is `allowed-once`, `rejected`, `cancelled`, `unavailable` — there is **no persistent allow** and **no abstention** from an automatic decider.

The experimental `auto-review` plugin hooks `tools/pre-execute` and, only under the `auto` permission preset, classifies risk with the current model and returns `allow` or `deny`. It has no abstention path and writes no decision record.

This distribution keeps the seam and replaces the single-shot classifier with an ordered chain.

## The chain

```
rules -> jev -> llm -> human -> deny
```

Each source answers one question with a bounded, typed result:

```
{ decision: 'allow' | 'deny' | 'ask', reason?: string }
```

`ask` means abstention: the source declines to decide and the next source is consulted. **Abstention is a first-class answer**, never an error and never an implicit allow.

Rules:

1. **The harness owns the options.** A source may only return one of the three values above; anything else is treated as `ask`. A model can never invent a decision the harness did not offer.
2. **The harness re-checks every answer.** A source's `allow` is honoured only when its own preconditions hold (the rules source only allows what its catalogue names; the model source only allows when its answer parses and names one of the offered values).
3. **Order is deterministic.** Rules run before any model: cheap, predictable judgements first, model judgement only for what rules leave undecided.
4. **Silence denies.** If the chain is exhausted, or a source throws, times out, or is unavailable, the outcome is `deny`. The seam's own fail-closed behaviour is preserved, never bypassed.
5. **Every decision is recorded** (see below) with the source that produced it.

## Sources

**rules** — a static catalogue of predicates over the tool call: command patterns, path scopes, tool names. Match on the command or the path, not on a tool name: tool names differ between compositions (`bash` here, `terminal` elsewhere), and a rule keyed to the wrong name silently abstains. It returns `allow`, `deny`, or `ask`. A rule that matches nothing abstains. The catalogue is deterministic and testable without a model.

**jev** — the decision-model layer: the harness presents a bounded question with enumerated options, the model returns one option or abstains, the harness validates the pick. Reserved in v1: the interface exists, no implementation ships.

**llm** — the model judgement derived from `experimental-auto-review`'s risk classification, narrowed to the typed result above and given the abstention path the original lacks. It sees the same bounded context the original builds (the tool call, the session's recent message history, the shown schemas) and must not see more.

**human** — the seam's existing answerer waterfall. Unchanged: interactive surfaces, ACP bridges and automation answerers keep working.

**deny** — the terminal fallback, not a source.

## Decision record

One event per decision, written to the requesting session, reusing the seam's audit pair and extending its payload:

```jsonc
{ "approval": "asked",
  "callId": "…",
  "source": "rules" | "jev" | "llm" | "human" | "deny",
  "options": ["allow", "deny", "ask"],
  "choice": "allow" | "deny" | "ask",
  "reason": "…",
  "outcome": "allowed-once" | "rejected" | "cancelled" | "unavailable"
}
```

`source` answers who decided; `outcome` keeps the seam's vocabulary so existing readers keep working. A decision whose source abstained and whose outcome came from the human records `source: "human"`.

## Named presets

Users select one name; each expands to a chain. The presets register through the existing `permissionPresets` service, so the client's preset picker needs no new surface.

| preset | sandbox | chain |
|:--|:--|:--|
| `yolo` | `danger-full-access` | none: every permitted call proceeds |
| `manual` | `workspace-write` | `human` |
| `smart` | `workspace-write` | `rules -> jev -> llm -> human` |
| `strict` | `read-only` | `rules (deny or ask only) -> human` |

`strict`'s rules source may never `allow`: it can reject outright or escalate to the human.

## Non-goals

- **Persistent allow rules.** No scoped "always allow" in this design. The chain decides per call; persistence, scope and revocation need their own design.
- **Learned rule sets.** Deriving rules from decision records is a later tier; the record format above is what such a tier would consume.
- **Ledger and statistics.** Counting which rules ask most and how long humans take is observability, not part of the decision contract.
- **Batch pre-approval.** Approving a batch before a turn starts is a UX feature over the same seam; it does not change the chain.

## Removal condition

Delete this chain when upstream ships an ordered, multi-source approval decision with abstention and a decision record. Until then the chain is the distribution's addition and its tests are the contract.

## Failure semantics

| situation | outcome |
|:--|:--|
| a source throws or times out | that source abstains; the chain continues |
| the chain is exhausted | `deny` |
| the agent's session has no answerer for `ask` | composition-dependent: an unattended composition may install an auto-approver, so `ask` does **not** fail closed there. The chain must deny dangerous calls itself rather than rely on the seam |
| the plugin is unmounted | the seam's default behaviour, unchanged |
