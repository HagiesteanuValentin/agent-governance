#!/usr/bin/env bash
# Usage: test.sh [root] — builds the fixture and runs loturi/collect/summary/anon on it; exit 0 = all expectations met
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; S="$HERE/../../bench-cm"
R="${1:-/tmp/bench-cm-fixture}"
export ARMS_COMPLEX="cm-o55-medium cm-s56-medium" RUNS=1
bash "$HERE/make.sh" "$R" >/dev/null || exit 1
A=(--tasks "$R/tasks.json" --cells-root "$R/experimente" --w "$R/W")
fail=0; chk() { if eval "$2"; then echo "OK   $1"; else echo "FAIL $1"; fail=1; fi; }
python3 "$S/loturi.py" "$R/loturi" "${A[@]}" --agents "$R/agents" --runs 1 > "$R/loturi.out"; chk "loturi exit 0" "[[ $? -eq 0 ]]"
chk "loturi 2 loturi x 2 lansări" "grep -q 'loturi=2 lansări=4' $R/loturi.out"
bash "$S/collect.sh" --dry-run "${A[@]}" --exp "$R/exp" --projects "$R/projects" --agents "$R/agents" > "$R/collect-dry.out"; chk "collect --dry-run exit 0" "[[ $? -eq 0 ]]"
chk "collect --dry-run nu scrie" "[[ ! -d $R/exp/cells ]]"
bash "$S/collect.sh" "${A[@]}" --exp "$R/exp" --projects "$R/projects" --agents "$R/agents" > "$R/collect.out"; chk "collect exit 0" "[[ $? -eq 0 ]]"
bash "$S/collect.sh" "${A[@]}" --exp "$R/exp" --projects "$R/projects" --agents "$R/agents" > "$R/collect2.out"; chk "collect idempotent" "grep -q 'colectate=0' $R/collect2.out"
chk "diff fără node_modules/dosar" "! grep -qE 'node_modules|docs/dosar' $R/exp/cells/*/*/diff.patch"
chk "diff cu fișier nou" "grep -q 'nou.txt' $R/exp/cells/C9/cell-cm-o55-medium-1/diff.patch"
python3 "$S/summary.py" --tasks "$R/tasks.json" --exp "$R/exp" --out "$R/out" > "$R/summary.out"; chk "summary exit 0" "[[ $? -eq 0 ]]"
chk "summary 4 rânduri" "[[ \$(grep -c '^| [CM]9 ' $R/out/summary.md) -eq 4 ]]"
chk "gata_fals s56" "grep -qE '^\| C9 .*cm-s56-medium .*\| 1 \| 1 \|$' $R/out/summary.md"
chk "peek o56-high" "grep -qE '^\| M9 .*cm-o56-high .*\| 0 \| 1 \|$' $R/out/summary.md"
chk "peek pe git show ref" "grep -q 'git show ref' $R/exp/cells/M9/cell-cm-o56-high-1/info.json"
chk "fără peek pe git show HEAD/ramura de bază" "grep -qE '^\| M9 .*cm-o55-high .*\| 0 \| 0 \|$' $R/out/summary.md"
for id in C9 M9; do bash "$S/anon.sh" "$id" --exp "$R/exp" > "$R/anon-$id.out"; chk "anon $id exit 0" "[[ $? -eq 0 ]]"; done
chk "anon fără nume de braț" "! grep -rqE 'o55|o56|s56|opus|sonnet' $R/exp/audit"
chk "mapping în afara audit/<id>" "[[ -f $R/exp/mapping-C9.json && ! -e $R/exp/audit/C9/mapping-C9.json ]]"
chk "anon idempotent" "bash $S/anon.sh C9 --exp $R/exp | grep -q '0 schimbări'"
echo "fixture=$R fail=$fail"; exit $fail
