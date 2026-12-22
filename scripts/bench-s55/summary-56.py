#!/usr/bin/env python3
"""Usage: summary-56.py <EXP> <out-dir> — builds summary.md for bench56 s55 (A/B/C x 3 arms x 3 runs)."""
import json, re, sys, statistics as st
from datetime import datetime

EXP, OUT = sys.argv[1], sys.argv[2]
EXPECTED = {"cell-opus55-low": "claude-opus-5-5", "cell-opus56-low": "claude-opus-5-6",
            "cell-sonnet56-medium": "claude-sonnet-5-6"}


def ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def real_duration(path):
    first = last = None
    for line in open(path):
        m = json.loads(line)
        t = m.get("timestamp")
        if not t:
            continue
        if first is None and m.get("type") == "user":
            first = t
        last = t
    return round((ts(last) - ts(first)).total_seconds()) if first else None


rows = {}
for line in open(f"{EXP}/bench56-s55-mapping.md"):
    p = line.split()
    if p and p[0].startswith("run-"):
        verify = open(f"{EXP}/bench56-diffs/{p[0]}.verify").read()
        tot = re.search(r"TOTAL (\d+)/(\d+)", verify)
        rows[p[4]] = {"nn": p[0], "task": p[1], "cell": p[2], "run": p[3],
                      "build": "npm run build exit 0" in verify,
                      "checks": f"{tot.group(1)}/{tot.group(2)}" if tot else "?",
                      "pass": bool(tot) and tot.group(1) == tot.group(2) and verify.rstrip().endswith("exit 0")}

missing, mismatch = [], []
for T in "ABC":
    for c in json.load(open(f"{OUT}/{T}/cells.json"))["cells"]:
        for r in c["runs"]:
            aid = re.search(r"agent-(\w+)\.jsonl", r["transcript"]).group(1)
            row = rows.get(aid)
            if not row:
                continue
            row.update(cost=r["cost_usd"], out=r["output_tokens"], peak=r["ctx_peak"],
                       dur=real_duration(r["transcript"]), models=r["models"])
            if r["models"] != [EXPECTED[row["cell"]]]:
                mismatch.append(f"{row['nn']} {row['cell']} {r['models']}")
for aid, row in rows.items():
    if "cost" not in row:
        missing.append(f"{row['nn']} {row['task']} {row['cell']}-{row['run']} {aid}")

L = ["# bench-56 s55 — sumar (implementer, taskuri A/B/C)", "",
     f"Celule găsite: {sum('cost' in r for r in rows.values())}/27. Durata = primul mesaj `user` → ultimul timestamp din jsonl (nu din launch-log, nu `duration_s` din cell_metrics, care pornește de la atașamente moștenite).", "",
     "## Braț × task (medii pe 3 rulări)", "",
     "| braț | task | verify PASS | $ mediu | durată medie (s) | out tok mediu | ctx peak mediu |",
     "| --- | --- | --- | --- | --- | --- | --- |"]
for cell in EXPECTED:
    for T in "ABC":
        rs = [r for r in rows.values() if r["cell"] == cell and r["task"] == T and "cost" in r]
        if not rs:
            L.append(f"| {cell} | {T} | 0/3 | - | - | - | - |"); continue
        L.append(f"| {cell} | {T} | {sum(r['pass'] for r in rs)}/{len(rs)} | "
                 f"{st.mean(r['cost'] for r in rs):.4f} | {st.mean(r['dur'] for r in rs):.0f} | "
                 f"{st.mean(r['out'] for r in rs):.0f} | {st.mean(r['peak'] for r in rs):.0f} |")
L += ["", "## Per rulare", "", "| run-NN | task | braț | r | build | checks | $ | durată (s) | out tok | model |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
for r in sorted(rows.values(), key=lambda r: (r["task"], r["cell"], r["run"])):
    L.append(f"| {r['nn']} | {r['task']} | {r['cell']} | {r['run']} | {'ok' if r['build'] else 'FAIL'} | {r['checks']} | "
             f"{r.get('cost', '-')} | {r.get('dur', '-')} | {r.get('out', '-')} | {','.join(r.get('models', []))} |")
L += ["", "## Lipsă / MODEL_MISMATCH", "", f"- lipsă: {', '.join(missing) or 'niciuna'}",
      f"- MODEL_MISMATCH: {', '.join(mismatch) or 'niciunul'}", "",
      "Diff-uri + verify: `EXP/bench56-diffs/run-NN.{diff,verify}`; audit anonim: `EXP/bench56-audit-s55/run-NN/`; mapping: `EXP/bench56-s55-mapping.md`."]
open(f"{OUT}/summary.md", "w").write("\n".join(L) + "\n")
print(f"found={sum('cost' in r for r in rows.values())} missing={len(missing)} mismatch={len(mismatch)}")
