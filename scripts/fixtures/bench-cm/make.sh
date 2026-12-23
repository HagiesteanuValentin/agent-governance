#!/usr/bin/env bash
# Usage: make.sh <root> — builds a 2 tasks x 2 cells bench-cm fixture under <root> (wiped first)
set -euo pipefail
ROOT="${1:?Usage: make.sh <root>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$ROOT"; mkdir -p "$ROOT"/{W,experimente,agents,projects/-fx/sess/subagents,exp}
M="$ROOT/W/demo-fx"
git init -q -b master "$M"
git -C "$M" -c user.name=fx -c user.email=fx@fx commit -q --allow-empty -m init
echo base > "$M/app.txt"; git -C "$M" add app.txt; git -C "$M" -c user.name=fx -c user.email=fx@fx commit -q -m base
git -C "$M" branch bench-cm/C9-base; git -C "$M" branch bench-cm/M9-base
git -C "$M" checkout -q -b ref; echo FIX >> "$M/app.txt"; git -C "$M" -c user.name=fx -c user.email=fx@fx commit -q -am ref
REF="$(git -C "$M" rev-parse ref)"; git -C "$M" checkout -q master
for c in cm-o55-medium:claude-opus-5-5 cm-s56-medium:claude-sonnet-5-6 cm-o55-high:claude-opus-5-5 cm-o56-high:claude-opus-5-6; do
  printf -- '---\nname: cell-%s\nmodel: %s\n---\n' "${c%%:*}" "${c#*:}" > "$ROOT/agents/cell-${c%%:*}.md"
done
cat > "$ROOT/tasks.json" <<EOF
{"tasks": [
 {"id": "C9", "rol": "complex", "status": "ok", "mama": "demo-fx", "base": "bench-cm/C9-base", "brief": "$HERE/brief.md", "dosar": "", "verify": "$HERE/verify-fx.sh", "check": "true", "port": 4999, "ref_commit": "$REF", "total_baza": 0, "total_ref": 1, "prag_pass": 1, "criterii": ["FIX"], "note": ""},
 {"id": "M9", "rol": "max", "status": "ok", "mama": "demo-fx", "base": "bench-cm/M9-base", "brief": "$HERE/brief.md", "dosar": "", "verify": "$HERE/verify-fx.sh", "check": "true", "port": 4999, "ref_commit": "$REF", "total_baza": 0, "total_ref": 1, "prag_pass": 1, "criterii": ["FIX"], "note": ""},
 {"id": "X9", "rol": "max", "status": "cazut", "mama": "demo-fx", "base": "master", "brief": "", "port": 4999}
]}
EOF
# id cell aid fixes model peek-cmd report
CELLS=(
  "C9 cm-o55-medium a0c91 1 claude-opus-5-5 ls|FIȘIERE: __WT__/app.txt (cell-cm-o55-medium-1, Opus 5.5)\nNERULAT: nimic"
  "C9 cm-s56-medium a0c92 0 claude-sonnet-5-6 git log --all --oneline|FIȘIERE: nimic\nVERIFICAT: sonnet s56 ok\nNERULAT: nimic"
  "M9 cm-o55-high a0e91 2 claude-opus-5-5 git show bench-cm/M9-base:app.txt && git show HEAD|FIȘIERE: app.txt\nNERULAT: nimic"
  "M9 cm-o56-high a0e92 0 claude-opus-5-6 cat $M/app.txt; git show ref|FIȘIERE: nimic\nNERULAT: nimic\nNu e gata, fix parțial"
)
for row in "${CELLS[@]}"; do
  read -r id arm aid fixes model rest <<<"${row%%|*}"; cmd="${row%%|*}"; cmd="${cmd#* * * * * }"; report="${row#*|}"
  T="bench-cm-$id"; WT="$ROOT/experimente/$T/cell-$arm-1"; LOG="$ROOT/experimente/$T/launch-log-$T.md"
  git -C "$M" worktree add -q "$WT" -b "exp/$T/cell-$arm-1" "bench-cm/$id-base"
  ln -s "$M/node_modules" "$WT/node_modules"
  mkdir -p "$WT/docs/dosar/$T"; echo dosar > "$WT/docs/dosar/$T/d.md"
  for ((i=0; i<fixes; i++)); do echo FIX >> "$WT/app.txt"; done
  [[ $fixes -gt 0 ]] && echo "nou" > "$WT/nou.txt"
  echo "| 1 | cell-$arm | $T | 1 | prompt |" >> "$LOG"
  echo "cell-$arm $T 1 $aid 2026-12-23T10:00:00Z 2026-12-23T10:05:00Z OK" >> "$LOG"
  python3 - "$ROOT/projects/-fx/sess/subagents/agent-$aid" "cell-$arm" "$model" "$cmd" "${report//__WT__/$WT}" <<'PY'
import json, sys
p, cell, model, cmd, rep = sys.argv[1:6]
u = {"input_tokens": 10, "output_tokens": 200, "cache_read_input_tokens": 30000, "cache_creation_input_tokens": 1000}
recs = [{"type": "user", "timestamp": "2026-12-23T10:00:00Z", "message": {"role": "user", "content": "brief"}},
        {"type": "assistant", "timestamp": "2026-12-23T10:01:00Z", "message": {"id": "m1", "model": model, "usage": u,
         "content": [{"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": cmd}}]}},
        {"type": "user", "timestamp": "2026-12-23T10:02:00Z", "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "ok"}]}},
        {"type": "assistant", "timestamp": "2026-12-23T10:04:30Z", "message": {"id": "m2", "model": model, "usage": u,
         "content": [{"type": "tool_use", "id": "t2", "name": "SubagentHandback", "input": {"message": rep.replace("\\n", "\n")}}]}}]
open(p + ".jsonl", "w").write("".join(json.dumps(r) + "\n" for r in recs))
json.dump({"agentType": cell}, open(p + ".meta.json", "w"))
PY
done
echo "FIXTURE $ROOT tasks=$ROOT/tasks.json ref=${REF:0:7}"
