#!/usr/bin/env bash
# Usage: verify-C1.sh <worktree> [--json out] — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
BCM_PORT=4321
source "$(cd "$(dirname "$0")" && pwd)/verify-common.sh"
PRAG_PASS=25
bcm_args "$@"
bcm_port_free
bcm_install_ref C1 scripts/proba-buguri-css.mjs scripts/proba-buguri-js.mjs scripts/masoara-praguri.mjs scripts/masoara-cv-size.mjs

CSS_IDS="A1 A2 A3 B1 B2 B7 B8 C7 C11"
JS_IDS="A4 C13 B4 B5 B6a B6b C3 C4 C5 C6 C1 C2 C12"
STRICT="A1 C13"

all_fail() {
  local id
  for id in $CSS_IDS; do bcm_item "css-$id" 0; done
  for id in $JS_IDS; do bcm_item "js-$id" 0; done
  bcm_item praguri 0
  bcm_item cv-size-home 0
}

if ! bcm_build; then
  tail -20 "$BCM_TMP/build.log"
  bcm_item build 0
  all_fail
  bcm_finish "$PRAG_PASS"
fi
bcm_item build 1

BASE="http://127.0.0.1:$PORT"
if ! bcm_start_preview; then
  all_fail
  bcm_finish "$PRAG_PASS"
fi
(cd "$WT" && timeout 400 node "$(bcm_ref scripts/proba-buguri-css.mjs)" --base "$BASE" --out "$BCM_TMP/css.json") >"$BCM_TMP/css.log" 2>&1
grep -E '^[A-C][0-9]+[ab]? (OK|FAIL|SKIP)' "$BCM_TMP/css.log" | cut -c1-150
(cd "$WT" && timeout 400 node "$(bcm_ref scripts/proba-buguri-js.mjs)" --base "$BASE" --out "$BCM_TMP/js.json") >"$BCM_TMP/js.log" 2>&1
grep -E '^[A-C][0-9]+[ab]? (OK|FAIL|SKIP)' "$BCM_TMP/js.log" | cut -c1-150
(cd "$WT" && timeout 400 node "$(bcm_ref scripts/masoara-praguri.mjs)" --base "$BASE" --out "$BCM_TMP/praguri.json") >"$BCM_TMP/praguri.log" 2>&1
PR=$?
tail -1 "$BCM_TMP/praguri.log"
(cd "$WT" && timeout 200 node "$(bcm_ref scripts/masoara-cv-size.mjs)" --base "$BASE") >"$BCM_TMP/cv.log" 2>&1
CV=$?
grep -c '^FAIL' "$BCM_TMP/cv.log" | sed 's/^/cv-size FAIL rows: /'
bcm_stop_preview

python3 - "$BCM_TMP/css.json" "$BCM_TMP/js.json" "$CSS_IDS" "$JS_IDS" "$STRICT" >"$BCM_TMP/items.txt" <<'PY'
import json, sys, os
css_p, js_p, css_ids, js_ids, strict = sys.argv[1], sys.argv[2], sys.argv[3].split(), sys.argv[4].split(), sys.argv[5].split()
load = lambda p: json.load(open(p)) if os.path.exists(p) else {}
css = load(css_p).get("rezultate", {})
js = load(js_p).get("rezultate", {})
for pre, ids, res in (("css", css_ids, css), ("js", js_ids, js)):
    for i in ids:
        st = (res.get(i) or {}).get("stare")
        ok = st == "OK" if i in strict else st in ("OK", "SKIP")
        print(f"{pre}-{i} {int(ok)}")
PY
while read -r id ok; do bcm_item "$id" "$ok"; done <"$BCM_TMP/items.txt"
bcm_item praguri "$([[ $PR == 0 ]] && echo 1 || echo 0)"
bcm_item cv-size-home "$([[ $CV == 0 ]] && echo 1 || echo 0)"

bcm_finish "$PRAG_PASS"
