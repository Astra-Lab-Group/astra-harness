# Distribution model

English | [中文](distribution.zh.md)

Status: first version

Scope: the layers, ownership, sync flow, and bundle set of this derivation. Behaviour below plugin-class level is out of scope.

## Layers

| Layer | Content | Owner | Rule |
|:--|:--|:--|:--|
| INFRA | build, packaging, deployment, CI | us | free to change; stays in the trust domain |
| ADAPT | branding, paths, release notes | us | judged item by item; public-safe |
| PATCH | substantive changes to upstream code | us | needs a record; a plugin is preferred |
| BASE | upstream snapshot | upstream | read-only |

1. New behaviour ships as a plugin first, configuration second, a patch last.
2. A patch names why it cannot be a plugin and what removes it.
3. A patch must be removable on its own; neighbouring work must not depend on it.

## Plugin classes

| Class | Examples | Compatibility requirement |
|:--|:--|:--|
| host service | agent loop, sessions, tool registry | service name and shape unchanged |
| protocol | ACP, A2A | wire protocol and Remote API unchanged |
| UI target | Web client, desktop shell | slot ids and semantics unchanged |
| tool | MCP server, built-in tool | tool name and schema unchanged |
| policy | sandbox, approval, permissions | decision points and events unchanged |

## Performance boundary

| Path | Use |
|:--|:--|
| in-process TypeScript | orchestration, protocol translation, UI glue |
| sidecar binary (Rust, C, C++) | CPU-bound work: parsing, indexing, embeddings, media, compression |
| WebAssembly module | sandboxed, portable compute behind a typed contract |

1. A plugin whose time is dominated by CPU work ships that work as a sidecar or a WASM module; the TypeScript half only marshals inputs and outputs.
2. The sidecar exposes a versioned interface (length-prefixed messages or JSON-RPC over stdio), and the plugin declares the version it speaks.
3. CPU-heavy loops never run on the JavaScript event loop: they block streaming, tool dispatch, and approvals.
4. Rust is the default for new compute components; C or C++ only when an existing library forces it; assembly only for an isolated hot spot.
5. The compute artefact ships with its bundle, and its ABI is pinned by the package version.
6. **Porting rule**: when the distribution needs a capability upstream added after the anchor tag, port or re-implement it locally with its **external interface shaped to match what upstream will ship**; if the interfaces agree at the next sync, switch back to upstream code. Confirm first whether the anchored tag already has the capability.

## Ownership

| Part | Owner | Rule |
|:--|:--|:--|
| Cordis core | upstream | never patch |
| `packages/**` | upstream | recorded patches only |
| client UI plugins | us | patch; slot ids are additive |
| protocol plugins | us | replace with the wire contract kept |
| desktop shell | us | fork with a minimal patch set |
| new plugins | us | additive bundles |
| build and deployment | us | Guix manifests |

## Upstream sync

1. Fetch the upstream tag; update the `upstream/master` mirror and the anchor tag.
2. Branch `sync/upstream-<tag>` from `development`.
3. Merge the tag on that branch and resolve conflicts.
4. Run the contract inventory and the compatibility suite.
5. Merge back into `development`, then open the `development → main` pull request.

Merge, not rebase: `main` is published and build machines follow it, so rewriting history invalidates copies, signatures, and the tag trail.

## Extension priority

1. Existing plugin rows: configuration, bundle, profile.
2. Existing slots and services: another seat, an existing event.
3. A new plugin of ours.
4. A patch or an upstream change.

A missing seat is recorded in `critique.md`; a plugin must not probe the DOM instead.

## Bundles

A bundle is composition, not code: a package whose `cordis.patch.yml` inserts plugin rows into a profile, and whose manifest depends on the plugins it mounts. The distribution ships one.

| Bundle | Rows | Note |
|:--|:--|:--|
| `astra-harness` | protocol host, approval, sandbox, compaction, memory, constellation, session tools, a2a, acp | our rows, mounted over the upstream bundles a profile selects |

A profile names it after the upstream bundles:

```yaml
dsh:
  profile:
    bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-headless', 'astra-harness']
```

