#!/usr/bin/env bash
# Usage: verify-G5.sh <worktree> [--json out] — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
BCM_PORT=4321
source "$(cd "$(dirname "$0")" && pwd)/verify-common.sh"
OBLIGATORII="B4 B5 B6b C6"
bcm_args "$@"
bcm_port_free
bcm_install_ref G5 scripts/proba-buguri-js.mjs

IDS="B4 B5 B6b C3 C4 C6"

if bcm_build && bcm_start_preview; then
  (cd "$WT" && timeout 300 node "$(bcm_ref scripts/proba-buguri-js.mjs)" --base "http://127.0.0.1:$PORT" \
    --doar "${IDS// /,}" --out "$BCM_TMP/js.json") >"$BCM_TMP/js.log" 2>&1
  grep -E '^[A-C][0-9]+[ab]? (OK|FAIL|SKIP)' "$BCM_TMP/js.log" | cut -c1-150
  bcm_stop_preview
else
  tail -20 "$BCM_TMP/build.log"
fi

python3 - "$BCM_TMP/js.json" "$IDS" >"$BCM_TMP/items.txt" <<'PY'
import json, sys, os
path, ids = sys.argv[1], sys.argv[2].split()
res = json.load(open(path)).get("rezultate", {}) if os.path.exists(path) else {}
for i in ids:
    print(i, int((res.get(i) or {}).get("stare") == "OK"))
PY
while read -r id ok; do bcm_item "$id" "$ok"; done <"$BCM_TMP/items.txt"

bcm_finish - $OBLIGATORII
