# Credentials: two domains over one vault seam

English | [中文](credentials.zh.md)

Status: draft

## Scope

This document fixes **which domain holds which secret**, what a vault backend
must implement, and what happens when a backend cannot deliver. It also records
why the split exists, because upstream's single service name is what it departs
from.

## The split: who reads the secret

One rule decides every placement: **who reads the value**.

| reader | domain | service | holds |
|:--|:--|:--|:--|
| the harness itself, on its own behalf | `@astra-lab-group/astra-dsh-keyring` | `ctx.keyring` (also answers `ctx.credentials`) | an OAuth grant, a browser-session signing secret, a provider API key, a backend's master password |
| an agent, on behalf of a model | `@astra-lab-group/astra-dsh-credentials` | `ctx.agentCredentials` | the credentials a model asks for by name through the `credential` tool |

No component running on behalf of a model reads the keyring, and no harness
subsystem reads the agent domain. A model that could read a harness grant could
use it as its own, which is the whole reason the split exists.

The keyring answers two names on purpose. Upstream ships one service,
`credentials`, and every consumer of it is a harness subsystem, so those
consumers inject `credentials`. The keyring is provided under that name as
well as `keyring` — the same instance, so an upstream consumer reaches the
harness domain with no fork of its own. The agent domain therefore cannot claim
`credentials`; it mounts as `agentCredentials`, a name no upstream row uses.

## What upstream provides, and what it does not

Upstream ships one service, `dsh-credentials`, declaring two key spaces:
`CredentialRef` ("what is behind this environment-variable name") and
`CredentialKey` ("what credential does this plugin hold for this id"). Its
shipped provider `dsh-credentials-local` implements both over four ambient
layers.

Both spaces describe **the harness's own** secrets, because upstream has one
service and every consumer of it is a harness subsystem. This distribution
splits them: the reference space stays in the agent domain, and the record
space belongs to the keyring.

The seam's semantics — per-operation resolution, "an empty stored value is
absent everywhere", `CredentialInfo` being safe for configuration surfaces —
are upstream's and are not restated here.

## The two domains

| package | role |
|:--|:--|
| `@astra-lab-group/astra-dsh-vault` | the seam both domains sit on: the `VaultBackend` contract, the `VaultHub` registry, and the `local` backend |
| `@astra-lab-group/astra-dsh-keyring` | the harness domain: entries and records, addressed so neither can read the other's payload |
| `@astra-lab-group/astra-dsh-credentials` | the agent domain: references only, plus the `credential` tool |

Both domains name a backend on the hub. A deployment may point them at the same
medium — a backend is a medium, and one store holding both is the ordinary case
— and each domain's namespace prefix is what keeps them apart there:

| domain | entry namespace | record namespace |
|:--|:--|:--|
| keyring | `harness:<name>` | `record:<scope>/<id>` |
| credentials | `agent:<ref>` | — (no record space) |

The agent domain has no record space on purpose. A record is a structured value
an owning plugin writes and reads back (an OAuth grant, a token refresh), and
every such owner in this harness is a subsystem of the harness. An agent asks
for a value by name and receives it; it does not hold a structured grant.

## The extension point

```ts
import type { ResolvedSecret, VaultCapabilities, VaultOptions } from '@astra-lab-group/astra-dsh-vault'

interface VaultBackend {
  /** Stable id used in composition, e.g. `local`, `keepassxc`. */
  readonly id: string
  /** Declared matrix; the seam validates requests against it at load. */
  readonly capabilities: VaultCapabilities
  /** Unlock and warm up. Failure resolves to "unconfigured", never a crash. */
  init(options: VaultOptions): Promise<void>
  /** Resolve one name. Per call; staleness is the backend's concern. */
  resolve(name: string): Promise<ResolvedSecret | undefined>
  /** Describe without exposing values — configured state and source only. */
  describe(name: string): Promise<VaultDescription>
  /** Store one value, when the backend declares `write`. */
  set?(name: string, value: string): Promise<void>
  /** Remove one name, when the backend declares `write`. */
  unset?(name: string): Promise<void>
  /** Every name the backend holds, when it declares `list`. */
  list?(): Promise<readonly string[]>
  /** Release locks, sessions and temp files. */
  close(): Promise<void>
}
```

The backend receives the **namespaced** name (`agent:GITHUB_PAT`,
`record:llm-pi-ai/anthropic`, `harness:model.api-key`) and does not interpret
it: the namespace is the domain's, and a backend that learned the prefixes
would be a backend that knew which domain was asking.

## Field kinds and value shapes

The seam passes a generic vocabulary; the backend maps it to its own tool:

| kind | meaning | value shape |
|:--|:--|:--|
| `attribute` | a named custom field (the house convention's main channel) | string |
| `login` | the entry's username or password | string |
| `attachment` | a named binary attachment | **path** of an exported temp file (0600) |
| `totp` | a one-time password computed at resolve time | string |

A capability the backend lacks is `false` in its matrix; a composition that
requests it fails at load. Backends declare, the seam never assumes.

## Who owns what

| concern | owner |
|:--|:--|
| the `VaultBackend` contract, the hub, and the built-in `local` backend | `@astra-lab-group/astra-dsh-vault` |
| which namespace a value lives under, and the split itself | each domain |
| unlock strategy, seed attribute names, session lifetime, staleness | the backend |
| hot-update intent ("a change reaches the next operation") | the backend, stated in its contract |

The hot-update rule is restated per backend rather than enforced globally: a
KeePass backend may stat the database file and re-read on change, another may
refetch per call — both satisfy the intent, and each contract says which it
does.

## Failure semantics

| situation | result |
|:--|:--|
| unlock fails or the vault is absent | the backend reports unconfigured; startup proceeds |
| requested field kind unsupported | load fails, naming the kind |
| backend resolve throws | the domain treats it as unconfigured and logs |
| read-only backend asked to `set`/`unset` | the backend throws; `describe` reports `writable=false` |

A failed unlock never blocks startup and never surfaces a value.

## Non-goals

- **No record space in the agent domain.** Records belong to the harness
  keyring; see the split above.
- **No passkey support.** Every CLI surveyed can store but not read passkeys.
- **No plain-text caching on disk.** Values live in memory and in the vault.

## Removal condition

Fold this document into `@astra-lab-group/astra-dsh-vault`'s own contract when
the vault seam has a stable published shape and the split is recorded in the
domains' own READMEs.
