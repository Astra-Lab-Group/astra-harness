#!/usr/bin/env bash
# Re-capture the verification baselines.
#
# Usage: DSH_HOME=/path/to/verify/home baseline/capture.sh
#
# Review the diff afterwards: a new row, a disabled row or a version bump is a
# deliberate change to what a release ships.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
home=${DSH_HOME:?set DSH_HOME to the verification home}
DSH_HOME="$home" python3 "$root/baseline/capture.py"
