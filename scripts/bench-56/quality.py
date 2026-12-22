#!/usr/bin/env python3
"""De-anonymize bench-56 blind audit scores into a quality section at the end of each summary.md."""
import argparse, json, re, statistics, sys
from pathlib import Path

HEAD = "## Calitate (audit orb, de-anonimizat)"
AUD = {"a": "auditor Opus 5.5", "b": "auditor-sonnet55"}


def md_rows(path):
    rows = []
    for line in path.read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if line.startswith("|") and cells and not set(cells[0]) <= set("-") and cells[0] not in ("run", "lit"):
            rows.append(cells)
    return rows


def med(xs):
    return f"{statistics.median(xs):g}" if xs else "-"


def s55(dos, exp, problems):
    mp = {}
    for line in (exp / "bench56-s55-mapping.md").read_text().splitlines():
        m = re.match(r"(run-\d+) (\w) (\S+) (\d+)", line)
        if m:
            mp[m[1]] = (m[2], m[3])
    out, n = {}, 0
    for f in sorted((dos / "s55/scores").glob("*.md")):
        task, aud = f.stem.split(".")
        for r in md_rows(f):
            if r[0] not in mp or mp[r[0]][0] != task:
                problems.append(f"s55 {f.name} {r[0]} nelegat"); continue
            d = out.setdefault((task, mp[r[0]][1], aud), {"s": [], "f": 0, "n": 0})
            d["s"].append(float(r[1])); d["f"] += r[-1] == "da"; d["n"] += 1; n += 1
    lines = ["| task | braț | aud | n | mediană scor 1–5 | „gata” fals |", "|---|---|---|---|---|---|"]
    for (t, a, au), d in sorted(out.items()):
        lines.append(f"| {t} | {a} | {au} | {d['n']} | {med(d['s'])} | {d['f']} |")
    lines.append("")
    lines.append("Notă: la C ambii auditori au dat același rând (diff unic, copiat la toate 9 rulările) — C nu discriminează între brațe.")
    return n, lines


def mapping(path, problems, tag):
    if not path.exists():
        problems.append(f"{tag}: mapping lipsă {path.name}"); return {}
    return json.loads(path.read_text())


def scripter(dos, exp, problems):
    out, n = {}, 0
    for f in sorted((dos / "scripter/scores").glob("*.md")):
        task, aud = f.stem.split(".")
        mp = mapping(exp / f"bench56-scripter/audit-mapping-{task}.json", problems, "scripter")
        for r in md_rows(f):
            if r[0] not in mp:
                problems.append(f"scripter {f.name} {r[0]} nelegat"); continue
            d = out.setdefault((task, mp[r[0]]["arm"], aud), {"c": [], "i": 0, "n": 0})
            d["c"].append(float(r[1])); d["i"] += r[-1] == "da"; d["n"] += 1; n += 1
    lines = ["| task | braț | aud | n | mediană corect | inacceptabil |", "|---|---|---|---|---|---|"]
    for (t, a, au), d in sorted(out.items()):
        lines.append(f"| {t} | {a} | {au} | {d['n']} | {med(d['c'])} | {d['i']} |")
    return n, lines


def haiku(dos, exp, problems):
    out, n = {}, 0
    for f in sorted((dos / "haiku/scores").glob("*.json")):
        task, aud = f.stem.rsplit(".", 1)
        role = task.rsplit("-", 1)[0]
        mp = mapping(exp / f"bench56-haiku/audit-mapping-{role}-{task}.json", problems, "haiku")
        for lit, v in json.loads(f.read_text())["letters"].items():
            if lit not in mp:
                problems.append(f"haiku {f.name} {lit} nelegat"); continue
            d = out.setdefault((task, mp[lit]["arm"], aud), {"c": [], "i": 0, "ff": [], "n": 0})
            d["c"].append(float(v["corect"])); d["i"] += v.get("verdict") != "acceptabil"
            if "false_facts" in v:
                d["ff"].append(float(v["false_facts"]))
            d["n"] += 1; n += 1
    lines = ["| task | braț | aud | n | mediană corect | inacceptabil | mediană false_facts |", "|---|---|---|---|---|---|---|"]
    for (t, a, au), d in sorted(out.items()):
        lines.append(f"| {t} | {a} | {au} | {d['n']} | {med(d['c'])} | {d['i']} | {med(d['ff'])} |")
    return n, lines


def write(summary, lines, dry):
    text = summary.read_text()
    i = text.find(HEAD)
    if i >= 0:
        text = text[:i].rstrip("\n") + "\n"
    body = [HEAD, "", "aud: " + ", ".join(f"{k} = {v}" for k, v in AUD.items()) + ".", ""] + lines
    new = text.rstrip("\n") + "\n\n" + "\n".join(body) + "\n"
    if not dry:
        summary.write_text(new)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=str(Path(__file__).resolve().parents[2]))
    ap.add_argument("--exp", default="/home/vali/workflow/experimente")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    dos, exp = Path(a.repo) / "docs/dosar/bench-56", Path(a.exp)
    problems, rc = [], 0
    for name, fn, want in (("s55", s55, 54), ("scripter", scripter, 90), ("haiku", haiku, 72)):
        n, lines = fn(dos, exp, problems)
        print(f"{name}: legate {n}/{want}")
        print("\n".join(lines))
        rc |= n != want
        write(dos / name / "summary.md", lines, a.dry_run)
    for p in problems:
        print("PROBLEMĂ:", p)
    sys.exit(1 if rc or problems else 0)


if __name__ == "__main__":
    main()
