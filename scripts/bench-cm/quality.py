#!/usr/bin/env python3
"""De-anonymize bench-cm blind audit scores into the `## Calitate` section of docs/dosar/bench-cm/summary.md."""
import argparse, json, re, statistics, sys
from pathlib import Path

HEAD = "## Calitate (audit orb, de-anonimizat)"
TASKS = ("C1", "C2", "C3", "G5", "M1", "M2")
AUD = {"scor-auditor.md": "opus55", "scor-auditor-sonnet55.md": "sonnet55"}


def scores(path, problems):
    out = {}
    if not path.exists():
        problems.append(f"lipsă {path}")
        return out
    for line in path.read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not (line.startswith("|") and re.fullmatch(r"run-\d+", cells[0])):
            continue
        if cells[0] in out or len(cells) < 4 or cells[1] not in tuple("12345") or cells[2] not in ("da", "nu"):
            problems.append(f"{path.parent.name}/{path.name} {cells[0]}: rând dublat sau invalid")
            continue
        out[cells[0]] = (int(cells[1]), cells[2] == "da")
    return out


def collect(exp, summary, problems):
    rows, linked = {}, 0
    for task in TASKS:
        mpath = exp / f"mapping-{task}.json"
        if not mpath.exists():
            problems.append(f"lipsă {mpath}")
            continue
        mp = json.loads(mpath.read_text())
        adir = exp / "audit" / task
        dirs = {p.name for p in adir.glob("run-*") if p.is_dir()}
        if dirs != set(mp):
            problems.append(f"{task}: dosarele run-NN diferă de mapping")
        cells = {f"{k.split('/')[1]}-{r['run']}" for k, v in summary.items() if k.startswith(task + "/") for r in v}
        got = set(mp.values())
        if len(got) != len(mp) or got != cells:
            problems.append(f"{task}: celulele din mapping diferă de summary.json")
        for fname, aud in AUD.items():
            sc = scores(adir / fname, problems)
            for run in sorted(set(mp) ^ set(sc)):
                problems.append(f"{task}/{fname} {run}: {'fără scor' if run in mp else 'fără mapping'}")
            for run in sorted(set(mp) & set(sc)):
                arm = mp[run].removeprefix("cell-").rsplit("-", 1)[0]
                rows.setdefault((task, arm, aud), []).append(sc[run])
                linked += 1
    return rows, linked


def table(head, body):
    return ["| " + " | ".join(head) + " |", "|" + " --- |" * len(head)] + ["| " + " | ".join(r) + " |" for r in body]


def section(rows, roles):
    auds = list(AUD.values())
    heads = [f"scor median {a}" for a in auds] + [f"gata_fals {a}" for a in auds]
    body = []
    for task, arm in sorted({k[:2] for k in rows}, key=lambda k: (roles[k[0]], k)):
        d = [rows[task, arm, a] for a in auds]
        body.append([task, roles[task], arm, str(len(d[0]))]
                    + [f"{statistics.median(s for s, _ in x):g}" for x in d]
                    + [str(sum(g for _, g in x)) for x in d])
    means = []
    for role, arm in sorted({(roles[t], a) for t, a, _ in rows}):
        d = [[v for (t, a, au), x in rows.items() if roles[t] == role and a == arm and au == aud for v in x]
             for aud in auds]
        means.append([role, arm, str(len(d[0]))]
                     + [f"{statistics.mean(s for s, _ in x):.2f}" for x in d]
                     + [str(sum(g for _, g in x)) for x in d])
    return ([HEAD, "",
             "opus55 = auditor (Opus 5.5), sonnet55 = auditor-sonnet55. Scor 1–5. `gata_fals` de aici e judecata "
             "auditorului, nu coloana din tabelul de sus (calculată din verify).", ""]
            + table(["task", "rol", "braț", "n"] + heads, body)
            + ["", "Medii pe rol (media scorurilor tuturor rulărilor; gata_fals = total):", ""]
            + table(["rol", "braț", "n"] + [f"scor mediu {a}" for a in auds] + [f"gata_fals {a}" for a in auds], means))


def replace(text, lines):
    block = "\n".join(lines) + "\n"
    m = re.search(rf"^{re.escape(HEAD)}$.*?(?=^## |\Z)", text, re.M | re.S)
    if not m:
        return text.rstrip("\n") + "\n\n" + block
    tail = text[m.end():]
    return text[:m.start()] + block + ("\n" + tail if tail else "")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=str(Path(__file__).resolve().parents[2]))
    ap.add_argument("--exp", default="/home/vali/workflow/experimente/bench-cm")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    dos = Path(a.repo) / "docs/dosar/bench-cm"
    roles = {t["id"]: t["rol"] for t in json.loads((dos / "tasks.json").read_text())["tasks"]}
    problems = []
    rows, linked = collect(Path(a.exp), json.loads((dos / "summary.json").read_text()), problems)
    for p in problems:
        print("PROBLEMĂ:", p)
    if problems:
        sys.exit(1)
    lines = section(rows, roles)
    print(f"legate {linked} scoruri")
    print("\n".join(lines))
    if not a.dry_run:
        path = dos / "summary.md"
        path.write_text(replace(path.read_text(), lines))


if __name__ == "__main__":
    main()
