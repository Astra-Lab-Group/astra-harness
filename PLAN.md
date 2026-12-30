# Plan

Status: draft
Scope: implementation order and open work for Astra Harness. Design rules live in `docs/design/`.

## Milestones

0. Environment and CI (done): the pinned Guix toolchain lives in `.guix/`, and the documentation and unit gates run on the Forgejo `reproducible-guixsd` executor and, for the GitHub mirror, on ubuntu inside the same executor container.
1. Upstream pin and sync (done): choose the upstream tag the first release tracks, run the sync flow from `distribution.md` (`sync/upstream-<tag>` merge, contract inventory refresh, compatibility suite), and land the updated `development`.
2. Plugin rework (mostly done — the remaining items are listed below), one subsystem verdict at a time, each against the pinned version: Protocol Host with the ACP and A2A adapters (ANP inside A2A); the session forks (`@astra-lab-group/astra-dsh-session` rewind, `@astra-lab-group/astra-dsh-session-query` multi-backend search); memory (MEMORY and USER layers with switches, one external provider); smart approval (v1 derived from the experimental Auto review); sandbox backend with the capability matrix; secrets and telemetry; the WebUI and desktop patches (hero and project-menu seats); messaging adapters last.
3. Compatibility baseline (done — the verify profile mounts the official set and every rewritten plugin; `baseline/` records the composition): a test profile mounts the official plugin set and every rewritten plugin together on the pinned version; a missing slot or service fails the run, and the mount inventory is regenerated and diffed.
4. First release (in progress): assemble the bundle set, tag on `main`, publish.

## Rules

1. Each milestone lands as one feature branch merged into `development`; `main` receives a pull request.
2. A replacement passes the compatibility baseline before it merges.
3. A patch records its removal condition in the same change.

## CI executor debts (recorded 2026-11-14, first green run 1087)

- The `executor-guixsd:latest` images on build-host and dev-node carry local patch layers (git symlinks into the Guix profile, `/etc/guix/acl` seeds). Fold both into the image build so the patches survive a rebuild.
- build-host job containers run without a cpu cap: the user slice delegates only `pids`. Enable `cpu,memory` cgroup delegation for `user@1000.service` (root), then restore `--cpus=2 --memory` in the runner options.
- The Forgejo workflow replaces `actions/checkout` with a built-in clone and verifies the guix pin against `channels.scm`; keep that pattern until the executor image ships a mirror-independent checkout.
- GitHub CI (`.github/workflows/docs-gates.yml`) is written but inert until the executor image is published to a registry GitHub can pull.
- NAS runner registration was deleted (unpatched image, wrong priority); re-register with fetch 300s after the image is patched.

## Short-term residues (2026-11-18 — close or fold into the design docs when done)

### Milestone 2 remaining, consolidated (2026-11-22)

- Messaging adapters: **done** — the core plus six adapters (telegram, matrix,
  discord, qq, wecom) landed as independent repositories with mock-verified protocol layers;
  real connections await platform credentials (`docs/design/messaging.md`).
- Model-facing session tools: **done** — the upstream `tool-session-query` plugin (five workspace-scoped
  read tools, shadowed ranges included) ships enabled in the bundle, and `session_rewind` ships as the
  sibling plugin `astra-dsh-session-rewind`, which forks an authorized session back to an inclusive seq
  through the session service (`docs/design/session-tools.md`).
- Desktop multi-backend support: the desktop app attaches to one backend today; connecting to and
  switching between several orchestrators (per-host credentials, grouped session lists) is a new
  feature that needs its own design pass before implementation.
- Desktop standalone deployment: the tar.gz artifact and the documented install steps are done; the
  production `.env.linux` values (update origin and release identity) are filled at first release.

### Branding (executed 2026-11-28; plan confirmed 2026-11-22)

