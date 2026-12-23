#!/usr/bin/env bash
# Usage: verify-M2.sh <worktree> [--json out] — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
source "$(cd "$(dirname "$0")" && pwd)/verify-common.sh"
PRAG_PASS=16
SHA_PAGINI="0e766d85c892bfe5"
bcm_args "$@"
bcm_port_free
bcm_install_ref M2 scripts/bench-clic.mjs

CLIC_ITEMS="$(for s in 32 31; do for d in 50 100 200 300 450; do echo "dublu-$s-$d"; done; done) simplu-trecere p15b-desktop miscare-redusa"

if ! bcm_build; then
  tail -20 "$BCM_TMP/build.log"
  for it in build pagini-neschimbate $CLIC_ITEMS js-gzip; do bcm_item "$it" 0; done
  bcm_finish "$PRAG_PASS"
fi
bcm_item build 1

SHA="$(cd "$WT/dist" && sha256sum index.html 404.html floors/ashen-barnwood/index.html | sha256sum | cut -c1-16)"
echo "pages sha: $SHA (expected $SHA_PAGINI)"
bcm_item pagini-neschimbate "$([[ $SHA == "$SHA_PAGINI" ]] && echo 1 || echo 0)"

if bcm_start_preview; then
  (cd "$WT" && timeout 400 node "$(bcm_ref scripts/bench-clic.mjs)" "http://127.0.0.1:$PORT" 3) >"$BCM_TMP/clic.json" 2>"$BCM_TMP/clic.err"
  cat "$BCM_TMP/clic.err"
  bcm_stop_preview
fi
python3 - "$BCM_TMP/clic.json" "$CLIC_ITEMS" >"$BCM_TMP/items.txt" <<'PY'
import json, sys
try: d = json.load(open(sys.argv[1]))
except Exception: d = {}
for k in sys.argv[2].split(): print(k, int(bool(d.get(k))))
PY
while read -r id ok; do bcm_item "$id" "$ok"; done <"$BCM_TMP/items.txt"

JS_B="$(python3 - "$WT/dist" <<'PY'
import gzip, os, re, sys
dist = sys.argv[1]
seen = set()
def add(f):
    if f in seen or not os.path.exists(f): return 0
    seen.add(f); s = open(f, 'rb').read(); n = len(gzip.compress(s, 6))
    for m in re.finditer(rb'(?:import|from)\s*["\'](\./[^"\']+\.js)["\']', s): n += add(os.path.normpath(os.path.join(os.path.dirname(f), m.group(1).decode())))
    return n
html = open(os.path.join(dist, 'proba/camera/index.html'), encoding='utf8').read()
b = 0
for m in re.finditer(r'<script\b([^>]*)>([\s\S]*?)</script>', html):
    if re.search(r'type="application/(ld\+)?json"', m.group(1)): continue
    s = re.search(r'\bsrc="(/[^"]+)"', m.group(1))
    b += add(os.path.join(dist, s.group(1)[1:])) if s else len(gzip.compress(m.group(2).encode(), 6))
print(b)
PY
)"
echo "JS gzip /proba/camera/: ${JS_B:-?} B"
bcm_item js-gzip "$([[ -n $JS_B && $JS_B -lt 10240 ]] && echo 1 || echo 0)"

bcm_finish "$PRAG_PASS"
