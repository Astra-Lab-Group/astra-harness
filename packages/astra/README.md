---
description: "The astra package group: capabilities Astra Harness adds or rewrites — admission, approval, memory, sandbox, recursive self-improvement, the desktop theme, and the ACP adapter."
kind: "package-group"
---

# astra/ — capabilities Astra Harness adds

English | [中文](README.zh.md)

## Summary

The `astra/` group holds the capabilities this distribution adds or rewrites on top of upstream DSH. Each package keeps the upstream seam and contributes its own policy: admission by caller identity, an ordered approval decision chain, durable markdown memory layers, a sandbox backend with resource limits, recursive self-improvement, the desktop theme, and the ACP adapter. Packages that moved to their own repositories are not listed here.

## Table of Contents

- [Packages](#packages)
- [Related documentation](#related-documentation)
- [Dev Note](#dev-note)

-----

<a id="packages"></a>
## Packages

| Package | Role |
|---|---|
| [`../bundle/astra/`](../bundle/astra/README.md) | Recursive self-improvement, enabled by the distribution profile bundle |
| [`ui-theme/`](ui-theme/README.md) | Desktop theme: palette, fonts, icon replacements, and the Appearance settings row |

<a id="related-documentation"></a>
## Related documentation

- [Credentials subsystem reference](../../docs/subsystems/credentials.md) — the credential seam these packages resolve against.
- [Approval subsystem reference](../../docs/subsystems/approval.md) — the user-approval seam the chain sits in front of.
- [Sandbox subsystem reference](../../docs/subsystems/sandbox.md) — the file-effect seam the backend implements.

<a id="dev-note"></a>
## Dev Note

None.