- Web UI logos and titles: swapped. The PNG icon set regenerates from the star favicon
  (maskable and apple-touch full-bleed), FishLogo and BrandWordmark draw the four-pointed star
  and the product name, and the browser title plus the sidebar label announce
  `Astra Harness Local Build` only for an unofficial profile or an untagged commit.
- Desktop icon and launcher branding: the resources set was already Astra; the product-name
  fields, packaging bundle names, protocol registration, microphone copy and the menu fixtures
  now say Astra Harness.
- The residual audit ran inside the swap: 429 files and 1011 strings moved to the product name
  while 81 attribution, history and provider files kept the upstream reference. The
  official-community QR block and the upstream Discord invite are gone. Gates: tsc clean,
  3255 unit tests green, full build 10/10, built-boot e2e 2/2.
- Still open before the first release: recapture the 11 docs screenshots from a live build
  (they show the old UI), and re-record the 54 live snapshot scenarios once DEEPSEEK_API_KEY
  is available to the snapshot harness (expectations are string-synced in the meantime).

- **Job-time substitution does not kick in.** The fleet cache serves the pnpm-11/12 items for BOTH guix worlds (8 narinfos verified 200 on 2026-11-18; bake script `~/pnpm-cache-flow2.sh` on build-host, staged from the session scratch), and the workflows now take substitutes from the runner env (`SUBS="${SUBSTITUTE_URLS:-...}"`), yet jobs still build pnpm-11 locally (~1 min, zero network). Suspected: the job-side drv differs from the baked paths by a subtle input mismatch. Not blocking (CI green); debug in the toolchain session alongside the image bake.
- **ACP ws composition: designed and implemented (2026-11-30); live ws gated on the profile cutover.** `serveWs()` lives beside `serve()` in `astra-dsh-acp` (one app per connection, message-level frames per the SDK's ws convention), the bundle ships an `acp-ws` row disabled by default, and `probes/live-smoke.mjs` drives both transports. The stdio leg passes a real turn through the production executor; the ws leg composes correctly (verified with `--dump-config`) but cannot import until the acp profile links the new package name — the same cutover the release checklist already gates.
- **Full-suite status on the build host (2026-11-30 evening): 4 failures in 3 files, all triaged to pre-existing or environmental.** The suite runs 56638 tests; 56383 pass, 4 fail. `welcome-startup` (2) also read the machine's fleet `connections.yml` and attached to a live host instead of spawning the welcome flow; the spec is now hermetic (XDG_CONFIG_HOME and userData both pinned to a temp dir, no EACCES on `/desktop-user-data`), which moved the failure past the attach branch into the remaining fake-timer/`waitFor` sequence — the last open item in that file. `tools-catalog` (1) is a modeling inconsistency: `ToolDefinition` reaches the runtime service model but has never been listed in the generated TYPE_API catalog; regenerating changes nothing, and the presentation contract predates this work. `ptc-runtime` (1) passes 28/29 solo and only fails under full-suite load, where a busy-loop child races the `entered-loop` marker — the same load signature the earlier fixture class had. Everything this session introduced is fixed and verified: the earlier 371-failure set fell to 4 through hermetic test isolation, generated-artifact regeneration, decision/spec realignment, and two real bugs found on the way (a packaged pnpm binary spawned as a script, and calendar-dated fixtures that expired). The remaining three are recorded as their own follow-up rather than release blockers.
- **a2a UI bundle is a dsh-checkout build by design.** `docs/architecture.md` documents that the harness client bundler requires membership in a dsh checkout; the standalone repo only typechecks (`tsdown` + published type sources declared in `ui/package.json`). When the AH v1 packaging lands, fold the ui bundle into it.
- **pnpm-11 SEA must not be patched.** patchelf SIGSEGVs the 11.28.5 binary (raw answers 11.28.5, patched dies with 139); the astra-guix recipe ships it unmodified with the FHS interpreter. If a future image bake re-patches, it will break again.

## Development-phase policy (2026-11-19)

- The rewritten plugins (Protocol Host, A2A, ACP, constellation, memory) are
  **under development only**. The current orchestrator/executor DSH stays in
  production unchanged until AH v1 is complete; no plugin or deployment-level
  replacement happens before then.
- E2E instances are isolated homes (`~/.dsh-dev-a2a`, `~/.dsh-mem-e2e`) and are
  throwaway fixtures, not deployments. They may be deleted at any time.
- The memory design contract stays `draft` during development; it freezes when
  the plugin set is final.

## Short-term residues (2026-11-19 — close or fold into the design docs when done)

- **Approval model tier is not bound in any composition.** The plugin implements
  the tier (injected `ask(prompt, signal)`, defensive parsing, abort race) and
  unit-tests it, but no composition supplies the adapter that calls the harness
  LLM. Until one does, `model.enabled` must stay false — enabling it without
  `ask` throws by design. Completing it means a ~30-line adapter over
  `ctx.llm.stream` (provider/model from the agent, `purpose: 'approval'`) plus one
  live round.
- **Approval e2e fixtures are throwaway.** `~/.dsh-appr-e2e` (profile
  `appr-e2e`, presets `smart`/`strict`, probe rules) is a test home, not a
  deployment. Verified behaviour: rules deny and allow are recorded as
  `approval/decision` events and reach the model as tool errors (deny) or run
  (allow).

## Short-term residues (2026-12-03 — close or fold into the design docs when done)

- **`astra-norma` is handed over, and its DSH adapter already exists.** Scope-aware
  delivery of engineering principles: each rule is its own Markdown fragment
  (`PRINCIPLES.md`) whose frontmatter declares the scopes it applies to, the scope
  vocabulary is a strict tree (`SCOPES.scm`), and callers report which scopes are active so
  matching is deterministic rather than trigger-based.

  The problem it solves is the axis this repository's skill/memory split does not cover. A
  skill loads for a kind of work; a memory entry holds a fact; neither says "this rule holds
  when writing Rust and not otherwise". Keeping every rule resident dilutes them, and relying
  on skill triggers makes delivery probabilistic with no signal on a miss.

  What exists at handover: `adapters/dsh` is **already a Cordis plugin** (commit `570d95f6`),
  with contract tests and a second adapter proving they agree; `docs/{SPEC,FORMAT,INTEGRATION,
  BOUNDARIES}.md` plus Chinese counterparts; core in Guile 3 and Python; `make check` gates
  pairing and Scheme syntax.

  What integration still needs: read `docs/INTEGRATION.md` for the adapter contract, then
  decide whether the injection point is the bundle or the identity patch - the adapter exists,
  but nothing in this repository calls it. The intended shape is part of the core bundle the
  way the RSI packages are, not a plugin a profile opts into.

## Sandbox follow-ups (2026-11-19)

- **macOS backend ships experimental.** The SBPL profile generator (file policy,
  network deny, socket-path deny) is a pure function and is unit-tested; the
  enforcement path (`sandbox-exec`, `setrlimit`) cannot be verified without macOS
  hardware, so the backend is opt-in (`experimental.macos: true`) and warns at
  load. Standing up macOS in QEMU is not worth the cost: there is no KVM
  acceleration for it and Apple's licence restricts virtualisation to Apple
  hardware.
- **Windows validation is planned but not started.** Route: QEMU/KVM on build-host with
  a Windows evaluation ISO. Windows virtualises normally under KVM; containers
  need a Windows host; Wine is unsuitable because its Job Object and token
  emulation is not authoritative. Verification there counts as virtualised-only.
- **Windows tech stack per current Microsoft docs.** Resource limits stay on Job
  Objects (`SetInformationJobObject`; no newer replacement). Network isolation
  should not be hand-rolled with WFP: Win32 app isolation, built on AppContainer,
  is documented as the default isolation standard on Windows clients and already
  provides network isolation. Socket masking remains impossible (named pipes are
  not path-addressable), so the capability matrix reports it as absent.

## Sandbox capability boundary (2026-11-19)

Recorded so later work does not rediscover it. `astra-dsh-sandbox` enforces:

| control | mechanism | precondition | verified |
|:--|:--|:--|:--|
| file effects | bwrap ro-bind / binds | none | yes (build-host) |
| network none | bwrap `--unshare-net` | none | yes (build-host) |
| socket mask | tmpfs over the directory | the directory exists on the host | yes (build-host) |
| memory, tree | cgroup `MemoryMax` | the slice delegates `memory` | no host here delegates it |
| memory, per process | `RLIMIT_AS`, opt-in `memoryScope: 'process'` | none; a fork-heavy load can exceed the total | yes (build-host) |
| process count | cgroup `TasksMax` | the slice delegates `pids` (it does on all three dev hosts) | yes (build-host) |
| macOS | SBPL text generator | experimental; no resource limits; no hardware to verify | generator unit-tested |
| Windows | none — upstream ACL-token backend | Job Objects need native code; a VM on build-host is the planned route | not started |

`RLIMIT_NPROC` is not an option anywhere: it counts the underlying user id
globally, so even `--unshare-user` with a low limit fails at the first fork.

## Credentials module (next session, contracts landed)

- Contracts are in place: `docs/design/credentials.md` (distribution layer) and
  `astra-dsh-credentials-keepass` `docs/design/main.md` (the first backend).
- The fork is **in-tree** (session-fork pattern): rename
  `packages/credentials/credentials` to `@astra-lab-group/astra-dsh-credentials` and
  `packages/credentials/credentials-local` to `astra-dsh-credentials-local`.
  Blast radius measured: **98 files** reference `dsh-credentials` — mechanical
  (sed) plus lockfile regen plus gates.
- Then add, additively: `VaultBackend` interface + capability validation +
  the `vault -> local` chain (see the distribution contract for the shape).
- Then implement `astra-dsh-credentials-keepass` (repo exists, contract
  committed, 34706ee): spawn-per-resolve over keepassxc-cli, field-kind mapping,
  unit tests against a throwaway database built with `db-create` + `add`.
- Telemetry decision (already agreed): remove `desktop-product-telemetry` from
  the web-app bundle default, keep otel + session-telemetry; one doc sentence.

## Desktop/UI patches (researched + records recovered 2026-11-21)

- v1 stays on the official `apps/desktop` (Electron shell bundling the dsh
  runtime; the renderer is the web client). No C# standalone app in v1.
- The seat mechanism is `packages/client/ui-slots` (typed slot registry,
  single/list/keyed/chain/hoc). Plugins occupy parent-declared slots via
  `ctx.slots.inject('<slot.name>', ...)`.
- **A minimal shell patch IS needed** (the distribution table's "fork with a
  minimal patch set" is right). Recovered from the critique records
  (`critique.md`, `docs/upstream-hero-slot.md`):
  - the hero row only has `workspace` / `agentPreset` as **single** slots — no
    additive list seat, so third-party plugins (DSH-MultiFolder's
    `conversation.hero.workspaceExtras`, spec already written) cannot add
    anything;
  - the shell patch adds the additive seats: `conversation.hero.workspaceExtras`
    plus menu contribution points `sidebar.*.menu.item`,
    `conversation.header.menu.item`, `settings.nav.item`, with order/group;
  - principle: superset, never remove or alter existing slots.
- Our client plugins then occupy the new seats (hero + project menu).
- **Linux packaging polish** (from the fork stage): the fork added Linux
  packaging (official ships Windows/macOS only), but the menu bar / title bar
  handling and the app icon vs `.desktop` shortcut are inconsistent — fix in
  the same shell-patch pass.
### Linux packaging scope (verified in tree 2026-11-21)

- `apps/desktop/scripts/electron-builder-config.mjs` already has a `linux`
  section (from the fork stage): `category: Development`,
  `executableName: deepseek-harness`, `target: ['tar.gz']` — and nothing else.
  No icon, no `.desktop`: electron-builder only generates desktop integration
  for AppImage/deb targets, so a tar.gz ships without launcher integration.
- `apps/desktop/src/main.ts` handles `titleBarStyle` for Windows (`hidden` +
  overlay) and macOS (`hiddenInset`) but has **no Linux branch**, and the
  custom application menu shows as a menu bar on Linux.
- Fix scope: (1) add AppImage (and/or deb) to the linux targets so
  electron-builder generates the `.desktop` and icon integration, plus
  `icon` in the linux section; (2) a Linux branch in main.ts — hide the menu
  bar (`Menu.setApplicationMenu(null)` or `autoHideMenuBar`) and decide the
  title bar (hidden + overlay needs testing on KDE/GNOME); (3) verify on a
  packaged build in the user's desktop session.
- Remaining smoke detail: `smoke-runtime.ts` asserts docx/xlsx/pptx conversion
  through LibreOfficeKit, whose native engine upstream never published for
  Linux (the registry has no `libreoffice-kit-linux-x64-glibc`). On Linux the
  office-conversion segment must be skipped with the limitation recorded
  (待上游: a Linux engine or a working WASM fallback). The runtime is otherwise
  packaged and verified: AppImage + tar.gz build, `.desktop`/icon integration
  via electron-builder, hidden menu/title bars, `ELECTRON_MIRROR` and
  `ELECTRON_BUILDER_BINARIES_MIRROR` in the Linux settings allowlist, the
  `astra-dsh-` prefix accepted by the release pipeline, and the
  libreoffice-kit probe patch re-pinned to 0.2.3.

- Non-goals carried from the critique: MultiFolder's real bottleneck is the
  workspace entity (project = one directory), which is upstream's to solve;
  WebUI replacement (104 slots, 42 single) is a long-term separate effort.
- Next: the patch contract (what our plugins render into the two seats), then
  two client plugin packages.

## Compaction module follow-ups (2026-11-22 — deferred until the harness is published)

Three repositories carry the module: `astra-dsh-compaction` (provider: lossy default,
triggers, retrieval tool, backend extension point, decision-record facts),
`astra-dsh-compaction-lcm` (lossless digest + `lcm_find`/`lcm_expand`),
`astra-dsh-compaction-babeltele` (experimental dense encoding, versioned prompt,
`pnpm eval`). All three build, typecheck and pass their unit suites; two things are
deliberately not done yet.

1. **CI gates are parked** (workflow dispatch only). The gates need the harness tree
   as a sibling because the tsconfig paths map the host packages to its sources, and a
   freshly checked-out job container cannot read another private repository:
   - the repository-scoped `GITHUB_TOKEN` returns 403 on `astra-harness`;
   - the runner-injected `FLEET_GIT_AUTH` did not reach the job container in the attempt
     we ran (empty header, git fell back to prompting).
   Restore the push/pull_request triggers once the harness is published (or once the
   token question is settled with a Forgejo secret). The sibling clone step and the
   pinned tag `ah/v0.1.0-dev.1` are already in the workflows.

2. **Integration tests need a cordis runtime.** The plugin repositories map
   `@deepseek-ai/cordis` to the harness vendor types only, so an engine cannot be
   instantiated in their test suite. Options: run the integration test inside the
   harness workspace, or depend on a published cordis runtime. Until then the suite
   covers the registry, the facts format and the tools with stubs.

Design facts worth keeping in mind when the module is revisited:

- one backend is active at a time; several may be loaded and named by config, and an
  unauditable backend can only be selected by naming it;
- every decision record carries the producer and its notation facts
  (`backend=… auditable=… lossless=… promptVersion=… promptDigest=…`), because a
  session may contain summaries written by more than one backend over its life;
- expansion is backend-agnostic: originals stay in the session log and open by
  sequence number, so history stays auditable after a backend is unmounted.

## Messaging module follow-ups (2026-11-22)

Six repositories carry the module: `astra-dsh-messaging-core` (shared behaviour) and one
adapter each for Telegram, Matrix, Discord, QQ and WeCom. All suites pass against local
mocks; three things are deliberately not done yet.

1. **No real platform connection has been verified.** Every adapter contract says so in its
   own words. The credentials that would allow a smoke test are not in the fleet: a Telegram
   bot token, a Discord bot token, a Matrix access token, an approved QQ bot application, and
   an enterprise WeCom app with its callback URL. Until one of those exists, the honest claim
   is "verified against the protocol", never "works with the service".

2. **Adapters have no cordis plugin entry yet.** Each adapter is a plain, testable class; a
   thin plugin wrapper is what mounts one in a profile and hands it the Protocol Host port.
   This is the same class of deferral as the compaction integration tests: it needs the cordis
   runtime, which arrives with the published harness.

3. **WeCom is a callback shape, not a polling shape.** It exposes `verifyUrl`, `receive` and
   `send`; mounting it requires a small shell that turns one HTTP callback into an
   `InboundMessage` and hands the reply back. That shell is not written.

Also worth keeping in mind: platform ids are not all numbers. The core now carries
`number | string` and compares numeric ids as big integers, which is what lets Discord
snowflakes survive without precision loss.

## Credentials vault entry — refactor plan (2026-11-22, next session)

The keepass backend (`astra-dsh-credentials-keepass`, external repo, tests green) implements
`VaultBackend`, but it cannot be mounted yet: `ChainedCredentialProvider` and
`LocalCredentialProvider` both extend `CredentialProvider`, whose constructor hardcodes the
service name `'credentials'` — cordis allows one service of that name per context, so the
chain cannot coexist with the local provider as two mounted rows.

Refactor (in-tree, our fork, no behaviour change):

1. `packages/credentials/credentials-local/src/source.ts` — new `LocalCredentialSource`, a
   plain class holding everything that is not cordis: the document cache, the operation
   queue, the watcher lifecycle (it already runs as a generator with a dispose yield), and
   the four layers. Constructor takes plain dependencies: `{ spec, launchEnvironment, logger }`
   — `launchEnvironmentOf(this.ctx)` and `this.ctx.logger` are the only `ctx` uses in the
   class body.
2. `LocalCredentialProvider` becomes a thin `Service`: builds the source, delegates every
   public method. Behaviour identical; the existing suite must pass unchanged.
3. New in-tree package `packages/credentials/credentials-vault-entry`: a cordis plugin that
   constructs `LocalCredentialSource` + a vault backend (loaded from config: the keepass
   package stays external) and provides `ctx.credentials` through
   `ChainedCredentialProvider(ctx, source, vault, onVaultError)`.
4. Wire into the ah-verify profile: disable the `credentials-local` row, mount the entry,
   config = `{ vaultModule: 'astra-dsh-credentials-keepass', vault: { dbPath, passwordEnv,
   map } }`.
5. Then the messaging adapters get their cordis entries the same way, and the baseline
   covers the full set.

Verification: the existing credentials suites (448+ tests) must stay green with zero edits
beyond the import surface; the vault.spec.ts cases then run against the real entry.

## Credentials: keepass moves in-tree (decision, 2026-11-22)

The split landed: `LocalCredentialSource` is a plain class, `LocalCredentialProvider` is a
thin Service over it, and `ChainedCredentialProvider` now accepts a plain delegate
(`CredentialProvider | CredentialDelegate`) plus public `notifyRef`/`notifyRecord`
passthroughs. Typecheck 5/5 and the credentials suite is 448/448 — behaviour unchanged.

The remaining question was how the vault entry loads a backend. Three options were
considered; the first is chosen:

**Chosen — move `astra-dsh-credentials-keepass` into the tree** as
`packages/credentials/credentials-keepass`. Reasons:
- the entry can statically import the backend, so the synchronous plugin contract is not
  bent to accommodate a dynamic import;
- runtime resolution stops depending on a published package or a sibling checkout, which is
  the same wall the compaction package hit;
- the distro ships this component anyway; the external repo was an experiment scaffold.

Rejected — a lazy vault proxy: the seam validates `capabilities` at load, and a proxy cannot
answer that synchronously.
Rejected — publishing the fork packages to a private npm registry first: correct for
third-party authors later, but it is release engineering, not a prerequisite for the baseline.

Follow-on work when the move happens:
1. `packages/credentials/credentials-keepass` — the backend (already written and tested in
   the external repo), imports `@astra-lab-group/astra-dsh-credentials/vault` from the tree.
2. `packages/credentials/credentials-vault-entry` — builds `LocalCredentialSource` + the
   keepass backend + `ChainedCredentialProvider`, registers `ctx.credentials`; config carries
   the store path and the password environment variable.
3. ah-verify: disable the `credentials` row (credentials-local), mount the entry, and confirm
   the baseline still answers READY with the vault configured to a scratch database.

## Release checklist: production cutover

- The production ACP profile still installs the pre-rename copy
  (`~/.dsh/profiles/acp/node_modules/dsh-astra-acp`, pinned in November), while the
  repository ships `astra-dsh-acp`. Cutover = point the profile dependency at the new
  name, reinstall, restart the executor, and drive one real ACP turn. This waits for
  the v1 release; production stays on the pre-AH snapshot until then.
- The baseline composition lives in `baseline/` (`MANIFEST.yaml` plus the composed
  trees). Re-capture with `DSH_HOME=<home> baseline/capture.sh` and review the diff: a
  new row, a disabled row or a version bump is a deliberate change to what a release
  ships.

## Distro versioning: AH releases pin, they do not force (decision, 2026-11-23)

The upstream tooling models one lockstep family: every publishable package under
`packages/*/*` and `apps/*` must share one version, because one `dsh-v*` tag names
the whole release. A distribution does not work that way — AH has its own release
number, and each release states which version of each member it ships. A member may
iterate several times between two AH releases.

Target model:

- **AH version** e.g. `0.1.0`, tag `ah-v0.1.0` (family id `ah`, not `dsh`).
- **Release manifest** `release/ah-<version>.yaml` pins each member. A pin may be a
  version, and where reproducibility needs it, a tag or a commit:

  ```yaml
  version: 0.1.0
  upstream: 0.2.2-rc.3
  members:
    astra-dsh-sandbox: { version: 0.2.2-rc.3, tag: ah/v0.1.0-dev.2 }
    astra-dsh-credentials-keepass: { version: 0.2.2-rc.3, commit: <sha> }
    "@deepseek-ai/dsh-web-app": { version: 0.2.2-rc.3 }
  ```

- **Verification** (`DshFamily.verifyVersions` replacement): every publishable member
  must appear in the manifest, every manifest entry must exist, the version must
  match, and when `tag` or `commit` is given the checkout must match it. Nothing
  requires two members to share a version.
- **Customised builds announce themselves.** When the assembled composition differs
  from the manifest — a member at another version, a member added or removed — the
  product reports a **local build**, the way DSH already reports a dirty or
  non-release build, so a user can tell their tree apart from a released one.

Follow-on work: `scripts/release/families.ts` (`tagPrefix`, `verifyVersions`, member
discovery), a manifest generator that writes the file from a verified tree, tests for
the three failure modes (unknown member, missing member, pin mismatch), and the
local-build flag carried through to the version string the app displays.

## Component repositories: migration order and release form (2026-12-09)

The decision itself lives in `docs/design/distribution.md` — every package this
distribution provides is written in its own repository. What follows is ordering,
and it belongs here rather than there because it stops being true the moment the
moves finish.

Order follows the dependency graph, not preference: a package that others import
has to be published first, or the first publish leaves its dependents unresolvable.

**A — dependency floor, published first**

1. `util-sexp` — new repository; imported by `a2a`, `constellation` and `rsi`
2. `protocol-host` — restore the archived repository; imported by `a2a` and `acp`

**B — depends on A**

3. `a2a`  4. `acp`  5. `constellation`

**C — no cross-dependency, any order**

6. `compaction`  7. `sandbox`  8. `approval`  9. `memory`
10. `session-query`  11. `credentials` (taking `credentials-keepass`, which is its
vault backend rather than a capability of its own)  12. `ui-theme`

**D — code work before the move**

13. `access` — merge `access-gate` into the component that replaces the native
gate, and rename the repository to match
14. `session` — absorb `session-rewind`

### Form

Each of these is a DSH plugin and nothing else, so each ships as an npm package
and as a release tarball — the two forms `distribution.md` already defines for a
DSH host. None ships a Python distribution: that form exists for a capability more
than one host consumes, and only `astra-norma` and `astra-harness-rsi` are that.

## 0.1.0 release checklist (2026-12-09, re-checked 2026-12-28)

Re-checked against the tree and npm on 2026-12-28. Thirteen packages are on npm
(every component of the A–C moves plus vault and keyring); the two items still
open are the release tarballs and the `replaces` documentation, and the tag
itself has not been cut.

- [~] Twelve moves in A–C complete, each with its npm package and release tarball
      published and the harness's pin moved to it
      — **npm half done (2026-12-28)**: every component of the A–C moves is on
      npm with a `next` tag — util-sexp, protocol-host, a2a, acp, constellation,
      compaction, sandbox, approval, memory, session-query, credentials, keyring,
      vault. The **release tarball half is not done**: no component's release
      workflow uploads a GitHub release asset (measured: 0 of 15), and the harness
      pins are moved (bundle/base names vault, keyring, credentials).
- [ ] Publish unattended: a passkey second factor no longer blocks a release. The
      mechanism lives in `headless-gui-operation` →
      `references/browser-integration-protocol.md` with `scripts/kpxc-{once,register-key,auto-approve}`;
      the procedure lives in `artifact-distribution` →
      `references/npm-web-auth-ceremony.md`. Proven by binding a trusted publisher
      and by shipping `0.1.0-alpha.2` with no person driving. The one manual step
      left is seeding `KPXC_BROWSER_<id>` into the vault, once per machine.
- [x] `access` merged and replacing the native gate; `astra-dsh-access-gate`
      renamed to `@astra-lab-group/astra-dsh-access` and its repository declaring the rename
      — `packages/bundle/astra` mounts `@astra-lab-group/astra-dsh-access@0.1.0-alpha.2`
- [x] `session` absorbing `session-rewind`; the rewind primitive already lives in
      the store, so only the plugin shell moves
      — `@astra-lab-group/astra-dsh-session` carries `src/rewind.ts`, and the bundle mounts
      `@astra-lab-group/astra-dsh-session/rewind`
- [x] `keyring` implemented as a core component, and the harness-internal secret
      currently in `$DSH_HOME/.credentials.yaml` moved into it — the credential
      design has no place for it today, which is the defect that started this
      — `bundle/base` mounts the vault hub, the keyring and the credential
      domain; no production code reads `.credentials.yaml` any more (measured 0)
- [x] Tests for `memory`, `compaction` and `access-gate`: all three have none
      (`compaction` 1977 lines, `access-gate` 1519, `memory` 425)
      — measured 2026-12-28: memory 2 suites, compaction 2 suites, access 5
      suites in their own repositories
- [ ] Every component on its own version line, and every partial fork —
      `@astra-lab-group/astra-dsh-session`, `@astra-lab-group/astra-dsh-session-query`, `@astra-lab-group/astra-dsh-credentials`,
      the desktop shell — naming the upstream release it was last taken from
- [ ] Every replacement stating in its own docs which upstream package it replaces,
      so a profile author knows what to drop
