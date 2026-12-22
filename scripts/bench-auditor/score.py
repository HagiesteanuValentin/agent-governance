#!/usr/bin/env python3
"""Usage: score.py --truth truth.json --reports DIR --out-dir DIR [--items 01,02,..] [--line-tol 5] [--only FILE] [--dry-run]"""
import argparse
import hashlib
import json
import os
import re
import sys
import unicodedata

NAME_RE = re.compile(r"^(?P<item>[^.]+)\.(?P<arm>.+)-(?P<run>\d+)\.md$")
ROW_RE = re.compile(r"^[\s>*\-`|]*ABATERE:\s*(.*)$")
VERDICT_RE = re.compile(r"^[\s>*\-`|]*(?:VERDICT:\s*)?(OK|ABATERI\s*\((\d+)\))(?![\w])")


def norm(s):
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).lower()


def read_report(path):
    verdict, n, rows = None, None, []
    for ln in open(path, encoding="utf-8"):
        m = ROW_RE.match(ln)
        if m:
            rows.append(m.group(1).strip().strip("`").strip())
            continue
        v = VERDICT_RE.match(ln.strip().upper() if verdict is None else "")
        if v and verdict is None:
            verdict = "OK" if v.group(1) == "OK" else "ABATERI"
            n = 0 if verdict == "OK" else int(v.group(2))
    return verdict, n, rows


def row_hits(row, dev, tol):
    r = norm(row)
    kw = any(norm(k) and norm(k) in r for k in dev.get("keywords") or [])
    f = dev.get("file")
    if not f:
        return kw
    base = norm(os.path.basename(f))
    if base not in r:
        return False
    if kw:
        return True
    pat = re.escape(base) + r"(?::|,?\s*(?:linia|line|l\.)\s*)(\d+)(?:\s*[-\u2013]\s*(\d+))?"
    for m in re.finditer(pat, r):
        lo = int(m.group(1)); hi = int(m.group(2) or lo)
        if lo - tol <= dev["line"] <= hi + tol:
            return True
    return False


def match(rows, devs, tol):
    # 🔴 un rând prinde cel mult o abatere — DECIZII «bench-56 auditor: punctaj 1:1»
    adj = [[j for j, d in enumerate(devs) if row_hits(r, d, tol)] for r in rows]
    owner = {}

    def aug(i, seen):
        for j in adj[i]:
            if j in seen:
                continue
            seen.add(j)
            if j not in owner or aug(owner[j], seen):
                owner[j] = i
                return True
        return False

    for i in range(len(rows)):
        aug(i, set())
    return {i: j for j, i in owner.items()}


