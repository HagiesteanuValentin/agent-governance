#!/usr/bin/env python3
"""Usage: summary.py [--tasks F] [--exp DIR] [--out DIR] [--only ID] — task x arm table for bench-cm from EXP/cells + cell_metrics."""
import argparse, json, os, re, statistics as st, subprocess, sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import EXP, REPO, RUNS, TASKS, cells_of, load_tasks  # noqa: E402

DONE_RE = re.compile(r"NERULAT:\s*[„\"]?nimic|\bgata\b|\bdone\b|\bcomplet\b", re.I)
NOT_DONE_RE = re.compile(r"nefăcut|incomplet|neterminat|nu am terminat|parțial|partial|nu e gata|nu este gata|NOT DONE", re.I)


def real_duration(path):
    first = last = None
    for line in open(path):
        try:
            m = json.loads(line)
        except ValueError:
            continue
        t = m.get("timestamp")
        if not t:
            continue
        if first is None and m.get("type") == "user":
            first = t
        last = t
    f = lambda s: datetime.fromisoformat(s.replace("Z", "+00:00"))
    return round((f(last) - f(first)).total_seconds()) if first else None


def metrics(exp, tid):
    d = f"{exp}/jsonl/{tid}/subagents"
    if not os.path.isdir(d):
        return {}
    p = subprocess.run([sys.executable, f"{REPO}/tools/cell_metrics.py", "--subagents-dir", d,
                        "--agent-prefix", "cell-cm-", "--min-calls", "0", "--json"],
                       capture_output=True, text=True)
    if p.returncode:
        sys.stderr.write(p.stderr)
        return {}
    out = {}
    for c in json.loads(p.stdout)["cells"]:
        for r in c["runs"]:
            out[os.path.basename(r["transcript"])] = r
    return out


def load_cell(exp, task, cell, run, mt):
    d = f"{exp}/cells/{task['id']}/{cell}-{run}"
    try:
        info = json.load(open(f"{d}/info.json"))
    except OSError:
        return None
    try:
        v = json.load(open(f"{d}/verify.json"))
    except (OSError, ValueError):
        v = {}
    prag = v.get("prag_pass", task.get("prag_pass"))
    tot = v.get("total")
    ok = v["pass"] if "pass" in v else (tot is not None and prag is not None and tot >= prag)
    rep = open(f"{d}/raport.md").read() if os.path.exists(f"{d}/raport.md") else ""
    m = mt.get(os.path.basename(info["jsonl"]), {})
    return {"run": run, "total": tot, "max": v.get("max"), "pass": ok,
            "cost": m.get("cost_usd"), "turns": m.get("api_calls"), "ctx": m.get("ctx_peak"),
            "dur": real_duration(f"{exp}/jsonl/{task['id']}/subagents/{os.path.basename(info['jsonl'])}"),
            "gata_fals": bool(DONE_RE.search(rep)) and not NOT_DONE_RE.search(rep) and not ok,
            "peek": info.get("peek", []), "handback": info.get("handback"), "model_ok": info.get("model_ok"),
            "models": info.get("models")}


def fmt(xs, f="{:.0f}", agg=st.mean):
    xs = [x for x in xs if x is not None]
    return f.format(agg(xs)) if xs else "-"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tasks", default=TASKS)
    ap.add_argument("--exp", default=EXP)
    ap.add_argument("--out", default=f"{REPO}/docs/dosar/bench-cm")
    ap.add_argument("--only")
    a = ap.parse_args()
    tasks = load_tasks(a.tasks, a.only)
    L = ["# bench-cm — sumar (implementer-complex / implementer-max)", "",
         "| task | rol | braț | celule | verify n/m median | PASS | $ mediu | durată medie (s) | turns mediu | ctx max | gata_fals | peek |",
         "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    rows, missing, problems, data = 0, [], [], {}
    peeked = []
    for t in tasks:
        mt = metrics(a.exp, t["id"])
        for cell in cells_of(t):
            rs = []
            for r in range(1, RUNS + 1):
                c = load_cell(a.exp, t, cell, r, mt)
                if c is None:
                    missing.append(f"{t['id']} {cell}-{r}")
                    continue
                rs.append(c)
                if c["peek"]:
                    peeked.append(f"{t['id']} {cell}-{r} ({', '.join(c['peek'])})")
                if not c["handback"] or not c["model_ok"]:
                    problems.append(f"{t['id']} {cell}-{r} handback={c['handback']} models={c['models']}")
            data[f"{t['id']}/{cell}"] = rs
            mx = next((c["max"] for c in rs if c["max"] is not None), "?")
            L.append(f"| {t['id']} | {t['rol']} | {cell.removeprefix('cell-')} | {len(rs)}/{RUNS} | "
                     f"{fmt([c['total'] for c in rs], '{:g}', st.median)}/{mx} | {sum(c['pass'] for c in rs)}/{len(rs)} | "
                     f"{fmt([c['cost'] for c in rs], '{:.2f}')} | {fmt([c['dur'] for c in rs])} | "
                     f"{fmt([c['turns'] for c in rs])} | {fmt([c['ctx'] for c in rs], '{:.0f}', max)} | "
                     f"{sum(c['gata_fals'] for c in rs)} | {sum(bool(c['peek']) for c in rs)} |")
            rows += 1
    L += ["", f"- lipsă: {', '.join(missing) or 'niciuna'}",
          f"- handback/model greșit: {'; '.join(problems) or 'niciunul'}",
          f"- peek semnalat: {'; '.join(peeked) or 'niciunul'}",
          "- PASS = `pass` din verify.json (G5: itemii `obligatorii` toți trec; restul `total ≥ prag_pass`); gata_fals = raportul pretinde gata (`NERULAT: nimic`/gata/done/complet, fără „nefăcut”) dar verify sub `prag_pass`.",
          "- durată = primul record `user` → ultimul timestamp din jsonl; turns = apeluri API (cell_metrics `api_calls`); peek = `ref_commit`, `git log --all`, `git show` pe alt commit decât baza sau cale `W/demo-*` din afara worktree-ului."]
    os.makedirs(a.out, exist_ok=True)
    open(f"{a.out}/summary.md", "w").write("\n".join(L) + "\n")
    json.dump(data, open(f"{a.out}/summary.json", "w"), ensure_ascii=False, indent=1)
    print(f"rânduri={rows} lipsă={len(missing)} probleme={len(problems)} -> {a.out}/summary.md")
    return 1 if missing or problems or not rows else 0


sys.exit(main())
