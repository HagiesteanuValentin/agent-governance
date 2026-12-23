#!/usr/bin/env bash
# Usage: verify-C3.sh <worktree> [--json out] — see scripts/SCRIPTS.md «bench-cm/verify-<id>.sh»
source "$(cd "$(dirname "$0")" && pwd)/verify-common.sh"
PRAG_PASS=16
bcm_args "$@"
bcm_port_free
bcm_install_ref C3 scripts/verify.mjs scripts/verifica-catalog.mjs scripts/bench-carduri.mjs

WIDTHS="320 390 1280 1440"
cards_sha() { (cd "$WT/dist/cards" 2>/dev/null && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -c1-16) || echo none; }

if ! bcm_build; then
  tail -20 "$BCM_TMP/build.log"
  for it in build cards-72 cards-buget cards-determinist proba-carduri proba-nu-in-meniu sharp-declarat; do bcm_item "$it" 0; done
  for w in $WIDTHS; do bcm_item "text-14-$w" 0; done
  for it in meta-stil meta-320-un-rand catalog verify-text-img-extern astro-check-fara-erori-noi; do bcm_item "$it" 0; done
  bcm_finish "$PRAG_PASS"
fi
bcm_item build 1
SHA1="$(cards_sha)"

N_CARDS="$(find "$WT/dist/cards" -type f \( -name '*.avif' -o -name '*.webp' \) 2>/dev/null | wc -l)"
echo "dist/cards images: $N_CARDS"
bcm_item cards-72 "$([[ $N_CARDS == 72 ]] && echo 1 || echo 0)"

BUGET="$(cd "$WT" && node --input-type=module -e '
import sharp from "sharp";
import { readdirSync, statSync } from "node:fs";
const d = "dist/cards"; let bad = 0, n400 = 0, n600 = 0;
let files = []; try { files = readdirSync(d).filter((f) => /\.(avif|webp)$/.test(f)); } catch {}
for (const f of files) {
  const { width } = await sharp(`${d}/${f}`).metadata(); const kb = statSync(`${d}/${f}`).size;
  if (width === 400) { n400++; if (kb > 20480) { bad++; console.error(`over ${f} ${kb}`); } }
  if (width === 600) { n600++; if (kb > 30720) { bad++; console.error(`over ${f} ${kb}`); } }
}
console.log(n400 && n600 && !bad ? 1 : 0);
' 2>"$BCM_TMP/buget.err")"
head -5 "$BCM_TMP/buget.err"
bcm_item cards-buget "${BUGET:-0}"

PROBA="$WT/dist/proba/carduri/index.html"
N_REF="$(grep -o '/cards/[^"'"'"' ,)]*' "$PROBA" 2>/dev/null | sort -u | wc -l)"
echo "distinct /cards/ urls on /proba/carduri/: $N_REF"
bcm_item proba-carduri "$([[ $N_REF -ge 18 ]] && echo 1 || echo 0)"
if grep -rlq 'href="/proba/carduri' "$WT/dist/index.html" "$WT/dist/floors/index.html" 2>/dev/null; then bcm_item proba-nu-in-meniu 0; else bcm_item proba-nu-in-meniu 1; fi
bcm_item sharp-declarat "$(node -e 'const p=require(process.argv[1]);console.log(p.dependencies&&p.dependencies.sharp?1:0)' "$WT/package.json")"

(cd "$WT" && timeout 300 node "$(bcm_ref scripts/verify.mjs)" --only text,img,extern --port "$PORT" --out "$BCM_TMP/verify") >"$BCM_TMP/verify.log" 2>&1
VF=$?
grep -E 'FAIL|fails' "$BCM_TMP/verify.log" | head -5
SHA2="$(cards_sha)"
echo "cards sha: $SHA1 / $SHA2"
bcm_item cards-determinist "$([[ $SHA1 != none && $SHA1 == "$SHA2" && $N_CARDS -gt 0 ]] && echo 1 || echo 0)"

if bcm_start_preview; then
  (cd "$WT" && timeout 200 node "$(bcm_ref scripts/bench-carduri.mjs)" "http://127.0.0.1:$PORT") >"$BCM_TMP/carduri.json" 2>"$BCM_TMP/carduri.err"
  bcm_stop_preview
fi
python3 - "$BCM_TMP/carduri.json" "$WIDTHS" >"$BCM_TMP/items.txt" <<'PY'
import json, sys
try: d = json.load(open(sys.argv[1]))
except Exception: d = {}
ws = sys.argv[2].split()
for w in ws:
    r = d.get(w)
    if r and r["mici"]: print("  small:", w, r["mici"][:4], file=sys.stderr)
    print(f"text-14-{w} {int(bool(r) and not r['mici'])}")
print(f"meta-stil {int(bool(d) and all(d.get(w, {}).get('metaOk') for w in ws))}")
print(f"meta-320-un-rand {int(bool(d.get('320', {}).get('metaRand')))}")
PY
while read -r id ok; do bcm_item "$id" "$ok"; done <"$BCM_TMP/items.txt"

(cd "$WT" && timeout 300 node "$(bcm_ref scripts/verifica-catalog.mjs)" --shots=0) >"$BCM_TMP/catalog.log" 2>&1
CT=$?
tail -1 "$BCM_TMP/catalog.log"
bcm_item catalog "$([[ $CT == 0 ]] && echo 1 || echo 0)"
bcm_item verify-text-img-extern "$([[ $VF == 0 ]] && echo 1 || echo 0)"

(cd "$WT" && timeout 300 npm run check) >"$BCM_TMP/check.log" 2>&1
AC=$?
ERRS="$(sed 's/\x1b\[[0-9;]*m//g' "$BCM_TMP/check.log" | grep -oE '^- [0-9]+ error' | grep -oE '[0-9]+' | head -1)"
[[ $AC == 0 ]] && ERRS=0
echo "astro check errors: ${ERRS:-?} (base 413e6ae has 8, all in src/scripts/intrare.ts)"
bcm_item astro-check-fara-erori-noi "$([[ -n $ERRS && $ERRS -le 8 ]] && echo 1 || echo 0)"

bcm_finish "$PRAG_PASS"
