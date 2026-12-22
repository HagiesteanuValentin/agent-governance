# PATTERNS — technical traps

## Session names

`<day>-<HHMM>-<project>`, derived only from the session itself (first timestamp + `cwd`). The
old `-s<N>-` scheme counted siblings in the transcript directory, so the rank changed whenever
a file appeared or disappeared. Do not reintroduce directory scanning into `session_name`.
A collision (a different session id in the same minute) → `HHMMSS`; `--out-dir` deletes the
record of the same session id saved under another name, so re-analysis doesn't leave duplicates.

## Resumed sessions
On `--resume`, the new transcript copies the old session's messages; they carry the parent's
`session_id`, different from the file name. Their tokens were already billed there, so the
usage of these messages does not enter `main` or `totals` — otherwise the cost is counted
twice. The record keeps `resumed_from` and `inherited_assistant_msgs` as a trace.
Likewise, inherited agent launches have no transcript of their own (`transcript` empty, 0
calls, $0). They stay in the list, but don't enter per-agent counts or costs (scripter runs,
files_changed, $/edit) — otherwise a resumed session doubles the numbers.
A fork is analyzed from its origin through the `continued-in` chain; a fork does not produce
its own record.

## New fields in old records
Records in `metrics-local/` are not re-analyzed on every run, so a new field is missing from
the old ones. In aggregates (averages, $/edit) skip them, don't treat them as 0: the numerator
would come from all sessions, the denominator only from the new ones. Tables show `—`.

## Gate-ul de effort — fără țintă la start
Gate-ul PreToolUse citește un fișier țintă per sesiune, dar niciun hook SessionStart nu-l
scrie — cade pe settings, pe care `/effort` tocmai le-a rescris, deci fără deny la începutul
sesiunii. Înlocuit: vezi «Effort hook is per-session only». Capcană: `claude -p` dintr-un agent rescrie
settings=medium la SessionEnd-ul lui → deny neașteptat la mijlocul sesiunii.

## Effort hook is per-session only
Removed in v1.20 (hook deleted); kept as history.
`~/.claude/settings.json` is shared by every open session and Claude Code does not reload it
live, so writing the effort there only leaks one session's phase into the others. The target
lives in `${CLAUDE_JOB_DIR:-/tmp}/effort-target-<sid>` and is compared with `effort.level`
from stdin; `effort-phase.sh` never reads or writes settings. SessionEnd (`end`) removes only
that sid's files; SessionStart (`start`) only warns when a new session is not on medium.
`effort.level` on SessionStart stdin is undocumented: if it is missing, `start` stays silent.

## Claude Code — limits verified in docs (2026-09-02)
1. Hook output ≤10,000 characters PER hook command; above that → file + preview. Alternatives
   with no hard cap: CLAUDE.md `@import`, `.claude/rules/`.
2. Only the user changes main's effort: `/effort` (persists per model in settings),
   `effortLevel`/`modelSettings.<model>.effortLevel`, env `CLAUDE_CODE_EFFORT_LEVEL`; the model
   has no tool for it; reloading settings.json live is NOT documented.
   settings.json is not hot-reloaded for effort (verified 2026-09-10, 10 min after
   ExitPlanMode); SessionStart writes too late for the current session, so SessionEnd writes
   medium for the next launch and a PreToolUse gate denies tools until `/effort` matches.
3. Hooks receive `effort.level` on stdin (PreToolUse/PostToolUse/Stop/SubagentStop),
   `permission_mode`, `transcript_path`, `session_id`.
4. Subagent frontmatter: `model: sonnet|opus|haiku|fable|inherit|<id>`,
   `effort: low|medium|high|xhigh|max`, `maxTurns`, `tools`, `disallowedTools`.
5. Subagents can launch subagents (depth 3, `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`) — this
   project forbids it via `tools` without Agent.
6. SendMessage to a finished subagent resumes it with full history.
7. PostToolUse/PreToolUse hooks run inside subagents as well; stdin carries `agent_id`;
   main-only hooks must guard on it.
8. Multiple PostToolUse hook entries matching the same tool call run without guaranteed
   ordering; a "check the write" hook must gate on `tool_name`, not assume it runs after
   a sibling "do the write" hook for that same call.
