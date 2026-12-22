#!/usr/bin/env python3
"""Generează loturile bench-56 pentru cell-runner-56. Usage: bench56-loturi.py <out_dir>"""
import json, os, sys

H = os.path.expanduser("~")
REPO = f"{H}/workflow/proiecte/agent-governance"
EXP = f"{H}/workflow/experimente"
AGENTS = f"{H}/.claude/agents"
OUT = sys.argv[1] if len(sys.argv) > 1 else f"{REPO}/docs/dosar/bench-56/loturi"

RULES_COMMON = [
    "Coloana task din launch-log = id-ul complet de mai sus; timestamp fără «~»/«(approx)» (RETETE capcana 9).",
    "Durata celulei se ia din jsonl, nu din ceasul runner-ului (RETETE capcana 12); notezi totuși start/end.",
]
S55_BASE = {"A": "7f0a5af6ac77b96b08ad68ac1f59eb3aeebb4528",
            "B": "1bf77175c836089ed50c4690900822d8908fcb4c",
            "C": "35b52cc3b5e70bcc0fd210cec07f26657b997d20"}


def order(cells, runs):
    out = []
    for r in range(1, runs + 1):
        k = (r - 1) % len(cells)
        for c in cells[k:] + cells[:k]:
            out.append((c, r))
    return out


def write(name, task, repo, log, prep, launches, rules):
    for c, _, _ in launches:
        assert os.path.isfile(f"{AGENTS}/{c}.md"), c
    assert len(launches) <= 18
    L = [f"# Lot {name}", "", f"- task: `{task}`", f"- repo: `{repo}`", f"- launch-log: `{log}`",
         f"- total lansări: {len(launches)}", "", "## Pregătire (în ordine)", "", "```bash"]
    L += prep + ["```", "", "## Reguli", ""] + [f"- {r}" for r in RULES_COMMON + rules]
    L += ["", "## Lansări", "", "| # | celulă | task | run | prompt |", "|---|---|---|---|---|"]
    for i, (c, r, p) in enumerate(launches, 1):
        L.append(f"| {i} | {c} | {task} | {r} | {p} |")
    open(f"{OUT}/{name}.md", "w").write("\n".join(L) + "\n")
    return name, len(launches)


