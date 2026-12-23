#!/usr/bin/env bash
# Usage: verify-M1.sh <worktree> [--json out] — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
BCM_PORT=4332
source "$(cd "$(dirname "$0")" && pwd)/verify-common.sh"
PRAG_PASS=125
bcm_args "$@"
bcm_port_free
bcm_install_ref M1 scripts/sonda-cls.mjs

WIDTHS="390,412,1200,1350"
CASES=128

if ! bcm_build; then
  tail -20 "$BCM_TMP/build.log"
  for i in $(seq 1 $CASES); do bcm_item "caz-$i" 0; done
  bcm_finish "$PRAG_PASS"
fi

if bcm_start_preview; then
  (cd "$WT" && timeout 1800 node "$(bcm_ref scripts/sonda-cls.mjs)" --base "http://127.0.0.1:$PORT" --all --dist dist \
    --widths "$WIDTHS" --font-delay 500 --json "$BCM_TMP/sonda.json") >"$BCM_TMP/sonda.log" 2>&1
  tail -1 "$BCM_TMP/sonda.log"
  bcm_stop_preview
fi

python3 - "$BCM_TMP/sonda.json" "$CASES" >"$BCM_TMP/items.txt" <<'PY'
import json, sys, os
path, cases = sys.argv[1], int(sys.argv[2])
rows = json.load(open(path))["rezultate"] if os.path.exists(path) else []
out = [(f"{r['w']}{r['path']}", int(r["cls"] == 0)) for r in rows]
out += [(f"lipsa-{i}", 0) for i in range(len(out), cases)]
for k, ok in out[:cases]:
    print(k, ok)
PY
while read -r id ok; do bcm_item "$id" "$ok" >/dev/null; done <"$BCM_TMP/items.txt"
grep ' 0$' "$BCM_TMP/items.txt" | awk '{printf "%s ", $1} END {print ""}' | sed 's/^/PICA: /'

bcm_finish "$PRAG_PASS"