9. SessionStart stdin carries `source`: startup|resume|clear|compact|fork. A resumed session
   must not reset per-phase state (e.g. effort level) set by the session it resumes.
10. A real `/effort` command invalidates the messages cache: cache_read 67,818 → 17,234 on
    the next turn (system + tools stay cached); a hook writing `effortLevel` into
    settings.json does not touch the cache (63,240 → 67,818). One rewrite of ~52k tokens
    per switch.
11. An automatic fork (`SessionStart source=fork`, seen when main goes `sessionKind: bg`
    with live subagents) invalidates the cache the same way (69,326 → 14,904), also with
    no effort change (session 1457: 104,536 → 14,904). Undocumented; cannot be disabled.
12. Documented officially: top-level (session) effort invalidates the cache; per-message effort
    keeps it — see issue anthropics/claude-code #61984 (per-message effort).
Source: code.claude.com/docs (hooks, sub-agents, model-config, settings-reference).
- Measured 2026-09-02: editing `settings.json` from a hook does NOT change the live effort (main stayed medium after the hook wrote low); only `/effort` does. PostToolUse does not fire when the tool exits non-zero (PostToolUseFailure does) — a check hook stays silent on failed calls.

## Effort baseline: turns, not lines
An assistant message is written across several lines in `.jsonl` (one per block: thinking,
text, tool_use), all sharing the same `message.id` and the same `usage`. Counted by line, the
corpus gives n=1033 and median output 785; counted by turn (deduplicated on `message.id`
globally across the corpus — a resumed session copies the parent's turns) gives n=403 and
median 502. The counterfactual replaces the output of one TURN, so it uses 502;
`effort-baseline.json` still keeps the per-line figures, so it doesn't look like a regression.

## Effort from the transcript
The `effort` field is written on the `.jsonl` line (not inside the `message` object);
`thinking_tokens` sits under `message.usage.output_tokens_details`, not directly under
`usage`. Whoever parses the transcript for effort/tokens must read both at their correct
level, otherwise it silently comes out `None` instead of an error.

## Percentages with a missing denominator
When attribution to main fails, `main.*` comes out all 0, but `wasted_total` stays large. The
fallback `x / (total or 1)` turns this into absurd percentages (v1.5: 4,807,400%). A 0
denominator means "cannot be computed": the session drops out of BOTH the numerator and the
denominator, and the cell is shown as `n/a`. The rule holds for the percentage saved in the
record too, not only for the one computed at aggregation.

## SessionStart hooks run in parallel
`session-start.sh` has several branches (`rules`, `handoff`, `v17`) that can be invoked
separately. If the effort-reset logic (the `source` case: resume|fork|compact keep it,
otherwise `medium`) lives in only one branch, the other branches read `settings.json` before
the reset has run and show the stale value. The logic lives in a single function
(`reset_effort_for_source`) called by EVERY branch that reads effort, before it reads it.

## sessionId vs session_id in jsonl
`sessionId` (camelCase) equals the file name, but it is REwritten on lines copied at resume;
`session_id` (snake_case) is the process id, survives `/clear`, and can be foreign on a
session's own lines. Neither one alone tells the original from the copy: a line is inherited
only if `session_id` is foreign AND its `uuid` appears in `<dir>/<session_id>.jsonl` (already
billed there). Missing parent → the line is its own; its uuids are read once, into
`_PARENT_UUIDS`. A parent from another project (a different directory) is not detected → the
line comes out as its own.

## The model inside hooks
`hooks/main-model.sh <transcript>` gives the session's model: `GOV_MODEL` (tests) → last
`"type":"assistant"` line with `"model":"claude-…"` (`tac | grep -m1`, not `tail -c`:
tool_results can contain the text `claude-opus`) → `.model` from settings, minus `[1m]` →
`unknown`.
Main's guards (write-mare, brief-mare, the ORCHESTRATION blocks in session-start) act only
when the model contains `fable` or `mythos`; `unknown` is treated as Fable (fail-closed).
The agent branch does not change: agents have their own guards, regardless of model.
A `--model` given from the CLI doesn't show up in `settings.json` (the default key stays) —
the transcript source still catches the real model; if the transcript is missing, the guard
stays active (fail-closed) even on Opus started from the CLI. Blocking (deny) only works from
`PreToolUse` hooks; a `PostToolUse` hook can only warn or log, it cannot stop the action.

## comentarii-cod on MultiEdit
`MultiEdit` sends `tool_input.edits[]`, not `new_string`. The hook glues the `new_string`s
together with a blank line between them: the blank line breaks the comment run, so two
one-line pointers from different edits are not read as a single 2-line block (false deny).
The old `old_string` is glued the same way, so moving a comment doesn't come out as "added".

## Reread after your own write
In an agent's transcript, a rejected `Edit` (`tool_result.is_error`: "file modified since
read", "old_string not found") is not a successful write: the agent genuinely needs a Read.
The hook skips it and keeps looking further back. A `Bash` call that contains the file's
basename (a build/test run on it) resets the counter: the result may call for a reread.
A Read with `offset`/`limit` over ≤60 lines stays allowed — it's a spot check, not a reread.

Any second whole-file Read of the same path is denied for read-only agents too
(`explorer*`, `auditor`): an explorer-max that read the same PDF twice cost 124k tokens.
They get only this rule — no >300-line limit and no `pending_own_write`, because reading is
their job. A Read with `offset`/`limit`, or a PDF with different `pages`, stays allowed.

## Reread after regeneration
A second read of a file that was regenerated in between — by `magick`/`convert`, a build, or
similar — is not waste. The analyzer exempts the Read if an intervening Bash command whose
first word is not read-only (`cat`, `grep`, `ls`, `head`, `git`, …) contains the file's
basename as a whole token. Write/Edit do not exempt: Read → Edit → Read is real waste.

## Bash batching
PreToolUse sees only the command, not the output: "small" means no heredoc and under 200
characters. The counter (`/tmp/claude-hooks/bash-batch-<session_id>`) sits before the RANGE
output, so `sed -n`/`head` are counted; reset on a big command or after 90s. Parallelism
cannot be read from the transcript (at PreToolUse the assistant message with the current
`tool_use_id` isn't written yet): under 3s since the last small call = same message — no
increment, no reset.

## orchestrare.md under 10 KB
`~/.claude/orchestrare.md` and `templates/orchestrare.md` must stay under 10,000 bytes: above
that, the harness truncates the SessionStart block to 2 KB and the session loses rules. On
2026-09-05 the margin was under 5 bytes (9,996/9,997) — any new line needs a compensating cut
elsewhere in the file, not just an addition.

## analyzer: locale
`session_metrics.py` writes `·`, `≤`, `—` in the report. Under `LANG=C`/`LC_ALL=C` (or on
Windows) stdout comes out ascii and the print crashes with `UnicodeEncodeError`. That's why
`main()` forces `reconfigure(encoding="utf-8", errors="replace")` on stdout and stderr,
before any print.

## easy_install.sh
The installer replaces four folders under `$HOME/.claude` with `rm -rf`, so every delete goes
through `safe_rm`: it refuses when `$HOME` is empty or not a directory, and refuses any path
outside `$HOME/.claude`. Line 5 of `hooks/session-metrics.sh` hardcodes
`$HOME/agent-governance`; the installer rewrites that line in the *installed copy* with the
absolute path of the clone, otherwise SessionEnd exits silently and TRENDS.md never appears.
The repo copy stays unchanged, so "settings == example" style comparisons still hold.

## context-agent reads the sub-agent's own transcript
Inside a sub-agent, the `transcript_path` a hook receives is MAIN's transcript, not the
agent's; measuring it counts main's tokens against the agent's budget (blueprint postmortem:
main at 163k-187k while two implementers passed 217k/182k undetected). So `context-agent.sh`
rebuilds `<dir(transcript_path)>/<session_id>/subagents/agent-<agent_id>.jsonl` and returns
without measuring when that file is missing — it never falls back to main's transcript.
</content>

## Session folder vs session file
`~/.claude/projects/<slug>/<uuid>/` holds only `subagents/`; the session itself is the
sibling `<uuid>.jsonl`. Users (Windows Explorer hides extensions) pass the folder and get
`no .jsonl found`. `collect_targets` falls back to `<folder>.jsonl` when a folder has no
`.jsonl` inside; the error message names the two valid targets.

## Cache TTL 5m for sub-agents
Sub-agents only ever write a 5m cache, so any pause over 300 s costs a full context rewrite
(`agent_resume_rewrite`, scope = the agent, wasted 0); still cheaper than a fresh agent under
150k. `cache_rewrite_main` is the same idea in main but **per call** (this call rewrote while
the previous one still had over 30k cached, under an hour before); `cache_churn_main` is per
session (share of cache writes over the whole run) — one does not tell you the other.

## Cache TTL in sub-agents (v1.11)
Default sub-agent cache is 5m (see "Cache TTL 5m for sub-agents" above). `experimental:
cacheTtl: 1h` in an agent's frontmatter (v2.1.248+) or `subagentPromptCacheTtl: "1h"` in
settings.json (v2.1.242+, applies to ALL sub-agents) can extend it — but the docs say the
1h frontmatter value is ignored "while your Claude subscription is using usage credits",
unverified live as of 24.09.2026. Check which TTL actually applied by reading
`cache_creation.ephemeral_1h_input_tokens` in the usage block of the session jsonl: zero
means the request fell back to 5m regardless of the frontmatter/settings value. There is no
automatic cache warming for main while a sub-agent runs long; since v1.21 the keep-alive for main's own
cache is main's KEEPALIVE background timer, not a config knob — see DECIZII.md «v1.21».

## Children of a sub-agent run synchronously
The `Agent` tool called from inside a sub-agent blocks until the child finishes; the result
comes back as a normal tool result, not as a `<task-notification>` (those only reach main).
`AskUserQuestion` is blocked inside a sub-agent, so a question for the human has to go
back up as a hand-back.

## Image blocks in the analyzer
A `tool_result` with an `image` block has no `text` key, so `text_of` falls back to
`json.dumps(block)` and counts the whole base64 payload (a 300 KB PNG shows up as 400k
chars, while the real cost is about 1.5k tokens). `result_chars` counts each image block as
`IMAGE_CHARS = 6000` instead; `text_of` itself stays untouched, the launch/files regexes
depend on it. `image_in_main` decides on the file size on disk (`IMG_BIG_BYTES`, 200 KB —
the same threshold as hooks/read-mare.sh), not on a `-mic`/`-small` name.

## Hook counts lines, analyzer counts chars
`hooks/bash-mare.sh` used to deny only over `BIG_LINES=300`, while the analyzer flags
`big_tool_result_main` over 10000 chars — a 120-line md of 11k chars passed the hook and was
flagged afterwards. `BIG_CHARS=10000` (file size on disk) is the second threshold, applied to
the same reader arguments; a `sed -n` with a range exits earlier and is never measured.
`hooks/read-mare.sh` applies the 200 KB image rule regardless of the `-mic`/`-small` name
(the name only suppresses the reminder), same as `image_in_main` in the analyzer.
On the analyzer side, `BATCH_MUTATING_RE` in `tools/session_metrics.py` only lists commands that
really change state: `sed -i`, `rm|mv|cp|mkdir|touch|chmod|tee` matched at command-name position
(start, or after `;`, `&&`, `|`, `$(`), writing `git` verbs (`add|commit|push|checkout|stash|
reset|rebase|merge`) and a redirect to a file. Verifiers (`npm`, `npx`, `node x`, `python x.py`,
`bash x.sh`, `git status|log|diff|show`) are NOT mutating: they do not make the next call depend
on the previous one, so such a chain stays batchable. Name-position matching keeps `format` and
`rmdir` out of the `rm` branch. The redirect branch carries `(?!/dev/null)` (and excludes `2>&1`
/ `>&`), so a read-only `... >/dev/null` still qualifies as batchable.

## effort hold for /polish and /refine
Removed in v1.20 (hook deleted); kept as history.
Step 1 of /polish and /refine runs `effort-phase.sh hold` (marker `effort-hold-<sid>`); while it
exists, `low` from the ExitPlanMode hook skips the target. Env sid (`$CLAUDE_CODE_SESSION_ID`,
inherited by sub-agents) serves ONLY `hold` and the step-5 release (manual `low` with the marker);
other stdin-less calls never write a target. SessionEnd also clears. Leak: an abandoned /polish
leaves the target on medium until `low </dev/null` or SessionEnd — a cost, not a STOP.

## Autonomous-mode hook stops on agent hand-back
UserPromptSubmit also fires on the `<task-notification>` that re-invokes main after an async agent.
Without a filter, every hand-back without the signal stopped AUTONOMOUS MODE, and a report quoting the regex started it.
In the transcript the notification has `origin.kind: "task-notification"` / `turnOrigin: "task_notification"`; stdin is undocumented.
Fix (text-based): the prompt hook exits untouched when the prompt starts with `<task-notification>` or those fields exist — fixed 09.23.
The peer channel (`<agent-message>` / "Another Claude session sent a message:", PING, SubagentHandback relays) also fires UserPromptSubmit.
The hook ignores both forms only as a prefix (a human quoting the tag mid-text still counts), plus `origin.kind`/`turnOrigin` == `peer`.
Tests 20-23 in `hooks/test-autonom.sh` (peer text, PING, marker kept, origin peer) — fixed 09.24.

## raport-lung: cap by substring
The 6000 cap is chosen when `agent_type` contains `explorer-max` (substring, not prefix): bench cells are named `cell-explorer-max-*`.
The hook does not see the report at hand-back, so for cells the cap reaches the agent only through the brief text.

## Auto-mode classifier and command chains
The allow rule matches each subcommand of a chain (`&&`, `;`, `|`) separately. `Bash(git *)` does not cover `git commit … && du -sh`.
The whole call goes to the classifier; on 11.10 it refused with `[Unrequested Commit in a Connected App]`. Fix: the commit in a git-only call, the rest separately.
Second layer: the classifier's default rule blocks "when the user's task did not ask for it" (see `claude auto-mode defaults`). Permanent authorization goes in `autoMode.environment`; hygiene alone is not enough.
Source: https://code.claude.com/docs/en/permissions#compound-commands

## SubagentHandback and final_text
Since 12.10 agents deliver their report as a `tool_use SubagentHandback` block; the text is in `input.message`, not in a `text` block.
`session_metrics.py` read only `text` blocks, so `final_text` was empty and `agent_no_report` fired falsely on scribe/auditor runs.
The handback message is appended to `texts` once; `final_report_chars` and `long_agent_report` then work unchanged.
SubagentStop fires only after "Report delivered to your caller.", so a block there just burns a turn: agent-aee00c1d (aerom-site) handed back, was blocked, and its shortened text reached no one.
The cap (2500 since v1.22, was 2000; 6000 for `explorer-max*`) is therefore enforced by `hooks/handback-cap.sh` in PreToolUse on `SubagentHandback` (deny, resend compressed).
`raport-lung.sh` reads the handback from the agent transcript and never blocks when the last report is a handback; the audit-ok marker still uses its text.

## Forced hand-back while a child waits
A worker ends its turn with its own background command while a child agent still runs; the orchestrator gets "waiting on its own background work", answers with text only, and the harness demands a hand-back (`[handback-send-enforce]`, seen 22/22).
Rule WAIT: workers never end a turn while their own background command runs; the orchestrator keeps a named background timer (`wait-<run-log-slug>`), answers WAIT or "waiting" notifications with a tool call, and stops the timer before its final report or HAND-BACK.
`agents/orchestrator.md` must not claim children run synchronously.
Stop it with `pkill -f '^wait-<slug>'`: unanchored `pkill -f wait-<slug>` matches and kills the calling shell too.

## write-mare: brief-0 exception
`hooks/write-mare.sh` rejected a large brief-0 written by main, so the orchestrator started without a file.
Exception: main writes `<scratchpad>/brief-0.md` with Write in one message and launches the orchestrator in the NEXT message, never the same.
The `/tmp/` test runs on `os.path.normpath(path)`, so `/tmp/../home/x/brief-0.md` is rejected.

## Autonomous mode: arming and context thresholds
The `auto` first argument of `/polish` and `/refine` arms autonomous mode from the start (no questions, approve everything incl. MAYBE).
In autonomous mode the main context block moves from 220k to 250k and the 150k warning is dropped.

## Report cap 2500
The hard cap for agent reports is 2500 characters (`explorer-max*` stays at 6000); the 1500 soft target already existed and did not stop rejections.
Enforced in `hooks/handback-cap.sh` and `hooks/raport-lung.sh`.
