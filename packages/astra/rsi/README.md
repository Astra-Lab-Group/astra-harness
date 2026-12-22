---
description: "Recursive self-improvement as a harness capability: observation, policy, ledger, decision, hand-off, and the surface that shows them."
kind: "package-bundle"
---

# astra-dsh-rsi

English | [中文](README.zh.md)

## Summary

Ships recursive self-improvement as a harness capability: observation, policy, ledger, decision, hand-off, and the surface that shows them.

Each instance watches its own failures, groups them into recurring patterns, and files a report; the deciding instance reviews that report against evidence and accepts, defers, or rejects it. An accepted report is handed to an instance that holds a development copy, which produces the change, proves it against a pre-registered set of cases, and records the result. Observation segments live under `<agent-workdir>/rsi/observations/`; the ledger and decisions sit beside them as S-expressions. Nothing leaves the machine.

## Table of Contents

- Model Experience
- Known Limitations and Deferred Work

## Dev Note

Developed in-tree: build and test with the repository's standard workflow (`pnpm run build`, `pnpm run test`); see the root README and AGENTS.md for the loop.

## Model Experience

Indirectly, through the observation records and reports a reviewing instance reads; this package never edits a request.

#### KV Cache effect

Observations append to files outside the session, so they leave the request prefix untouched; an accepted improvement changes future behaviour, not past tokens.

## Known Limitations and Deferred Work

- **Improvement stays off by default** — the bundle ships the capability disabled on the identity half: every instance observes and reports, and only one that states who it is and holds a development copy performs the change.
- **The verifier is out of reach** — the verification suite, the safety rules, and the contract are never editable by the improver, by construction.