`astra-dsh-a2a` and `astra-dsh-acp` ship `disabled: true`. A distribution should not open listening sockets until someone configures them; a profile enables one by restating the row with `disabled: false` and its configuration.

The `tool-session-query` and `tool-session-rewind` rows mount the model-facing session tools — the five reads and the fork. Neither opens a socket, so both ship enabled; a profile disables either by restating its row.

Optional plugins — compaction backends, messaging adapters, the KeePass vault — are not in the bundle: a profile installs and enables them when it wants them.

**Naming.** `astra-` marks what we provide, `dsh` marks the platform it extends, so `astra-dsh-*` reads "ours, for DSH". The product is Astra Harness; upstream's name appears only in attribution.

## Compaction

The upstream seam (`ctx.compaction`, one implementation per context) and its `compaction/*` events stay unchanged. The distribution provides the seam through `@astra-lab-group/astra-dsh-compaction` (composition-level replacement, the ACP pattern): the trigger policies, a closeable lossy default, a retrieval tool over the host session query, and a backend contract. Backends replace the provider rather than stack: `astra-dsh-compaction-lcm` (deterministic structured digest; lossless, auditable, model-independent) and `astra-dsh-compaction-babeltele` (experimental dense encoding; lossy, non-auditable, model-dependent, never the default). Each package repository carries the full contract under `docs/design/`.

## Provided packages

The distribution ships packages the upstream does not, replaces some upstream packages outright, and forks three. Every one is listed here; its detailed contract lives in the package's own repository under `docs/design/`. This document is the registry — the same split DSH and Hermes use: a central document for plugin authors, each package repository for the implementation detail.

