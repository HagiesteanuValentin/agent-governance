#!/usr/bin/env bash
# Usage: anon.sh <id> [--exp DIR] [--force] [--dry-run] — EXP/audit/<id>/run-NN/{diff.patch,raport.md} shuffled + EXP/mapping-<id>.json
set -euo pipefail
ID="${1:?Usage: anon.sh <id> [--exp DIR] [--force] [--dry-run]}"; shift
EXP="$HOME/workflow/experimente/bench-cm"; FORCE=0; DRY=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --exp) EXP="$2"; shift 2 ;;
    --force) FORCE=1; shift ;;
    --dry-run) DRY=1; shift ;;
    *) echo "argument necunoscut: $1" >&2; exit 2 ;;
  esac
done
SRC="$EXP/cells/$ID"; AUD="$EXP/audit/$ID"; MAP="$EXP/mapping-$ID.json"
[[ -d "$SRC" ]] || { echo "lipsește $SRC" >&2; exit 1; }
if [[ -e "$AUD" && $FORCE -eq 0 ]]; then echo "$AUD există; 0 schimbări (--force rescrie)"; exit 0; fi
python3 - "$SRC" "$AUD" "$MAP" "$DRY" <<'PY'
import json, os, random, re, shutil, sys
src, aud, mp, dry = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == "1"
cells = sorted(d for d in os.listdir(src) if os.path.isfile(f"{src}/{d}/info.json"))
random.SystemRandom().shuffle(cells)
scrub = [(re.compile(r"[\w./-]*bench-cm-\w+/cell-[\w-]+-\d+"), "<worktree>"),
         (re.compile(r"cell-cm-[\w-]+"), "<celula>"),
         (re.compile(r"claude-(opus|sonnet|haiku)[\w.-]*", re.I), "<model>"),
         (re.compile(r"\b(opus|sonnet|haiku)\b(\s*\d+(\.\d+)?)?", re.I), "<model>"),
         (re.compile(r"(?<![A-Za-z])[os]5[56](?:[mh]\d)?(?![0-9])", re.I), "<brat>")]
mapping = {}
for i, c in enumerate(cells, 1):
    nn = f"run-{i:02d}"
    mapping[nn] = c
    print(f"{nn} <- {'?' if not dry else c}")
    if dry:
        continue
    os.makedirs(f"{aud}/{nn}", exist_ok=True)
    for f in ("diff.patch", "raport.md"):
        p = f"{src}/{c}/{f}"
        t = open(p, errors="replace").read() if os.path.exists(p) else ""
        for rx, rep in scrub:
            t = rx.sub(rep, t)
        open(f"{aud}/{nn}/{f}", "w").write(t)
if not dry:
    json.dump(mapping, open(mp, "w"), indent=1)
print(f"celule={len(cells)} mapping={mp}{' (dry-run)' if dry else ''}")
PY
[[ $DRY -eq 1 ]] && exit 0
hits=$({ grep -rEic 'o55|o56|s56|opus|sonnet' "$AUD" || true; } | awk -F: '{s+=$2} END{print s+0}')
echo "nume de braț rămase în $AUD: $hits"
[[ "$hits" -eq 0 ]]
