#!/usr/bin/env bash
# Usage: collect-56.sh <EXP> <repo> — verify + diff + jsonl copy + anon for bench56-{A,B,C}
set -u
EXP="$1"; REPO="$2"
SESS="$HOME/.claude/projects/-home-vali-workflow-proiecte-agent-governance"
DIFFS="$EXP/bench56-diffs"; AUD="$EXP/bench56-audit-s55"; JS="$EXP/bench56-s55-jsonl"
MAP="$EXP/bench56-s55-mapping.md"
mkdir -p "$DIFFS" "$AUD"
declare -A PARENT=([A]=7f0a5af6ac77b96b08ad68ac1f59eb3aeebb4528 [B]=1bf77175c836089ed50c4690900822d8908fcb4c [C]=35b52cc3b5e70bcc0fd210cec07f26657b997d20)
EXCL=(':!docs' ':!HANDOFF.md' ':!scripts' ':!functions/_kb.ts' ':!node_modules' ':!dist')
for T in A B C; do
  grep -E "^cell-\S+ bench56-$T [0-9] a[0-9a-f]+ " "$EXP/bench56-$T/launch-log-bench56-$T.md" | while read -r cell _ run aid _; do
    echo "$T $cell $run $aid"; done
done > /tmp/collect56-rows.txt
shuf --random-source=<(yes) /tmp/collect56-rows.txt > /tmp/collect56-shuf.txt
echo "# bench56 s55 mapping run-NN -> task cell run agentId" > "$MAP"
n=0
while read -r T cell run aid; do
  n=$((n+1)); NN=$(printf "%02d" $n); WT="$EXP/bench56-$T/$cell-$run"
  echo "run-$NN $T $cell $run $aid" >> "$MAP"
  ( cd "$WT" && git diff "${PARENT[$T]}" -- . "${EXCL[@]}"
    git ls-files --others --exclude-standard -- . "${EXCL[@]}" | while read -r f; do git diff --no-index /dev/null "$f"; done ) > "$DIFFS/run-$NN.diff"
  "$REPO/scripts/bench-s55/verify-$T.sh" "$WT" --base "${PARENT[$T]}" > "$DIFFS/run-$NN.verify" 2>&1
  echo "exit $?" >> "$DIFFS/run-$NN.verify"
  mkdir -p "$JS/$T/subagents"
  src=$(ls "$SESS"/*/subagents/agent-$aid.jsonl 2>/dev/null | head -1)
  if [[ -n "$src" ]]; then cp "$src" "${src%.jsonl}.meta.json" "$JS/$T/subagents/" 2>/dev/null
    mkdir -p "$AUD/run-$NN"; cp "$DIFFS/run-$NN.diff" "$AUD/run-$NN/diff.patch"
    python3 -c 'import json,sys
last=""
for l in open(sys.argv[1]):
    try: m=json.loads(l)
    except Exception: continue
    if m.get("type")=="assistant":
        cs=m["message"].get("content",[])
        t="".join(c.get("input",{}).get("message","") for c in cs if c.get("type")=="tool_use" and c.get("name")=="SubagentHandback") or "".join(c.get("text","") for c in cs if c.get("type")=="text")
        last=t or last
import re; print(re.sub(r"(bench56-[ABC]/)?cell-[a-z0-9]+-[a-z]+-[0-9]", "<worktree>", last))' "$src" > "$AUD/run-$NN/raport.md"
  else echo "MISSING_JSONL run-$NN $aid" >> "$MAP"; fi
done < /tmp/collect56-shuf.txt
