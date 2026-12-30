#!/usr/bin/env python3
"""Write the release notes for a distribution tag from its own manifest.

The body a release shows is read from `release/ah-<version>.yaml`, the file the
tag names, so a release never claims a composition the repository does not pin.
Prints Markdown to stdout.
"""
import argparse
import pathlib
import sys


def field(text: str, name: str) -> str:
    """Return a top-level scalar from the manifest, or an empty string."""
    prefix = name + ":"
    for line in text.splitlines():
        if line.startswith(prefix):
            return line.split(":", 1)[1].strip()
    return ""


def bundle_version(text: str) -> str:
    """Return the `astra-harness` member's version, or an empty string."""
    lines = text.splitlines()
    for index, line in enumerate(lines):
        if line.startswith("  astra-harness:"):
            for rest in lines[index + 1 :]:
                if rest.startswith("    version:"):
                    return rest.split(":", 1)[1].strip()
                if rest.startswith("  ") and not rest.startswith("    "):
                    break
    return ""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("version", help="distribution version the tag names, e.g. 0.1.0")
    parser.add_argument("--root", default=".", help="repository root")
    args = parser.parse_args()

    manifest = pathlib.Path(args.root) / "release" / f"ah-{args.version}.yaml"
    if not manifest.is_file():
        print(f"no manifest at {manifest}", file=sys.stderr)
        return 1
    text = manifest.read_text()
    members = sum(1 for line in text.splitlines() if line.startswith("    version:"))
    bundle = bundle_version(text)
    print(
        f"""## Astra Harness {args.version}

The distribution release: **{members} publishable members** pinned in
`release/ah-{args.version}.yaml`.

- upstream: `{field(text, "upstream")}`
- distribution bundle: `astra-harness@{bundle}`

```sh
dsh plugin add astra-harness
```

A member may move between releases; the manifest is what a release states, not a
lockstep version.

This distribution follows DeepSeek Harness, which is in developer preview.
**Expect compatibility-breaking changes.**"""
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
