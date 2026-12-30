# Norma: principles by declared scope

English | [中文](norma.zh.md)

> How Astra Harness stores rules that apply to every task an agent is authorised to > do, and how it decides which of them apply right now.

## 1. The gap this fills

The information an agent holds answers different questions, and each question has a home:

| Question | Home | Reaches the model | |:--|:--|:| | What is true about this environment | memory | injected or searched | | How is a kind of work done | skill | loaded on demand | | What does this project require | `AGENTS.md` and its kin | read from the project | | **What must hold for every task** | **nowhere** | **nothing** |

The last row is the gap. `AGENTS.md` and its successors - `CLAUDE.md`, `.cursor/rules`, `GEMINI.md` - are all *project* scoped: they apply where the file sits, and a task in a directory without one has none. The norma design discussion named the consequence directly: a permanent medium is missing for the rules, preferences and principles that must hold whenever the agent has latitude to act, and no tool in the ecosystem occupied that position.

Norma occupies it. It holds those rules, and delivers the ones that apply to what the agent is doing now.

## 2. Why the scope is declared, not observed

The obvious alternative is to work out the scope from what the agent is doing - the working directory, the files it touches, the shape of its tool calls. Each of those was measured against real session records and each fails:

| Signal | Why it fails |
|:--|:--|
| Working directory | Survives across tasks and is often unrelated to the current one |
| Files read | A session may write into a repository it never read, and read many it never touches |
| Files written | Seen only after the write the rules were meant to constrain |
| Tool call shapes | Shell commands and file edits appear in every kind of work |
| Classification by a second model | An inference for a decision the working model already holds |

The knowledge exists in exactly one place: the model's own understanding of what it is doing. So the protocol asks it to state that understanding, once, in a form the host can read:

```
[norma-scope: all/dev/lang/rust]
[norma-scope: all/dev/lang/rust, all/dev/git]
```

An adapter never guesses. It reads a declaration, validates it against the vocabulary, and records it.

## 3. What a declaration does

A declaration **replaces** the previous one rather than merging with it. The model restating its scopes is usually correcting itself, and a merge would leave the old value behind with no way to remove it.

A declaration naming a path outside the vocabulary is **rejected whole**, keeping the previous value. Partial acceptance looks like success to the model, and the rules it silently lost are the ones nobody notices missing.

Three states, none of them an error the host must handle:

| State | Injection |
|:--|:--|
| No declaration yet | Every rule under `all`, plus one prompt to declare |
| Declaration outside the vocabulary | Rejected whole; previous value kept |
| Declaration accepted | Rules for the declared scopes |

## 4. Delivery

The core is host-independent: it takes active scopes and returns rules. Delivery is the host's half.

| Host | Mechanism |
|:--|:--|
| AH/DSH | A Cordis plugin registering one prompt section per agent |
| Hermes | A shell hook on `pre_llm_call` |
| Any host with tool calling | A `norma` tool whose description advertises the vocabulary |

The text is assembled at every step with no cache to invalidate, and a failure to render degrades to the root rules rather than breaking the prompt.

## 5. Why it is a core capability

Norma is one of the harness's own capabilities, alongside RSI: both are independent repositories because each serves more than one host, and both are integrated into Astra Harness directly rather than offered as an optional plugin. A distribution that ships without the rules layer would ship without the part that says what the rules are.

Its dependency on Guile is the harness's to satisfy: the core is a Guile program, and the deployment environment provides the interpreter.

Packaging and distribution form are deliberately undecided here. What is decided is that the capability belongs to the core.

## 6. Boundaries

Three things the adapter must not do:

| Must not | Because |
|:--|:--|
| Reimplement scope matching | The core is the only implementation; two would diverge |
| Hold a cached rendering | The host assembles per step; a stale buffer defeats the point |
| Fail the assembly | A missing vocabulary or an unreadable rule must degrade to the root rules |
