#!/usr/bin/env bash
# Usage: verify-fx.sh <worktree> [--json out] — fixture verifier: counts FIX lines in app.txt, max 2, prag 1
set -euo pipefail
WT="$1"; OUT=""; [[ "${2:-}" == "--json" ]] && OUT="$3"
n=$(grep -c '^FIX$' "$WT/app.txt" || true)
echo "TOTAL $n/2"
[[ -n "$OUT" ]] && printf '{"total": %d, "max": 2, "prag_pass": 1, "itemi": [{"id": "FIX", "pass": %s}]}\n' "$n" "$([[ $n -ge 1 ]] && echo true || echo false)" > "$OUT"
[[ $n -ge 1 ]]
