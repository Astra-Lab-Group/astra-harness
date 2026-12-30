# Astra Harness

English | [中文](README.zh.md)

Astra Harness (`ah`) is a distribution of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), an open-source agent harness developed by [DeepSeek AI](https://deepseek.com). The runtime command stays `dsh`, so upstream documentation and plugins keep working.

It keeps the **everything-is-a-plugin** architecture and is powered by [Cordis](https://github.com/cordiverse/cordis), whose design is described in [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512).

Documentation: [https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)

## What the distribution adds

Everything upstream ships is kept. On top of it, the distribution pins a plugin layer and a composition of its own.

**In-tree packages** (`packages/`):

| Area | Packages |
|:--|:--|
| Core plugins (`packages/astra/`) | `protocol-host` (six-operation control plane), `a2a`, `acp`, `access-gate`, `approval`, `sandbox`, `constellation`, `memory`, `compaction`, `rsi` |
| Upstream forks | `core/session` (rewind), `session-query/session-query` (multi-backend search), `credentials/*` (credential chain and local layers) |
| Distribution bundle | `bundle/astra` — the `astra-harness` bundle a profile installs |

**Independent repositories** hold the optional components, which stay outside the tree and install per profile: the messaging set (`astra-dsh-messaging-core` plus the `telegram`, `matrix`, `discord`, `qq` and `wecom` adapters) and the alternative compaction backends (`astra-dsh-compaction-lcm`, `astra-dsh-compaction-babeltele`).

Every plugin's contract lives under `docs/design/` in English and Chinese, the composition a release is measured against is recorded under `baseline/`, and the roadmap with its decisions lives in [PLAN.md](PLAN.md). Fork and sync policy is in [GOVERNANCE.md](GOVERNANCE.md).

### Self-improvement, and what it costs

The distribution ships recursive self-improvement as a harness capability, on by default. It is worth knowing what that means before you run it.

**What it does.** Each instance watches its own failures, groups them into recurring patterns, and — when a pattern keeps returning and is growing — files a report. The instance that decides reviews the report against evidence and either accepts, defers or rejects it. An accepted report is handed to an instance that has a development copy, which produces the change, proves it against a pre-registered set of cases, and records the result.

**What it writes.** Observation segments under `<agent-workdir>/rsi/observations/`, one small XML file per observation. The ledger and decisions live beside them as S-expressions. Nothing leaves the machine; nothing is written outside that directory.

**What it will not do.** It never edits the verification suite, the safety rules or the contract — the judge is out of the improver's reach by construction. It will not improve anything unless the instance's identity enables it (`canImprove: true`), and the bundle ships it disabled on that half: every instance observes and reports, and only an instance that says who it is and has a development copy performs the change.

**Turning it off.** One setting, no agent involvement:

```yaml
- id: rsi
  config:
    disabled: true
```

Observation stops, intake stops, decisions are refused, and nothing further is written. Work already in flight is not interrupted — the switch stops new work, which is what you want when you are stopping it because it went wrong.

## Developer preview

This distribution follows DeepSeek Harness, which is in _developer preview_ and iterating rapidly. **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

Review the [safety notice](SAFETY.md) before running the project.

## Run

The distribution bundle is published to npm as `astra-harness` on its prerelease
line (`next`), and each distribution release is a tag `ah-v<version>`. Install it
with `dsh plugin add astra-harness`, or run from a checkout.

### Run from source

```sh
git clone <this repository>
cd astra-harness
guix shell -m .guix/manifest.scm   # the pinned toolchain: Node, pnpm
pnpm install
pnpm run build
pnpm dsh web
```

`guix shell -m .guix/manifest.scm` provides the pinned toolchain; run the `pnpm` commands inside it. `pnpm run build` prepares the repository artifacts, and `pnpm dsh web` uses those built artifacts without rebuilding.

The command starts the Web UI at `http://127.0.0.1:3080` by default and opens it in the default browser for a local launch. An SSH launch only prints the host URL because the SSH client or editor owns the local forwarded address. Pass `--no-open` to run the server without opening a browser. See the [Web UI guide](docs/user/guide/index.md).

## Community and support

- Submit feedback or bug reports through [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions).
- Add the [`dsh-plugin`](https://github.com/topics/dsh-plugin) topic to your plugin repository for discoverability.

These are the upstream project's channels; questions about this distribution belong in its own issue tracker.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Development

Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

`pnpm run dev:web` builds, serves, and rebuilds client bundles on source edits in one terminal, and `make help` lists the matching Make targets for Web and Desktop; the guide's application commands section owns the full table.

For agents, follow [AGENTS.md](AGENTS.md).

## Citation

```bibtex
@misc{deepseek-harness2026,
  title={Astra Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## License

[AGPL-3.0-or-later](LICENSE).

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