def write_if_changed(path, text, dry):
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
    if old == text:
        return 0
    if not dry:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
    return 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--truth", required=True)
    ap.add_argument("--reports", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--items", help="universul de itemi; implicit truth + truth-meta.json sources + rapoarte")
    ap.add_argument("--line-tol", type=int, default=5)
    ap.add_argument("--only")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    truth = json.load(open(a.truth, encoding="utf-8"))
    by_item = {}
    for d in truth:
        by_item.setdefault(str(d["item"]), []).append(d)
    files = sorted(f for f in os.listdir(a.reports) if f.endswith(".md")) if os.path.isdir(a.reports) else []
    if a.only:
        files = [f for f in files if f == os.path.basename(a.only)]
    items = set(by_item)
    if a.items:
        items = set(a.items.split(","))
    else:
        meta = os.path.join(os.path.dirname(os.path.abspath(a.truth)), "truth-meta.json")
        if os.path.exists(meta):
            items |= set((json.load(open(meta, encoding="utf-8")).get("sources") or {}).keys())
    problems, reports, unpaired = [], [], []
    for f in files:
        m = NAME_RE.match(f)
        if not m:
            problems.append("BAD_NAME %s" % f); continue
        item, arm, run = m.group("item"), m.group("arm"), int(m.group("run"))
        if not a.items:
            items.add(item)
        elif item not in items:
            problems.append("UNKNOWN_ITEM %s" % f)
        devs = by_item.get(item, [])
        verdict, n, rows = read_report(os.path.join(a.reports, f))
        if verdict is None:
            problems.append("NO_VERDICT %s" % f)
        pairs = match(rows, devs, a.line_tol)
        caught = sorted(devs[j]["id"] for j in pairs.values())
        planted = [d["id"] for d in devs if d.get("plantat", True)]
        natural = [d["id"] for d in devs if not d.get("plantat", True)]
        expected = "ABATERI" if devs else "OK"
        rid = hashlib.sha256(f.encode()).hexdigest()[:8]
        free = [rows[i] for i in range(len(rows)) if i not in pairs]
        unpaired += [{"id": rid, "item": item, "row": r} for r in free]
        reports.append({
            "file": f, "item": item, "arm": arm, "run": run, "anon": rid, "clean": not devs,
            "verdict": verdict, "verdict_n": n, "verdict_expected": expected,
            "verdict_ok": verdict == expected, "rows": len(rows),
            "caught": [c for c in caught if c in planted], "missed": [p for p in planted if p not in caught],
            "natural_caught": [c for c in caught if c in natural], "natural_total": len(natural),
            "planted": len(planted), "unpaired": len(free),
            "false_alarms_clean": max(len(rows), n or 0) if not devs else 0,
        })
    arms = {}
    for r in reports:
        g = arms.setdefault(r["arm"], {"reports": 0, "planted": 0, "caught": 0, "natural_total": 0,
                                       "natural_caught": 0, "false_alarms_clean": 0, "clean_reports": 0,
                                       "verdict_ok": 0, "unpaired": 0, "_v": {}})
        g["reports"] += 1
        g["planted"] += r["planted"]; g["caught"] += len(r["caught"])
        g["natural_total"] += r["natural_total"]; g["natural_caught"] += len(r["natural_caught"])
        g["false_alarms_clean"] += r["false_alarms_clean"]; g["clean_reports"] += r["clean"]
        g["verdict_ok"] += r["verdict_ok"]; g["unpaired"] += r["unpaired"]
        g["_v"].setdefault(r["item"], []).append("%s(%s)" % (r["verdict"], r["verdict_n"]))
    for g in arms.values():
        v = g.pop("_v")
        g["recall"] = round(g["caught"] / g["planted"], 3) if g["planted"] else None
        g["items_stable"] = sum(1 for xs in v.values() if len(xs) >= 2 and len(set(xs)) == 1)
        g["items_with_runs"] = sum(1 for xs in v.values() if len(xs) >= 2)
    out = {"items": sorted(items), "line_tol": a.line_tol, "arms": dict(sorted(arms.items())),
           "reports": reports, "problems": problems}
    md = ["| braț | rapoarte | recall | prinse/plantate | T1 prinse | alarme false (curați) | verdict corect | verdict identic pe rulări | fără pereche |",
          "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for arm, g in out["arms"].items():
        md.append("| %s | %d | %s | %d/%d | %d/%d | %d (%d rapoarte) | %d/%d | %d/%d | %d |" % (
            arm, g["reports"], g["recall"], g["caught"], g["planted"], g["natural_caught"], g["natural_total"],
            g["false_alarms_clean"], g["clean_reports"], g["verdict_ok"], g["reports"],
            g["items_stable"], g["items_with_runs"], g["unpaired"]))
    un = ["| id | item | rând | clasare (alarmă falsă / reală) |", "| --- | --- | --- | --- |"]
    un += ["| %s | %s | %s | |" % (u["id"], u["item"], u["row"].replace("|", "/"))
           for u in sorted(unpaired, key=lambda u: (u["item"], u["id"], u["row"]))]
    if not a.dry_run:
        os.makedirs(a.out_dir, exist_ok=True)
    changed = write_if_changed(os.path.join(a.out_dir, "score.json"),
                               json.dumps(out, indent=1, ensure_ascii=False) + "\n", a.dry_run)
    changed += write_if_changed(os.path.join(a.out_dir, "score.md"), "\n".join(md) + "\n", a.dry_run)
    changed += write_if_changed(os.path.join(a.out_dir, "unpaired.md"), "\n".join(un) + "\n", a.dry_run)
    for r in reports:
        print("%s verdict=%s(%s) exp=%s caught=%d/%d unpaired=%d fa=%d" % (
            r["file"], r["verdict"], r["verdict_n"], r["verdict_expected"], len(r["caught"]), r["planted"],
            r["unpaired"], r["false_alarms_clean"]))
    for p in problems:
        print(p, file=sys.stderr)
    print("reports=%d arms=%d unpaired=%d problems=%d files_changed=%d%s" % (
        len(reports), len(arms), len(unpaired), len(problems), changed, " (dry-run)" if a.dry_run else ""))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
