#!/usr/bin/env python3
"""Capture the verification baselines into the repository.

What lands in the tree: the two profile inputs (the patch layer and the bundle
list) and the composed trees they produce, so a release can be diffed against a
known-good composition instead of a memory of one.
"""
import json
import os
import pathlib
import re
import subprocess

repo = pathlib.Path(__file__).resolve().parent.parent
home = pathlib.Path(os.environ.get("DSH_HOME") or (pathlib.Path.home() / ".dsh-verify"))
out = repo / "baseline"
out.mkdir(exist_ok=True)

CLI = repo / "apps/cli/lib/bin.js"


def portable(text: str) -> str:
    """Rewrite operator-specific absolute paths to portable tokens.

    The record must not carry a home directory or machine layout: the repo
    root becomes `.`, sibling checkouts become `..`-relative, the verification
    home becomes `${DSH_HOME}`, and any other home prefix becomes `${HOME}`.
    """
    user_home = str(pathlib.Path.home())
    text = text.replace(f"{user_home}/Projects/dsh-projects/astra-harness", ".")
    text = text.replace(f"{user_home}/Projects/dsh-projects", "..")
    text = text.replace(f"{user_home}/Projects", "../..")
    text = text.replace(f"{user_home}/.dsh-verify", "${DSH_HOME}")
    return text.replace(user_home, "${HOME}")


def compose(profile: str) -> str:
    env = {**os.environ, "DSH_HOME": str(home)}
    result = subprocess.run(
        ["node", str(CLI), "--profile", profile, "--dump-config"],
        capture_output=True, text=True, env=env, cwd=repo,
    )
    if result.returncode != 0:
        raise SystemExit(f"{profile}: {result.stderr[-400:]}")
    return result.stdout


def version_of(name: str) -> str:
    pkg = name.split("/plugin")[0]
    for base in (home / "profiles/verify/node_modules", repo / "node_modules", repo):
        manifest = base / pkg / "package.json"
        if manifest.exists():
            try:
                return json.loads(manifest.read_text()).get("version", "?")
            except json.JSONDecodeError:
                return "?"
    return "in-tree"


rows = []
for profile in ("verify", "verify-web", "verify-official"):
    src = home / "profiles" / profile
    dst = out / profile
    dst.mkdir(exist_ok=True)
    for name in ("cordis.patch.yml", "package.json"):
        (dst / name).write_text(portable((src / name).read_text()))
    composed = portable(compose(profile))
    (dst / "composed.yml").write_text(composed)
    for match in re.finditer(r"- id: ([^\n]+)\n\s+name: '?([^\n']+)'?", composed):
        ident, plugin = match.group(1), match.group(2)
        rows.append((profile, ident, plugin, version_of(plugin)))

lines = [
    "# The composition a release is measured against.",
    "# Regenerate with baseline/capture.sh after a deliberate change to a profile,",
    "# and review the diff: a new row, a disabled row, or a version bump is the",
    "# whole point of this file.",
    "# profiles: verify (headless), verify-web (web + A2A), verify-official",
    "rows:",
]
for profile, ident, plugin, version in rows:
    lines.append(f"  - profile: {profile}")
    lines.append(f"    id: {ident}")
    lines.append(f"    name: {plugin}")
    lines.append(f"    version: {version}")
(out / "MANIFEST.yaml").write_text("\n".join(lines) + "\n")

print(f"captured {len(rows)} rows across 3 profiles")
