#!/usr/bin/env python3
"""Usage: collect-reports.py <launch-log> --out DIR [--projects-dir D] [--agents-dir D] [--agent-prefix P] [--only ITEM.ARM-RUN] [--dry-run]"""
import argparse
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bench-haiku"))
from collect import LOG_RE, declared_model, find_transcript, parse, write_if_changed  # noqa: E402


def parse_row(ln, prefix):
    m = LOG_RE.match(" ".join(ln.replace("|", " ").replace("`", " ").strip("-* \n").split()))
    if not m or not m.group(1).startswith(prefix):
        return None
    agent, item, run, agent_id, _start, _end, status = m.groups()
    return {"agent": agent, "arm": agent[len(prefix):], "item": item, "run": int(run),
            "agent_id": agent_id, "status": status}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("log")
    ap.add_argument("--out", required=True)
    ap.add_argument("--projects-dir", default=os.path.expanduser("~/.claude/projects"))
    ap.add_argument("--agents-dir", default=os.path.expanduser("~/.claude/agents"))
    ap.add_argument("--agent-prefix", default="cell-auditor-")
    ap.add_argument("--only")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    if not a.dry_run:
        os.makedirs(a.out, exist_ok=True)
    rows, bad, changed = 0, 0, 0
    for ln in open(a.log, encoding="utf-8"):
        e = parse_row(ln, a.agent_prefix)
        if not e:
            continue
        name = "%s.%s-%d" % (e["item"], e["arm"], e["run"])
        if a.only and a.only not in (name, name + ".md"):
            continue
        rows += 1
        if e["status"] != "OK":
            print("LAUNCH_FAIL %s" % name); bad += 1; continue
        hits = find_transcript(a.projects_dir, e["agent_id"])
        if len(hits) != 1:
            print("NO_TRANSCRIPT %s %s (%d hits)" % (name, e["agent_id"], len(hits))); bad += 1; continue
        meta, report = parse(hits[0])
        declared, _ = declared_model(a.agents_dir, e["agent"])
        mismatch = declared is not None and any(m != declared for m in meta["models"])
        status = "EMPTY_REPORT" if not report.strip() else ("MODEL_MISMATCH" if mismatch else "OK")
        n = 0
        if report.strip():
            n = write_if_changed(os.path.join(a.out, name + ".md"), report.rstrip("\n") + "\n", a.dry_run)
        changed += n
        bad += status != "OK"
        print("%s %s report=%dB models=%s files_changed=%d%s" % (
            status, name, len(report), ",".join(meta["models"]), n, " (dry-run)" if a.dry_run else ""))
    print("rows=%d problems=%d files_changed=%d" % (rows, bad, changed))
    return 1 if bad or not rows else 0


if __name__ == "__main__":
    sys.exit(main())
