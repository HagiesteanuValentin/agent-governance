#!/usr/bin/env python3
"""Usage: cell-costs.py --logs-dir DIR --score score.json [--pricing tools/pricing.json] [--projects-dir D] [--agents-dir D]"""
import argparse
import glob
import os
import statistics
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(HERE, "..", "bench-haiku"))
sys.path.insert(0, os.path.join(REPO, "tools"))
from collect import declared_model, find_transcript, parse  # noqa: E402
from session_metrics import cost_of, load_pricing, rates_for  # noqa: E402

import importlib.util  # noqa: E402
_spec = importlib.util.spec_from_file_location("cr", os.path.join(HERE, "collect-reports.py"))
_cr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_cr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--logs-dir", required=True)
    ap.add_argument("--score", required=True)
    ap.add_argument("--pricing", default=os.path.join(REPO, "tools", "pricing.json"))
    ap.add_argument("--projects-dir", default=os.path.expanduser("~/.claude/projects"))
    ap.add_argument("--agents-dir", default=os.path.expanduser("~/.claude/agents"))
    ap.add_argument("--agent-prefix", default="cell-auditor-")
    a = ap.parse_args()
    import json
    pricing = load_pricing(a.pricing)
    score = {r["file"]: r for r in json.load(open(a.score, encoding="utf-8"))["reports"]}
    cells, missing = {}, []
    for log in sorted(glob.glob(os.path.join(a.logs_dir, "launch-log-*.md"))):
        for ln in open(log, encoding="utf-8"):
            e = _cr.parse_row(ln, a.agent_prefix)
            if not e:
                continue
            name = "%s.%s-%d" % (e["item"], e["arm"], e["run"])
            hits = find_transcript(a.projects_dir, e["agent_id"])
            if e["status"] != "OK" or len(hits) != 1:
                missing.append(name); continue
            meta, _ = parse(hits[0])
            declared, _ = declared_model(a.agents_dir, e["agent"])
            if declared and any(m != declared for m in meta["models"]):
                missing.append(name + " MODEL_MISMATCH")
            cost = sum(cost_of(c, rates_for(pricing, m)) for m, c in meta["usage_by_model"].items())
            t = meta["tokens"]
            cells.setdefault((e["arm"], e["item"]), []).append({
                "cost": cost, "dur": meta["duration_s"], "tok": t["input"] + t["output"] + t["cache_read"] + t["cache_creation"],
                "out": t["output"], "ok": score.get(name + ".md", {}).get("verdict_ok")})
    print("| braț | item | celule | verdict corect | cost total $ | durată mediană s | tokens total (din care output) |")
    print("| --- | --- | --- | --- | --- | --- | --- |")
    tot = {}
    for (arm, item), cs in sorted(cells.items()):
        print("| %s | %s | %d | %d/%d | %.3f | %d | %d (%d) |" % (
            arm, item, len(cs), sum(1 for c in cs if c["ok"]), len(cs), sum(c["cost"] for c in cs),
            statistics.median(c["dur"] for c in cs), sum(c["tok"] for c in cs), sum(c["out"] for c in cs)))
        g = tot.setdefault(arm, [])
        g += cs
    print("\n| braț | celule | cost total $ | cost mediu/celulă $ | durată mediană s | tokens total |")
    print("| --- | --- | --- | --- | --- | --- |")
    for arm, cs in sorted(tot.items()):
        c = sum(x["cost"] for x in cs)
        print("| %s | %d | %.3f | %.4f | %d | %d |" % (arm, len(cs), c, c / len(cs),
              statistics.median(x["dur"] for x in cs), sum(x["tok"] for x in cs)))
    print("\ncelule=%d lipsă/mismatch=%s" % (sum(len(v) for v in cells.values()), ", ".join(missing) or "niciuna"))


if __name__ == "__main__":
    main()
