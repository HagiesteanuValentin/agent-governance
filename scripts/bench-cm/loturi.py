#!/usr/bin/env python3
"""Writes bench-cm lots for cell-runner-cm. Usage: loturi.py [out_dir] [--tasks F] [--only ID] [--dry-run] [--agents DIR] [--cells-root DIR]"""
import argparse, os, shlex, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (CELLS_ROOT, H, REPO, RUNS, TASKS, W, abspath, cells_of, launch_log,  # noqa: E402
                    load_tasks, mama_of, task_name, worktree)

EXPECTED = {"complex": 9, "max": 6}
RULES_COMMON = [
    "Coloana task din launch-log = id-ul complet de mai sus; timestamp fără «~»/«(approx)» (RETETE capcana 9).",
    "Durata celulei se ia din jsonl, nu din ceasul runner-ului (RETETE capcana 12); notezi totuși start/end.",
]


def order(cells, runs):
    out = []
    for r in range(1, runs + 1):
        k = (r - 1) % len(cells)
        for c in cells[k:] + cells[:k]:
            out.append((c, r))
    return out


def lot(task, a):
    name, cells = task_name(task), cells_of(task)
    port = task["port"]
    env = (f"MAMA={shlex.quote(mama_of(task, a.w))} BASE={shlex.quote(task['base'])} "
           f"CELLS=\"{' '.join(cells)}\" CHECK={shlex.quote(task.get('check') or 'true')}")
    dosar = abspath(task.get("dosar") or "")
    brief = abspath(task["brief"])
    prep = []
    for r in range(1, a.runs + 1):
        prep.append(f"cd {REPO} && {env} scripts/cell-setup.sh {name} {r}"
                    + (f" --dosar {shlex.quote(dosar)}" if dosar else ""))
        prep.append(f"cd {REPO} && CELLS=\"{' '.join(cells)}\" scripts/cell-brief.sh {name} {r} {shlex.quote(brief)}")
    bname = os.path.basename(brief).removesuffix(".md").removesuffix(".template")
    launches = []
    for c, r in order(cells, a.runs):
        wt = worktree(task, c, r, a.cells_root)
        bf = f"{REPO}/metrics-local/experiments/{name}/input/{bname}.{c}-{r}.md"
        launches.append((c, r, f"Lucrezi în directorul {wt}; brief-ul tău e în {bf}; citește-l și execută-l. Fără commit."))
    rules = [
        "Următoarea celulă se lansează doar după `SubagentHandback` al celei precedente (rezultatul lansării a sosit).",
        f"Înainte de fiecare lansare: `ss -ltn | grep -q ':{port} '` — cât timp portul {port} e ocupat, aștepți cu `sleep 10` în prim-plan; după 5 minute ocupat notezi `BUSY {port}` în launch-log și închizi procesul node pornit din worktree-ul celulei precedente.",
        "Un proces de fundal lăsat de celulă umflă durata: după fiecare celulă notezi în launch-log dacă `ss -ltnp` arată un server node pornit din worktree (RETETE capcana 3).",
    ]
    return name, mama_of(task, a.w), launch_log(task, a.cells_root), prep, launches, RULES_COMMON + rules


def render(name, task, repo, log, prep, launches, rules):
    L = [f"# Lot {name}", "", f"- task: `{task}`", f"- repo: `{repo}`", f"- launch-log: `{log}`",
         f"- total lansări: {len(launches)}", "", "## Pregătire (în ordine)", "", "```bash"]
    L += prep + ["```", "", "## Reguli", ""] + [f"- {r}" for r in rules]
    L += ["", "## Lansări", "", "| # | celulă | task | run | prompt |", "|---|---|---|---|---|"]
    for i, (c, r, p) in enumerate(launches, 1):
        L.append(f"| {i} | {c} | {task} | {r} | {p} |")
    return "\n".join(L) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out_dir", nargs="?", default=f"{REPO}/docs/dosar/bench-cm/loturi")
    ap.add_argument("--tasks", default=TASKS)
    ap.add_argument("--only")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--agents", default=f"{H}/.claude/agents")
    ap.add_argument("--cells-root", default=CELLS_ROOT)
    ap.add_argument("--w", default=W)
    ap.add_argument("--runs", type=int, default=RUNS)
    a = ap.parse_args()
    tasks = load_tasks(a.tasks, a.only)
    bad, idx = [], []
    for t in tasks:
        name, repo, log, prep, launches, rules = lot(t, a)
        exp = EXPECTED[t["rol"]] if a.runs == 3 else len(cells_of(t)) * a.runs
        missing = sorted({c for c, _, _ in launches if not os.path.isfile(f"{a.agents}/{c}.md")})
        if len(launches) != exp or len(launches) > 18:
            bad.append(f"{t['id']}: {len(launches)} lansări, aștept {exp}")
        if missing:
            bad.append(f"{t['id']}: agenți lipsă {' '.join(missing)}")
        print(f"{t['id']} {t['rol']} lansări={len(launches)} așteptat={exp} -> {a.out_dir}/{name}.md")
        idx.append((name, len(launches)))
        if not a.dry_run:
            os.makedirs(a.out_dir, exist_ok=True)
            open(f"{a.out_dir}/{name}.md", "w").write(render(name, name, repo, log, prep, launches, rules))
    if not a.dry_run and not a.only:
        I = ["# Loturi bench-cm — ordine", "", "Fiecare lot se dă lui `cell-runner-cm` cu calea fișierului.", "",
             "| # | lot | lansări |", "|---|---|---|"]
        I += [f"| {i} | `{a.out_dir}/{n}.md` | {k} |" for i, (n, k) in enumerate(idx, 1)]
        I.append(f"\nTotal: {sum(k for _, k in idx)} lansări în {len(idx)} loturi.")
        open(f"{a.out_dir}/INDEX.md", "w").write("\n".join(I) + "\n")
    print(f"loturi={len(idx)} lansări={sum(k for _, k in idx)}" + (" (dry-run)" if a.dry_run else ""))
    for b in bad:
        print("EROARE", b, file=sys.stderr)
    return 1 if bad or not idx else 0


sys.exit(main())