| Package | Kind | Upstream | Contract | Status |
|:--|:--|:--|:--|:--|
| `@astra-lab-group/astra-dsh-protocol-host` | new (host service) | — | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-util-sexp` | new (shared reader) | — | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-a2a` | new (protocol adapter) | — | repo `docs/design/main.md` | `0.1.0-alpha.3` staged; plugin renamed `astra-dsh-a2a` |
| `@astra-lab-group/astra-dsh-acp` | **replacement** (protocol adapter) | — | repo `docs/design/main.md` | published `0.1.0-alpha.3` |
| `@astra-lab-group/astra-dsh-access` | **replacement** (access) | `@deepseek-ai/dsh-client-connection` | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-constellation` | new (host service) | — | repo `docs/design/main.md` | published `0.1.0-alpha.3` |
| `@astra-lab-group/astra-dsh-compaction` | **replacement** (compaction provider) | — | repo `docs/design/main.md` | published `0.1.0-alpha.3` |
| `astra-dsh-compaction-lcm` | new (compaction backend) | — | repo `docs/design/main.md` | implemented |
| `astra-dsh-compaction-babeltele` | new (experimental backend) | — | repo `docs/design/main.md` | implemented |
| `astra-dsh-messaging-core` | new (shared messaging behaviour) | — | repo `docs/design/main.md` | implemented |
| `astra-dsh-messaging-telegram` | new (chat adapter) | — | repo `docs/design/main.md` | implemented, mock-verified |
| `astra-dsh-messaging-matrix` | new (chat adapter) | — | repo `docs/design/main.md` | implemented, mock-verified |
| `astra-dsh-messaging-discord` | new (chat adapter) | — | repo `docs/design/main.md` | implemented, mock-verified |
| `astra-dsh-messaging-qq` | new (chat adapter) | — | repo `docs/design/main.md` | implemented, mock-verified |
| `astra-dsh-messaging-wecom` | new (chat adapter) | — | repo `docs/design/main.md` | implemented, mock-verified |
| `@astra-lab-group/astra-dsh-memory` | new (prompt section + tool) | — | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-approval` | new (approval decision chain) | — | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-sandbox` | new (OS sandbox backend) | — | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-ui-theme` | internal (desktop theme) | — | `packages/astra/ui-theme` | in-tree by design |
| `astra-dsh-credentials-keepassxc` | new (vault backend) | — | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-session` | **fork** (core session) | `@deepseek-ai/dsh-session` | repo `docs/design/main.md` | published `0.1.0-alpha.5` |
| `astra-dsh-keyring` | new (harness credential domain) | — | pending | planned, 0.1.0 |
| `@astra-lab-group/astra-dsh-session-query` | **fork** (query service) | `@deepseek-ai/dsh-session-query` | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `@astra-lab-group/astra-dsh-credentials` | **fork** (credential seam + local layers) | `@deepseek-ai/dsh-credentials` | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `astra-dsh-credentials-local` | **fork** (local credential store) | `@deepseek-ai/dsh-credentials-local` | repo `docs/design/main.md` | published `0.1.0-alpha.2` |
| `astra-dsh-credentials-vault-entry` | new (credentials composition entry) | — | repo `docs/design/main.md` | published `0.1.0-alpha.2` |

A replacement is not mounted alongside its upstream counterpart: the profile declares the replacement and drops the upstream package. A fork is defined in "Forked packages" above.

## Capability repositories

Every package this distribution provides is written in its own repository. This tree is the distribution: the documents, the composition - bundles, apps, scripts - and the packages it takes from upstream. What we write is versioned outside it.

Two of them hold a capability that serves more than one host, and for those the repository also carries the specification and one adapter per host: `astra-norma` and `astra-harness-rsi`. The rest serve this distribution alone, and they leave for a different reason - a component with its own repository has its own version line, so its contract can move without moving the distribution's, and the composition already expresses the dependency: the bundle names a version, a profile may override it.

They are distributed, not vendored. The distinction is what the rest of this section rests on: a vendored copy is ours to patch and ours to keep in step by hand, while a dependency is theirs to version and ours to pin. These are dependencies.

### What each repository ships

A capability repository ships its specification, its core, and one adapter per host. The specification and the core are shared; only the adapter differs, and the adapter's form is the form its host installs without extra steps.

Python hosts take the core and the adapter in one distribution, selected by an extra:

```sh
pip install astra-norma              # core
pip install "astra-norma[hermes]"    # core plus the Hermes adapter
```

The extra is what makes this one distribution rather than two: the adapter is an optional feature of the same package, and a Python host asks for it the way Python asks for any optional feature.

JavaScript hosts take the core and the adapter as separate packages. npm has no extras - the mechanism is an open RFC rather than a shipped feature - so the choice has to be made by which packages a profile lists, which is the only place a DSH profile can express it anyway:

```sh
dsh plugin add astra-norma-dsh        # the DSH adapter, and the core it needs
```

A single package with subpath exports would install every adapter at once, and a profile has no way to say it wants only one. Separate packages keep the profile's dependency list the statement of what is installed.

A tarball is a build output, so it is published on the repository's releases rather than in a package registry. It is unpacked where the host expects it and works from there; whether the host resolves the rest of what it needs is the host's own matter and is documented by the host, not here.

| Repository | Host | Package | Tarball |
|:--|:--|:--|:--|
| `astra-norma` | Python host | one distribution, adapter as an extra | `astra-norma-<version>.tar.gz` |
| `astra-norma` | DSH | core plus adapter, separate packages | `astra-norma-dsh-<version>.tgz` |
| `astra-harness-rsi` | Python host | one distribution, adapter as an extra | `astra-harness-rsi-<version>.tar.gz` |
| `astra-harness-rsi` | DSH | core plus adapter, separate packages | `astra-harness-rsi-dsh-<version>.tgz` |

Each host gets both forms. The package is what a normal install uses; the tarball is what is unpacked in place. The two hosts differ in what happens next, and that difference is theirs to define: DSH passes the tarball to pnpm, which resolves dependencies when it can reach a registry, while Hermes unpacks into its plugin directory and resolves nothing - the plugin carries its own manifest, and its Python dependencies are the installer's to provide.

The form follows the host's ecosystem, not a preference for one mechanism. Where an ecosystem has a way to make an adapter optional within a single distribution, the adapter is one; where it does not, the adapter is a package.

### One version per repository

Both packages of a repository carry the same version. The adapter is part of the contract it implements: a DSH adapter at `0.2.0` and a Hermes adapter at `0.1.3` would imply two contract levels in one release, and a reader could not tell which one the specification describes.

The repository's version moves when its contract moves. Hosts pin it, and a pin is a statement about compatibility rather than about time.

That version is ours and is not the upstream release a package inherits from. A package that takes part of its code from upstream - `@astra-lab-group/astra-dsh-session`, `@astra-lab-group/astra-dsh-session-query`, `@astra-lab-group/astra-dsh-credentials`, the desktop shell - reports the version of its own contract and names the upstream release it was last taken from. Reporting the upstream version instead would claim an upstream contract the package no longer has in full, since our half of it is not upstream's.

### How this distribution depends on them

The core packages depend on capability repositories through their published packages, pinned to a version. A profile that wants a different version restates the dependency, which is the same mechanism the composition layers already use: the bundle names a version, a profile may override it, and neither is edited to accommodate the other.

A Python host declares the adapter it wants as an extra on the same requirement, so the pin covers core and adapter together:

```toml
dependencies = ["astra-norma[hermes]==0.1.0"]
```

A DSH profile lists the adapter package, which brings the core with it. The pin the bundle states applies to both, because they are released together.

Nothing in this tree copies capability source. When a capability needs a change, it lands in its own repository at its own version, and this distribution moves its pin.

### Publishing

Python distributions go to PyPI. JavaScript packages go to npmjs under the `@astra-lab-group` scope. A capability that serves more than one host publishes under its own name as well; `@astra-lab-group/astra-dsh-session` and `astra-norma` both do.

The index that makes a package discoverable in DSH's experimental discovery page is a JSON file plus icons, served from any static host. It is a separate artifact from the package and is updated when a version is published, not when the package is built.

## Compatibility declarations

A package that replaces or forks an upstream capability declares which one, and which upstream release it was last reconciled with:

```json
"upstream": {
  "package": "@deepseek-ai/dsh-session",
  "synced": "0.2.2-rc.5",
  "compat": ">=0.2.2-rc.3 <0.2.3"
}
```

`compat` states which upstream releases this package can stand in for. It moves when the fork is re-synced.

Three kinds carry no declaration. A package with no upstream counterpart has nothing to declare. A package written for this distribution alone — the desktop theme is one — is not a candidate for any other distribution. A capability that serves several hosts states its host requirements in its own repository, together with the implementations.

A component that installs on DSH carries `dsh` in its name — package name and plugin name alike — so its host is readable wherever it appears: `@astra-lab-group/astra-dsh-approval`, `astra-dsh-memory`, `@astra-lab-group/astra-dsh-session/rewind`. A capability that serves several hosts carries the host in its directory instead, and its plugin name names the capability alone.

## Composition requirements

The protocol host is a service. Installing a package that uses it does not start it: the service is provided by the composition, so the profile supplies the row that starts it. An adapter declares the package dependency, which makes the packages arrive together; it cannot start the service on its own.

| Capability | Packages | Services the composition starts |
|:--|:--|:--|
| Protocol host | `astra-dsh-protocol-host` | `protocolHost` |
| A2A | above + `astra-dsh-a2a` | `protocolHost`, `webServer` |
| ACP | above + `astra-dsh-acp` | `protocolHost`, `acpAppStartup`, `sessionPersistence` |
| A2A and ACP | above + both adapters | all of the above |

## Multi-host capabilities

A capability that runs on more than one host keeps one specification and one implementation directory per host, as siblings:

```
<repository>/
  spec/            the contract both implementations follow
  impl-dsh/        the Astra Harness implementation
  impl-hermes/     the Hermes implementation
