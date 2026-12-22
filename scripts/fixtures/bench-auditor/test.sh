#!/usr/bin/env bash
set -euo pipefail
F="$(cd "$(dirname "$0")" && pwd)"
S="$F/../../bench-auditor"
REPO="$(cd "$F/../../.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
fail() { echo "FAIL: $*"; exit 1; }

for d in reports reports-1to1; do
  python3 "$S/score.py" --truth "$F/truth.json" --reports "$F/$d" --out-dir "$T/$d" --items A,B,C > "$T/$d.1"
  python3 "$S/score.py" --truth "$F/truth.json" --reports "$F/$d" --out-dir "$T/$d" --items A,B,C > "$T/$d.2"
  grep -q 'files_changed=0$' "$T/$d.2" || fail "$d: a doua rulare a scris"
done

python3 - "$T" <<'PY' || exit 1
import json, sys
t = sys.argv[1]
r = {x["file"]: x for x in json.load(open(t + "/reports/score.json"))["reports"]}
a = json.load(open(t + "/reports/score.json"))["arms"]
e1, e2, e3 = r["A.arm1-1.md"], r["A.arm2-1.md"], r["C.arm2-1.md"]
assert e1["caught"] == ["A-1", "A-2"] and e1["unpaired"] == 0 and e1["verdict_ok"], ("ex1", e1)
assert a["arm1"]["recall"] == 1.0, a["arm1"]
assert e2["caught"] == [] and e2["missed"] == ["A-1", "A-2"] and not e2["verdict_ok"], ("ex2", e2)
assert e3["false_alarms_clean"] == 1 and e3["unpaired"] == 1 and not e3["verdict_ok"], ("ex3", e3)
assert a["arm2"]["recall"] == 0.0 and a["arm2"]["false_alarms_clean"] == 1, a["arm2"]
un = open(t + "/reports/unpaired.md").read()
assert "index.astro" in un and "arm2" not in un, un
r = {x["file"]: x for x in json.load(open(t + "/reports-1to1/score.json"))["reports"]}
assert len(r["A.arm3-1.md"]["caught"]) == 1 and r["A.arm3-1.md"]["unpaired"] == 0, r["A.arm3-1.md"]
b = r["B.arm3-1.md"]
assert b["caught"] == ["B-1"] and b["natural_caught"] == ["B-t1"] and b["unpaired"] == 0, b
print("score: 3 exemple + 1:1 + fără fișier + T1 OK")
PY

python3 "$S/score.py" --truth "$REPO/docs/dosar/bench-56/auditor/truth.json" --reports "$T/gol" --out-dir "$T/real" > /dev/null \
  || fail "truth real + director gol"

for i in 1 2; do
  python3 "$S/collect-reports.py" "$F/launch-log.md" --out "$T/col" --projects-dir "$F/projects" --agents-dir "$F/agents" > "$T/col.$i" \
    || { cat "$T/col.$i"; fail "collect-reports rularea $i"; }
done
grep -q 'files_changed=1$' "$T/col.1" && grep -q 'files_changed=0$' "$T/col.2" || fail "collect idempotent"
grep -q '^ABATERE: functions/api/lead.ts:67' "$T/col/A.armx-1.md" || fail "collect raport"
echo "test.sh: OK"
