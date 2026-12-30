# Sandbox: the Linux backend and its capability matrix

English | [中文](sandbox.zh.md)

Status: draft

## Scope

This document fixes what the distribution's Linux sandbox backend controls, how a backend declares what it can control, and what happens when a profile asks for something the backend cannot deliver. The seam itself — how a policy wraps a subprocess — stays upstream's.

## What upstream provides

`dsh-sandbox` wraps a subprocess argv in a file-effect policy; `dsh-sandbox-local` supplies Linux (bwrap/Landlock), macOS (Seatbelt) and Windows (ACL restricted token) backends; `dsh-sandbox-ssh` applies the same policy through a remote backend. The vocabulary is three modes — `read-only`, `workspace-write`, `danger-full-access` — and it covers **filesystem effects only**: upstream states plainly that network and process visibility are outside it.

## What this distribution adds

One additional Linux backend (`astra-dsh-sandbox`) that keeps the upstream file-effect policy and adds three controls the seam does not name:

| control | default | what it does |
|:--|:--|:--|
| `resource-limits` | **off** | memory and process-count ceilings for the whole process tree, applied as cgroup properties |
| `socket-mask` | **on** | hides the agent's and the container runtime's sockets from confined processes |
| `network-policy` | off | `none` / `host` / declared allowlist, enforced outside `SandboxMode` |

Decisions behind the defaults:

- **Resource limits off by default.** A wrong ceiling breaks legitimate builds in ways that read as infrastructure faults. A profile opts in with explicit numbers; the backend never guesses.
- **Socket masking on by default.** A confined process that can reach the agent socket can drive the harness; that is the more dangerous default. Masking is per-backend, and a backend that cannot mask must say so instead of pretending.

## Capability declaration

A backend declares its capabilities; consumers never assume parity:

```ts
interface SandboxCapabilities {
  /** Always present: every backend enforces a file-effect policy. */
  fsPolicy: true
  resourceLimits?: { memory: boolean; pids: boolean }
  networkPolicy?: Array<'none' | 'host' | 'allowlist'>
  socketMask?: boolean
}
```

Rules:

1. **A requested capability the backend lacks is an error at profile load.** No silent degradation: a profile that asked for a memory ceiling and got none believes it is protected when it is not.
2. **Only genuinely degradable settings warn.** An allowlist network policy requested from a backend that can only do `none` or `host` fails; a setting the backend supports at lower fidelity (macOS memory ceilings) warns once and states the actual fidelity.
3. **The matrix is data, not prose.** The profile validator reads it; the docs describe it.

4. **A limit lives in a cgroup or not at all.** `prlimit` is not a fallback: its process-count limit counts the whole user (a low value breaks namespace creation itself) and its address-space limit is per process, so a child that forks escapes it. A controller the slice does not delegate yields a refused load, never an accepted no-op. A CPU-time budget is a timeout, not a ceiling, and stays with the caller's timer.

## Platform reality

| control | Linux | macOS | Windows | SSH |
|:--|:--|:--|:--|:--|
| fs policy | bwrap/Landlock | Seatbelt | ACL token | remote backend |
| resource limits | cgroup v2, only for controllers the parent slice delegates | none (no tree-wide mechanism) | Job Objects | depends on the remote |
| network policy | netns / Landlock ABI 4 | Seatbelt deny (mechanism differs) | AppContainer / WFP | remote side only |
| socket mask | mount-namespace overlay | path-based deny (approx) | not possible | remote side only |

macOS, Windows and SSH keep upstream's backends; this distribution does not re-implement them.

## Non-goals

- **No new sandbox modes.** `SandboxMode` keeps three values; network policy is a separate configuration key, exactly because upstream scoped the vocabulary to file effects.
- **No fake parity.** A control is either enforced, refused, or reported as degraded; the matrix never claims what a platform cannot deliver.
- **No unbounded file tools.** Unlike the Hermes bubblewrap plugin, whose file tools run outside the sandbox, every path this distribution confines includes the file tools' effects.
- **No container backend folded in.** `podman --network=none` gives consistent semantics across platforms but a different execution model (volumes, paths); it is a separate option, not a hidden default.

## Removal condition

Delete this backend when upstream ships per-process resource limits, a network policy and socket masking behind a declared capability matrix.

## Failure semantics

| situation | result |
|:--|:--|
| requested capability absent from the backend | profile load fails, naming the capability |
| resource limit requested but unsupported on the platform | load fails (not a silent no-op) |
| socket masking unsupported | warn once at load, state that the sockets stay reachable |
| backend crashes mid-command | the command fails; no policy is assumed to have applied |