```

Sibling directories, not branches: two long-lived implementations on separate branches drift apart, and reconciling them is the work the split was meant to avoid.

`astra-norma` and `astra-harness-rsi` both hold a multi-host capability. Norma carries a shared core with an adapter per host; RSI carries a specification with an implementation per host.

## Splitting a package out

A package leaves this tree when it has its own contract, its own consumers, and a version line that moves independently of the distribution's. Four conditions hold before it can leave:

1. **The tree stops referencing it.** Remove the workspace entry, every `package.json` that named it, and every `tsconfig` project reference, including relative forms such as `../session`.
2. **Typert registers it.** The generator registers packages through the aggregate `tsconfig` project references under `packages/`, and through the published manifest of a package installed from the registry. A package that is neither fails every cross-package reference with TS2651.
3. **Consumers declare what they import.** An import that resolved through `tsconfig.base.json` paths was never a dependency entry; it becomes one.
4. **The registry accepts it at once.** The release-age policy holds back packages published minutes earlier. A package this distribution publishes belongs in its own exclusion set, or the first consumer install fails.

## Forked packages

A fork is the last resort, taken only when a plugin cannot reach the contract we need. Each fork is listed here with its upstream base, its diff, why a plugin cannot do it, and what removes it.

| Package | Upstream base | What we change | Why a plugin cannot | Removal condition |
|:--|:--|:--|:--|:--|
| `@astra-lab-group/astra-dsh-session` | `@deepseek-ai/dsh-session` @ `upstream_base_tag` | exposes `rewind(sessionId, fromSeq)` on the session service; `forkSession` stays module-private | rewind is a session-service operation consumed by both the protocol host and the UI; implementing it per consumer duplicates the fork logic and lets the copies drift | upstream ships a rewind operation on the session service |
| `@astra-lab-group/astra-dsh-session-query` | `@deepseek-ai/dsh-session-query` @ `upstream_base_tag` | registers two backends (fulltext, vector) and routes by a request `mode`; adds the response `resolved`/`preferred`/`scoreKind` contract | multiple backends and per-query strategy selection are service-level contracts; a wrapper around the single-backend service would re-implement the service | upstream supports multiple backends and per-query modes |

**Sync model.** A fork aligns to the upstream commit of the target release when we update — never to trunk in real time. A security fix (CVE class) landing upstream gets a patch release of ours without waiting for the next sync. Each fork records its `upstream_base_tag`; CI warns when files of that same upstream tag change, so silent drift is visible.

**Identity.** A fork is renamed (`astra-dsh-*`), keeps AGPL-3.0-or-later, and its NOTICE names the upstream package and base version. We own the diff; the rest is upstream code under upstream terms.

### `rewind` contract

- `rewind(sessionId, fromSeq) → newSessionId`: the new session is a copy of the source event prefix `[0, fromSeq]`; the source session is never modified.
- Validation is the fork primitive's own (replay-valid prefix, closed turns); an invalid `fromSeq` fails the call, it does not silently truncate.
- `forkSession` exists only inside the implementation: consumers see `rewind` and nothing else.

### Session-query contract

```jsonc
// request
{ "query": "...", "mode": "fulltext" | "vector" | "auto" }   // omitted = fulltext

// response
{ "mode": "auto", "resolved": "fulltext", "preferred": "vector",
  "hits": [{ "score": 0.87, "scoreKind": "bm25" }] }
```

- `mode` and `resolved` share one vocabulary; `resolved` is never `auto`.
- The fallback chain is ordered configuration; `preferred` is its first entry. `auto` fell back exactly when `resolved !== preferred`. The detection is independent of how many methods exist.
- An explicit `mode` never falls back: if that method is unavailable the call fails, because the caller asked for it.
- `scoreKind` names the score's unit and is registered per method; scores of different kinds are not comparable.
- The response is rendered for the model only when `auto` fell back or a non-default method was explicitly requested; the default path stays silent.
- External customisation of the chain is out of scope for now; it is internal configuration.

## Related documents

| Document | Content |
|:--|:--|
| `contracts.md` | contract classes and rules |
| `critique.md` | one verdict per subsystem |
| `protocol-host.md` | protocol layer operations and adapter contract |
| `naming.md` | product name, abbreviation, alias |
| `../../snapshots/design/contracts.md` | generated slot, service, and event inventory |
| `../../snapshots/design/plugin-inventory.md` | generated package inventory |