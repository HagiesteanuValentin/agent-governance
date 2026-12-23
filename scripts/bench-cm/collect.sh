#!/usr/bin/env bash
# Usage: collect.sh [--dry-run] [--only ID] [--tasks F] [--exp DIR] [--cells-root DIR] [--projects DIR] [--agents DIR] [--w DIR] [--force]
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DRY=0; ONLY=""; FORCE=0; TASKS=""; EXP=""; CROOT=""; WDIR=""
PROJ="$HOME/.claude/projects"; AGENTS="$HOME/.claude/agents"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY=1; shift ;;
    --force) FORCE=1; shift ;;
    --only) ONLY="$2"; shift 2 ;;
    --tasks) TASKS="$2"; shift 2 ;;
    --exp) EXP="$2"; shift 2 ;;
    --cells-root) CROOT="$2"; shift 2 ;;
    --projects) PROJ="$2"; shift 2 ;;
    --agents) AGENTS="$2"; shift 2 ;;
    --w) WDIR="$2"; shift 2 ;;
    *) echo "argument necunoscut: $1" >&2; exit 2 ;;
  esac
done
PLAN="$(TASKS="$TASKS" EXP="$EXP" CROOT="$CROOT" WDIR="$WDIR" ONLY="$ONLY" python3 - "$HERE" <<'PY'
import os, sys
sys.path.insert(0, sys.argv[1])
import common as c
tasks = c.load_tasks(os.environ["TASKS"] or c.TASKS, os.environ["ONLY"] or None)
croot = os.environ["CROOT"] or c.CELLS_ROOT
print("EXP", os.environ["EXP"] or c.EXP)
print("W", os.environ["WDIR"] or c.W)
for t in tasks:
    print("TASK", t["id"], c.mama_of(t, os.environ["WDIR"] or c.W), t["base"], t.get("ref_commit") or "-",
          c.verify_of(t), c.launch_log(t, croot), len(c.cells_of(t)) * c.RUNS, c.task_name(t))
PY
)" || { echo "tasks.json ilizibil" >&2; exit 2; }
EXP="$(awk '$1=="EXP"{print $2}' <<<"$PLAN")"; WDIR="$(awk '$1=="W"{print $2}' <<<"$PLAN")"
EXCL=(':!node_modules' ':!dist' ':!docs/dosar')
errors=0; total=0; changed=0
while read -r _ id mama base ref verify log expected tname; do
  base_sha="$(git -C "$mama" rev-parse "$base" 2>/dev/null)" || { echo "EROARE $id: baza $base lipsește în $mama" >&2; errors=$((errors+1)); continue; }
  rows="$(grep -E "^cell-\S+ $tname [0-9]+ a[0-9a-f]+ " "$log" 2>/dev/null)"
  n=$(grep -c . <<<"$rows")
  echo "$id: $n celule în launch-log (aștept $expected) base=${base_sha:0:7}"
  [[ "$n" -ne "$expected" ]] && { echo "EROARE $id: $n celule ≠ $expected" >&2; errors=$((errors+1)); }
  [[ -z "$rows" ]] && continue
  while read -r cell _ run aid _; do
    total=$((total+1))
    wt="$(dirname "$log")/$cell-$run"; out="$EXP/cells/$id/$cell-$run"
    src="$(ls "$PROJ"/*/*/subagents/agent-"$aid".jsonl 2>/dev/null | head -1)"
    [[ -d "$wt" ]] || { echo "  EROARE $cell-$run: worktree lipsă $wt" >&2; errors=$((errors+1)); continue; }
    [[ -n "$src" ]] || { echo "  EROARE $cell-$run: jsonl lipsă agent-$aid" >&2; errors=$((errors+1)); continue; }
    if [[ $DRY -eq 1 ]]; then echo "  $cell-$run $aid wt=ok jsonl=ok -> $out"; continue; fi
    if [[ -f "$out/info.json" && $FORCE -eq 0 ]]; then echo "  $cell-$run deja colectat"; continue; fi
    mkdir -p "$out" "$EXP/jsonl/$id/subagents"
    ( cd "$wt" && git diff "$base_sha" -- . "${EXCL[@]}"
      git ls-files --others --exclude-standard -- . "${EXCL[@]}" | while read -r f; do git diff --no-index /dev/null "$f"; done ) > "$out/diff.patch"
    cp "$src" "$EXP/jsonl/$id/subagents/"; [[ -f "${src%.jsonl}.meta.json" ]] && cp "${src%.jsonl}.meta.json" "$EXP/jsonl/$id/subagents/"
    info="$(python3 "$HERE/jsonl_info.py" "$src" "$wt" "$WDIR" "${ref/#-/}" "$base_sha" "$out/raport.md" "$base")"
    bash "$verify" "$wt" --json "$out/verify.json" > "$out/verify.log" 2>&1; vexit=$?
    want="$(awk '$1=="model:"{print $2}' "$AGENTS/$cell.md" 2>/dev/null)"
    python3 - "$out/info.json" "$info" "$cell" "$run" "$aid" "$vexit" "$want" "$src" <<'PY'
import json, sys
o, info, cell, run, aid, vexit, want, src = sys.argv[1:9]
d = json.loads(info)
d.update(cell=cell, run=int(run), agent_id=aid, verify_exit=int(vexit), model_expected=want, jsonl=src,
         model_ok=d["models"] == [want])
json.dump(d, open(o, "w"), ensure_ascii=False, indent=1)
print(f"  {cell}-{run} handback={d['handback']} model_ok={d['model_ok']} peek={len(d['peek'])} verify_exit={vexit}")
PY
    changed=$((changed+1))
  done <<<"$rows"
done < <(grep '^TASK ' <<<"$PLAN")
echo "celule=$total colectate=$changed erori=$errors$([[ $DRY -eq 1 ]] && echo ' (dry-run)')"
[[ $errors -eq 0 && $total -gt 0 ]]
