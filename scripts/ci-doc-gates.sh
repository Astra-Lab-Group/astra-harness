#!/usr/bin/env bash
# Documentation and unit gates for Astra Harness. Runs inside the Guix
# executor: PATH carries node-lts and pnpm from the manifest (the astra
# channel, astra/packages). Every documentation gate is a repository script, so local
# runs and CI share one definition; the Python tests guard the generated
# inventories.
set -euo pipefail
pnpm install --frozen-lockfile
pnpm -s verify-md-wrap
pnpm -s verify-translation-pairing
pnpm -s verify-agent-note-format
pnpm -s run test:docs
python3 -m unittest discover -s tests/distro -v