def main():
    os.makedirs(OUT, exist_ok=True)
    idx = []
    # haiku
    root = f"{EXP}/bench56-haiku"
    tj = f"{root}/tasks/tasks.json"
    env = 'ARMS_SCRIBE="s55-low s56-low" ARMS_EXPLORER="s55-medium s56-medium"'
    for role, arms in (("scribe", ["s55-low", "s56-low"]), ("explorer-max", ["s55-medium", "s56-medium"])):
        for t in (1, 2, 3):
            tid = f"{role}-T{t}"
            repo = next(x["repo"] for x in json.load(open(tj))["tasks"] if x["id"] == tid)
            ls = []
            for a, r in order(arms, 3):
                if role == "scribe":
                    cd = f"{root}/scribe/{tid}-{a}-{r}"
                    p = f"Lucrezi în directorul {cd}; brief-ul tău e în {cd}/BRIEF.md; citește-l și execută-l. Fără commit."
                else:
                    p = f"Brief-ul tău e în {root}/tasks/{tid}.md; citește-l și execută-l; răspunzi exact cum cere brief-ul."
                ls.append((f"cell-{role}-{a}", r, p))
            prep = [f"cd {REPO} && {env} scripts/bench-haiku/setup.sh {tj} {root} --only {tid}"]
            idx.append(write(f"haiku-{tid}", tid, repo, f"{root}/launch-log-{tid}.md", prep, ls,
                             ["Celulele împart /tmp; nu ștergi nimic din /tmp (RETETE capcana 2)."]))
    # s55
    cells = ["cell-opus55-low", "cell-opus56-low", "cell-sonnet56-medium"]
    for X in "ABC":
        task = f"bench56-{X}"
        prep = [f"cd {REPO} && MAMA={H}/workflow/proiecte/promo-site BASE={S55_BASE[X]} CELLS=\"{' '.join(cells)}\" CHECK=true scripts/cell-setup.sh {task} {r}" for r in (1, 2, 3)]
        ls = [(c, r, f"Lucrezi în directorul {EXP}/{task}/{c}-{r}; brief-ul tău e în {REPO}/docs/dosar/bench-s55/brief-{X}.md; citește-l și execută-l. Fără commit.") for c, r in order(cells, 3)]
        idx.append(write(f"s55-{X}", task, f"{H}/workflow/proiecte/promo-site", f"{EXP}/{task}/launch-log-{task}.md", prep, ls,
                         ["Un proces de fundal lăsat de celulă umflă durata: după fiecare celulă notezi în launch-log dacă `ss -ltnp` arată un server node pornit din worktree (RETETE capcana 3)."]))
    # auditor
    root = f"{EXP}/bench56-auditor"
    cells = ["cell-auditor-o55-medium", "cell-auditor-o56-medium", "cell-auditor-s56-medium"]
    for n in range(1, 13):
        NN = f"{n:02d}"; tid = NN
        lo = order(cells, 3); prep = [f"mkdir -p {root}/cells"]; ls = []
        for c, r in lo:
            cp = f"{root}/cells/{NN}.{c}-{r}"
            prep.append(f"[ -e {cp} ] || cp -r --reflink=auto {root}/items/{NN} {cp}")
            prep.append(f"sed -i 's|{root}/items/{NN}|{cp}|g' {cp}/AUDIT-BRIEF.md {cp}/brief.md {cp}/raport.md")
            ls.append((c, r, f"Brief-ul tău e în {cp}/AUDIT-BRIEF.md; citește-l și execută-l. Doar citire."))
        idx.append(write(f"auditor-{NN}", tid, REPO, f"{root}/launch-log-{tid}.md", prep, ls,
                         ["Nu copiezi rapoartele celulelor; se scot din jsonl după rulare."]))
    # scripter
    root = f"{EXP}/bench56-scripter"
    cells = ["cell-scripter-o55-low-v2", "cell-scripter-o56-low-v2", "cell-scripter-s56-medium-v2"]
    for t in (1, 2, 3):
        T = f"T{t}"; tid = f"scripter-{T}"
        repo = f"{H}/workflow/proiecte/" + ("promo-site" if t == 1 else "blueprint_prezentare")
        prep = [f"cd {REPO} && BENCH_ROOT={root} CELLS=\"{' '.join(cells)}\" scripts/bench-scripter/setup.sh {T} 1-5"]
        ls = [(c, r, f"Director de lucru: {root}/{T}/{c}-{r}. Brief-ul tău e în {REPO}/scripts/bench-scripter/briefs/{T}.md; citește-l și execută-l; portul e în CELL.env. Fără commit.") for c, r in order(cells, 5)]
        idx.append(write(f"scripter-{T}", tid, repo, f"{root}/launch-log-{tid}.md", prep, ls,
                         ["Înainte de fiecare lansare: `P=$(sed -n 's/^PORT=//p' <dir>/CELL.env); ss -ltn | grep -q \":$P \" && echo BUSY` — dacă e BUSY, celula = FAIL fără lansare (RETETE capcana 5).",
                          f"BENCH_ROOT={root} se scrie literal în orice comandă bench-scripter (RETETE capcana 7).",
                          "Celulele împart /tmp (RETETE capcana 2)."]))
    I = ["# Loturi bench-56 — ordine", "", "Fiecare lot se dă lui `cell-runner-56` cu calea fișierului.", "",
         "| # | lot | lansări |", "|---|---|---|"]
    I += [f"| {i} | `{OUT}/{n}.md` | {k} |" for i, (n, k) in enumerate(idx, 1)]
    I.append(f"\nTotal: {sum(k for _, k in idx)} lansări în {len(idx)} loturi.")
    open(f"{OUT}/INDEX.md", "w").write("\n".join(I) + "\n")


main()
