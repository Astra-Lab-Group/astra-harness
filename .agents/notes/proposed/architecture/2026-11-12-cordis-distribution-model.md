# Agent Note: The distribution model for astralab-dsh

Status: proposed

English | [中文](2026-11-12-cordis-distribution-model.zh.md)

## Problem

This derivation carries its own plugins, UI patches, and protocol adapters, but no record states which layer a change belongs to or what compatibility means when an upstream part is replaced.

Without that record a change can drift from a plugin into a patch, or replace a host service without proving that third-party plugins still mount.

## Proposal

Treat the derivation as a distribution: upstream BASE is read-only, our work is PATCH, ADAPT, or INFRA, and new behaviour ships as plugins and bundles.

Compatibility is defined at the contract layer: host service names and shapes, event names and payloads, client slot ids and semantics, Remote API descriptors, and the composition format.

A replacement keeps the wire contract and is proven by a compatibility test that mounts official and replacement plugins in one profile; an addition extends the surface without changing existing ids.

Every PATCH records why it cannot be a plugin and which condition removes it: upstream absorbs it, the need disappears, or our plugin supersedes it.

## Alternatives considered

Reimplementing the host on Cordis was rejected because it rebuilds sessions, tools, sandbox, protocols, and UI while losing the official plugin ecosystem.

A plugin-only approach was rejected because official UI surfaces contain hard-coded seats that plugins cannot occupy, which forces DOM probing or a degraded placement.

Forking without a contract statement was rejected because upstream churn would become a merge problem with no record of what must keep working.

## Acceptance criteria

`docs/design/distribution.md` states the layers and ownership; `docs/design/contracts.md` states the contract classes and rules; `docs/design/critique.md` records one verdict per subsystem.

A generated inventory of packages, slots, services, and events accompanies those documents, and the compatibility test is defined before the first replacement ships.

## Risks

The contract can be under-specified, so a replacement passes its tests while changing observable behaviour; the critique matrix mitigates this by requiring evidence per verdict.

Upstream preview releases change the contract often; the sync flow and the regenerated inventory are the early-warning mechanism, not a guarantee.
