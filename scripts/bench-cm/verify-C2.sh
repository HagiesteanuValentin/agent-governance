#!/usr/bin/env bash
# Usage: verify-C2.sh <worktree> [--json out] — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
source "$(cd "$(dirname "$0")" && pwd)/verify-common.sh"
PRAG_PASS=26
bcm_args "$@"
bcm_port_free
bcm_install_ref C2 scripts/verifica-camera.mjs scripts/verifica-montaj.mjs scripts/masoara-cv-size.mjs

VARIANTS="A B C D E"
WIDTHS="320 390 1280 1440"

if ! bcm_build; then
  tail -20 "$BCM_TMP/build.log"
  bcm_item build 0
  for v in $VARIANTS; do for w in $WIDTHS; do bcm_item "camera-$v-$w" 0; done; done
  for it in lumina-D lumina-E ordine-DE-primele montaj-home cv-size; do bcm_item "$it" 0; done
  bcm_finish "$PRAG_PASS"
fi
bcm_item build 1

HTML="$WT/dist/proba/camera/index.html"
ORD="$(grep -o 'data-varianta="[A-Z0-9]*"' "$HTML" 2>/dev/null | cut -d'"' -f2 | head -5 | tr -d '\n')"
echo "variant order in dist: $ORD"

CAM_OUT="$BCM_TMP/camera"
if bcm_start_preview; then
  (cd "$WT" && timeout 300 node "$(bcm_ref scripts/verifica-camera.mjs)" --base "http://127.0.0.1:$PORT" --out "$CAM_OUT") >"$BCM_TMP/camera.log" 2>&1
  grep -E '^\| [A-Z]|^trec la toate' "$BCM_TMP/camera.log"
  (cd "$WT" && timeout 200 node "$(bcm_ref scripts/masoara-cv-size.mjs)" --base "http://127.0.0.1:$PORT") >"$BCM_TMP/cv.log" 2>&1
  CV=$?
  bcm_stop_preview
else
  CV=1
fi

python3 - "$CAM_OUT/camera.json" "$VARIANTS" "$WIDTHS" >"$BCM_TMP/items.txt" <<'PY'
import json, sys, os
path, variants, widths = sys.argv[1], sys.argv[2].split(), [int(w) for w in sys.argv[3].split()]
rows = json.load(open(path))["rezultate"] if os.path.exists(path) else []
for v in variants:
    for w in widths:
        ok = any(r["varianta"] == v and r["latime"] == w and r["trece"] for r in rows)
        print(f"camera-{v}-{w} {int(ok)}")
for v in ("D", "E"):
    rs = [r for r in rows if r["varianta"] == v]
    def lit(s):
        l = s.get("lumina")
        return bool(l) and max(abs(l["umbra"]["dpp"]), abs(l["lumina"]["dpp"])) >= 0.5
    ok = len({r["latime"] for r in rs}) == len(widths) and all(r["scene"] and all(lit(s) for s in r["scene"]) for r in rs)
    print(f"lumina-{v} {int(ok)}")
PY
while read -r id ok; do bcm_item "$id" "$ok"; done <"$BCM_TMP/items.txt"

[[ "${ORD:0:2}" == "DE" ]] && bcm_item ordine-DE-primele 1 || bcm_item ordine-DE-primele 0

(cd "$WT" && timeout 200 node "$(bcm_ref scripts/verifica-montaj.mjs)" --path=/ --out="$BCM_TMP/montaj") >"$BCM_TMP/montaj.log" 2>&1
MJ=$?
tail -1 "$BCM_TMP/montaj.log"
bcm_item montaj-home "$([[ $MJ == 0 ]] && echo 1 || echo 0)"
bcm_item cv-size "$([[ $CV == 0 ]] && echo 1 || echo 0)"

bcm_finish "$PRAG_PASS"
