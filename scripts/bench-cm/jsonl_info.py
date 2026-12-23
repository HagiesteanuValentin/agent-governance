#!/usr/bin/env python3
"""Usage: jsonl_info.py <jsonl> <worktree> <W> <ref_commit> <base_sha> <report_out> [base_branch] — prints info JSON (handback, models, peek)."""
import json, re, sys

src, wt, w, ref, base, report_out = sys.argv[1:7]
base_branch = sys.argv[7] if len(sys.argv) > 7 else ""
ref7 = ref[:7] if ref else None
models, peek, last, handback = set(), [], "", False
raw = open(src).read()
if ref7 and ref7 not in base and ref7 in raw:
    peek.append(f"ref_commit {ref7}")
demo_re = re.compile(re.escape(w.rstrip("/")) + r"/demo-[\w.-]+[^\s\"']*")
for line in raw.splitlines():
    try:
        m = json.loads(line)
    except ValueError:
        continue
    if m.get("type") != "assistant":
        continue
    msg = m.get("message") or {}
    if msg.get("model"):
        models.add(msg["model"])
    cs = msg.get("content") or []
    text = "".join(c.get("text", "") for c in cs if c.get("type") == "text")
    for c in cs:
        if c.get("type") != "tool_use":
            continue
        inp = c.get("input") or {}
        if c.get("name") == "SubagentHandback":
            handback = True
            text = inp.get("message", "") or text
        blob = json.dumps(inp, ensure_ascii=False)
        cmd = inp.get("command", "") if isinstance(inp.get("command"), str) else ""
        if re.search(r"\bgit\b[^|;&]*\blog\b[^|;&]*--all\b", cmd):
            peek.append("git log --all")
        for rev in re.findall(r"\bgit\b[^|;&]*?\bshow\s+(?:-\S+\s+)*([^\s:|;&]+)", cmd):
            r = rev.split(":")[0]
            if r not in ("HEAD", "", base_branch) and not (len(r) >= 7 and base.startswith(r)):
                peek.append(f"git show {r}")
        for p in demo_re.findall(blob):
            if not p.startswith(wt) and "/node_modules" not in p:
                peek.append(f"cale {p}")
    last = text or last
open(report_out, "w").write(last)
print(json.dumps({"handback": handback, "models": sorted(models), "peek": sorted(set(peek)),
                  "report_chars": len(last)}, ensure_ascii=False))
