# Credentials: the vault backend extension point

English | [中文](credentials.zh.md)

Status: draft

## Scope

This document fixes how vault backends plug into the credential seam, what each side owns, and what happens when a backend cannot deliver. The seam's semantics — references, resolution per operation, the two key spaces — stay upstream's; so do the file-effect-free rules like "an empty stored value is absent everywhere".

## What upstream provides

`dsh-credentials` defines the `CredentialProvider` service (a Cordis singleton with a fixed name) over two key spaces: a `CredentialRef` answers "what is behind this environment-variable name" and a `CredentialKey` answers "what credential does this plugin hold". `dsh-credentials-local` implements it with four ambient layers (`env`, `file`, `project-env`, `user-env`) and is the shipped provider.

Consumers re-resolve once per operation and never cache across operations — that per-operation read is the hot-update mechanism.

## What this distribution adds

Upstream's service name is a singleton and the bundled provider subclasses the seam, so mounting a second provider **replaces** the first. This distribution therefore forks the seam once:

| package | role |
|:--|:--|
| `@astra-lab-group/astra-dsh-credentials` | the seam with the vault-backend extension point and the chain `vault → local` |
| `astra-dsh-credentials-local` | the four ambient layers (`env`, `file`, `project-env`, `user-env`) absorbed from `dsh-credentials-local`; the chain's local delegate |
| `astra-dsh-credentials-keepassxc` | the first vault backend (KeePassXC), thin: it owns only its own conventions |

The fork does not learn about specific vaults. Everything tool-specific — TOTP seed attribute names, attachment export, session lifetimes, staleness checks — belongs to the backend that declares the capability.

## The extension point

```ts
import type { CredentialInfo, CredentialRef } from '@astra-lab-group/astra-dsh-credentials/types'
import type { ResolvedCredential } from '@astra-lab-group/astra-dsh-credentials'
import type { VaultCapabilities, VaultOptions } from '@astra-lab-group/astra-dsh-credentials'

interface VaultBackend {
  /** Stable id used in composition, e.g. `keepassxc`. */
  readonly id: string
  /** Declared matrix; the seam validates requests against it at load. */
  readonly capabilities: VaultCapabilities
  /** Unlock and warm up. Failure resolves to "unconfigured", never a crash. */
  init(options: VaultOptions): Promise<void>
  /** Resolve one reference. Per call; staleness is the backend's concern. */
  resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined>
  /** Describe without exposing values — configured state and source only. */
  describe(ref: CredentialRef): Promise<CredentialInfo>
  /** Release locks, sessions and temp files. */
  close(): Promise<void>
}
```

## Field kinds and value shapes

The seam passes a generic vocabulary; the backend maps it to its own tool:

| kind | meaning | value shape |
|:--|:--|:--|
| `attribute` | a named custom field (the house convention's main channel) | string |
| `login` | the entry's username or password | string |
| `attachment` | a named binary attachment | **path** of an exported temp file (0600) |
| `totp` | a one-time password computed at resolve time | string |

A capability the backend lacks is `false` in its matrix; a composition that requests it fails at load. Backends declare, the seam never assumes.

## Who owns what

| concern | owner |
|:--|:--|
| chain order (`vault → local`) and load-time validation | the fork (`@astra-lab-group/astra-dsh-credentials`) |
| ambient fallback layers (`env`, `file`, `project-env`, `user-env`) | the fork |
| unlock strategy, seed attribute names, session lifetime, staleness | the backend |
| hot-update intent ("a change reaches the next operation") | the backend, stated in its contract |

The hot-update rule is restated per backend rather than enforced globally: a KeePass backend may stat the database file and re-read on change, another may refetch per call — both satisfy the intent, and each contract says which it does.

## Failure semantics

| situation | result |
|:--|:--|
| unlock fails or the vault is absent | the backend reports unconfigured; startup proceeds |
| requested field kind unsupported | load fails, naming the kind |
| backend resolve throws | the seam treats it as unconfigured and logs |
| read-only backend asked to `set`/`unset` | the backend throws; `describe` reports `writable=false` |

A failed unlock never blocks startup and never surfaces a value.

## The KeePassXC backend

Read-only; matrix: `attribute` ✓, `login` ✓, `attachment` ✓, `totp` ✓, `passkey` ✗, `bulkList` ✓. Details — commands, the `open` session, stat-based invalidation, the TOTP seed conventions — are the backend's contract (`astra-dsh-credentials-keepassxc`, `docs/design/main.md`).

## Non-goals

- **No write path in v1.** `set`/`unset` on vaults is refused; credentials are managed in the vault's own tooling.
- **No passkey support.** Every CLI surveyed can store but not read passkeys.
- **No Bitwarden Secrets Manager backend.** Its flat key/value model does not fit the house convention; it may be added later under the same extension point.
- **No plain-text caching on disk.** Values live in memory and in the vault.

## Removal condition

Fold this document into the seam package's own contract when upstream ships a pluggable vault extension point with per-backend capability declarations.
