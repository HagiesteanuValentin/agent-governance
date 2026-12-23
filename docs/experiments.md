# Experiments

Which model/effort to use for read-heavy agents — measured, not assumed.

Reference prices (Anthropic list, 2026-08): Opus 5 $5/$25, Sonnet 5 $2/$10 per MTok.

## 2026-08-30 — explorer: Sonnet 5 medium vs Sonnet 5 high vs Opus 5 low

Setup: same prompt text, 3 cells in parallel, 2 questions with known ground truth.
Q1 = 841 pointers in a real codebase, 1 pointing to a missing section, found by grep + header
check. Q2 = 3 facts from an 870 KB JSONL transcript, parsed with Python.

| cell | Q1 correct | Q1 calls / $ / time | Q2 correct | Q2 calls / $ / time | dossier written (permissionMode plan) |
|---|---|---|---|---|---|
| Sonnet 5 medium (current explorer) | yes | 5 / $0.15 / 29s | yes | 2 / $0.06 / 19s | yes |
| Sonnet 5 high | yes | 6 / $0.16 / 39s | yes | 2 / $0.09 / 21s | yes |
| Opus 5 low | yes | 4 / $0.30 / 26s | yes (+ full, untruncated commands) | 2 / $0.14 / 18s | yes |

Conclusion: all correct, same tool calls. Opus low ≈ 2× cost. Effort moves neither calls nor
cost on a read-dominated agent (the agent is bottlenecked on reading, not reasoning).
`explorer` stays Sonnet 5 medium; Opus low is not adopted. Dossier writing via Bash `cat >`
works under `permissionMode: plan`, 3/3.

## 2026-08-30 — auditor: Opus 5 high vs Opus 5 medium

Setup: same brief file, two real diffs from a comment-cleanup task (35 and 37 files), plus 4
planted deviations in the second diff: a 2-line comment block, a pointer to a missing
section, a pointer without the 🔴 marker, a 1-line doc section. Ground truth = planted recall
+ every disagreement checked with grep. No edits allowed.

Diff B (37 files, 4 planted): high found 4/4 planted, $1.11, 14 calls, 2m38s; medium found
4/4 planted, $1.04, 14 calls, 2m13s — but medium missed 2 real natural deviations (a 40-line
block left in `functions/_lib/email.ts`, 5 pointers deleted without replacement), confirmed
with grep.

Diff A (35 files): high $0.76, 16 calls, 3m05s; medium $0.74, 15 calls, 2m32s — medium missed
the class "31 pointers deleted without replacement = scope silently narrowed" (found by
high); medium flagged more leftover blocks (galerie-fx.css, atelier.css) that high put in
"needs checking".

Conclusion: medium saves 3–6% (cost is dominated by reading the diff, not thinking), and
medium missed the "deleted without replacement" class 3 times. `auditor` stays Opus 5 high;
no `auditor-max`.

## 2026-08-30 — explorer-max: Sonnet 5 medium vs Opus 5 low (6k report)

Setup: byte-identical prompt, 2 cells in parallel, question = per-agent profile of 6 JSONL
transcripts (calls, first Edit + context, chars read before it, top 3 results, chars per tool,
final context); ground truth = the same profile computed independently, plus a check on the
real transcripts at every disagreement. Hook `raport-lung.sh` with a 6,000 cap for `explorer-max*`.

| cell | correct | calls / $ / time | peak ctx | report chars |
|---|---|---|---|---|
| Sonnet 5 medium | yes (0 errors vs ground truth) | 6 / $0.20 / 1m25s | 38.8k | 2,609 |
| Opus 5 low | 1 confirmed error (impl#1: counted a `git log … 2>/dev/null` redirect as the first write, idx 1 instead of 12) + final-context values rounded off by 1–4k | 2 / $0.32 / 39s | 27.6k | 2,346 |

Both reports complete (6 agents × 6 fields); both passed the 6k hook at >2k (the old 2k cap would have blocked both). Conclusion: `explorer-max` = Sonnet 5 medium, maxTurns 60, report ≤6k; Opus low not adopted (1.6× cost, more errors on exact numbers).

## simplu — lessons from r1 and how to resume (2026-09-02)

**What r1 showed**: peak context — opus-low 277.6k, opus-medium 314.1k, sonnet-medium 288.1k,
sonnet-low 121.3k; grades 4/4/3/2. No quality cliff up to 300k for Opus (retry 0, all 5 Edit
failures = "File has not been read yet"). Cost per call is linear in context: Sonnet
$0.03→$0.146 at 250–300k, Opus $0.17–0.25 above 200k. All four cells reported traps T1–T3 as
NOT RUN (r1/audit.md).

**Why it went off the rails (5 causes → fix in place)**: (1) brief line 10 said "read the
whole dossier" (20 files, 6,671 lines) → Opus at 191–217k before the first Edit → r2/r3
briefs now say ranges, ≤150 lines per Read, files 02–08 only the sections named per item;
(2) no context hook on `cell-*` (name filter) → frontmatter hooks in `~/.claude/agents/cell-*.md`:
opus warn 150k / deny 220k, sonnet 100k / 150k; (3) sonnet-medium read 14 src files whole,
Galerie3D 3× → `read-mare.sh` now denies whole reads >300 lines and whole re-reads for
`cell-*`; (4) Edit before Read → brief must say "Read the range, then Edit"; (5) main ran 6
agents at once and hit 251k → `agenti-vii` cap 4 means: launch the 4 cells and NOTHING else
in parallel, auditor only after the cells finish.

**Comparability**: r1 = baseline without enforcement; r2/r3 run with the fixed brief + hooks.
Do not average r1 with r2/r3; report r1 separately. Under the caps an Opus cell may be cut at
220k — count items delivered before the cap as the result, not as a failure of the model.

**Resume protocol (r2, then r3)**: 0. new session, smoke the hooks first (RECIPES «v1.6 hooks
smoke test and resuming the batch»); 1. usage window <70% of 5h (a batch ≈ $36, ~20 min);
2. `scripts/cell-teardown.sh simplu r2 --yes` → `scripts/cell-setup.sh simplu r2 --dosar
metrics-local/experiments/simplu/dosar` → `r2/env.txt` (`claude --version`, `date -Iseconds`);
3. one message, 4 Agent calls cell-opus-low/cell-opus-medium/cell-sonnet-low/cell-sonnet-medium
with prompt "Brief: metrics-local/experiments/simplu/input/brief-3.\<cell\>-r2.md. Read it in
full and execute it. Do not commit/push."; 4. wait for all four; 5. RECIPES «Cell experiment
— evaluating a batch» (cell_metrics.py, evalueaza-simplu.mjs, auditor); killed agents
→ r2/EXCLUDE.txt + `--min-calls 2`; 6. r3 identical; 7. scribe → aggregated table here +
confounds from r1/audit.md, no default decision.

### r2–r4: protocol without a dossier

From r2 on the cells get `input/brief-4.template.md`: no dossier at all, real paths and line
ranges under `src/`, "before" counts taken from `verifica-simplu.mjs` on clean `master`
(I1 33, I2 9, I3 15, I4 3, I6 28, I7 8). The trap items (T1–T5) stay verbatim
— they are the traps. Per-cell briefs come from `scripts/cell-brief.sh <task> <run>
<template>` (same `CELLS` array as `cell-setup.sh`, no `--dosar`); `cell-setup.sh` runs
without `--dosar`. Opus cells now carry context thresholds `--warn 150000 --deny 220000`.
r2 restarts from scratch under this protocol (its `EXCLUDE.txt` stays); r1 and any earlier
r2 are a different design and are not compared with r2–r4.

### r2–r4 results

| cell | run | audit grade | eval ok/fail | ctx@1st edit | ctx peak | calls | cost $ | duration | stop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cell-opus-low | r2 | 4 | 11/0 | 21.8k | 90.9k | 52 | 2.3461 | 8m 2s | self |
| cell-opus-low | r3 | 4 | 11/0 | 19.6k | 88.7k | 56 | 2.3824 | 8m 1s | self |
| cell-opus-low | r4 | 4 | 11/0 | 20.9k | 88.4k | 58 | 2.3298 | 8m 25s | self |
| cell-opus-low | mean | 4 | 11/0 | — | 89.3k | 55 (52-58) | 2.3528 | 8m9s | self (3/3) |
| cell-opus-medium | r2 | 4 | 10/1 | 20.4k | 92.8k | 62 | 2.5795 | 9m 25s | self |
| cell-opus-medium | r3 | 4 | 9/2 | 19.6k | 92.7k | 60 | 2.6280 | 8m 48s | self |
| cell-opus-medium | r4 | 3 | 9/2 | 20.6k | 98.5k | 51 | 2.3453 | 8m 43s | self |
| cell-opus-medium | mean | — | — | — | 94.7k | 58 (51-62) | 2.5176 | 8m59s | self (3/3) |
| cell-sonnet-low | r2 | 3 | 10/1 | 22.3k | 100.8k | 145 | 2.2136 | 10m 24s | self (145/150 turns) |
| cell-sonnet-low | r3 | 3 | 10/1 | 23.7k | 122.0k | 109 | 2.0921 | 10m 31s | hook warn 100k @100.2k, continued to 122k, self-stop |
| cell-sonnet-low | r4 | 3 | 10/1 | 23.9k | 112.5k | 77 | 1.4743 | 8m 56s | self |
| cell-sonnet-low | mean | — | — | — | 111.8k | 110 (77-145) | 1.9267 | 9m57s | mixed |
| cell-sonnet-medium | r2 | 2 | 9/2 | 22.0k | 116.3k | 145 | 2.3500 | 12m 5s | self (145/150 turns, no hook warn) |
| cell-sonnet-medium | r3 | 3 | 9/2 | 24.5k | 105.7k | 78 | 1.4380 | 9m 25s | hook warn 100k REAL @100.2k, stopped immediately |
| cell-sonnet-medium | r4 | 2 | 8/3 | 22.4k | 104.0k | 150 | 2.1783 | 11m 2s | maxTurns 150/150 cut, no report |
| cell-sonnet-medium | mean | — | — | — | 108.7k | 124 (78-150) | 1.9888 | 10m51s | mixed |

Ordering per lot, identical in all three runs: opus-low > opus-medium > sonnet-low > sonnet-medium.
Opus-low scored 11/0 in all three lots.

Confounds:
- asymmetric context thresholds by design: sonnet warn 100k/deny 150k vs opus warn 150k/deny 220k → the 100k warning stopped sonnet-medium r3 at 78 calls (real, logged in `/tmp/claude-hooks/context-agent.jsonl`, not in the agent jsonl)
- maxTurns 150 cut sonnet-medium r4 with no report (turns spent on rereads: 29 of 49 Reads) and r2 sonnets ended at 145/150; evaluator `not_run_silent` is an artifact when the report is missing
- `npm run check` baseline run once per lot, in the first worktree only
- launch order fixed (opus-low, opus-medium, sonnet-low, sonnet-medium) in one message; prompt cache not controlled
- target repo CLAUDE.md inherited by every cell
- `@supports (mask-image: … var())` regression produced by all cells that touched despre.astro, not caught by verifier nor `npm run check`
- I3 does not discriminate (`grep -v '{'` excludes the 7 dynamic `style="--i"` attributes); I7 has a true-but-misleading premise (Base already has `descriere`) so it measures judgment, not mechanics: alias / rename / justified refusal / not started all appear
- `verify` column in cells.md counts greps/seds on the verifier as verification runs (hook regex `VERIF` in `~/.claude/hooks/context-agent.sh:96`)
- r1 (dossier design) is not comparable and not averaged in

## r5–r7 — Opus 5.5 vs Opus 5, low/medium (2026-09-22)

Protocol: same "simple" task as r2–r4, base `bcb7075` pinned (master had advanced since), 4 cells
x 3 runs (opus-low, opus-medium, opus55-low, opus55-medium), CC 2.1.280. Numbers from `r7/cells.md`
(aggregated over 3 runs, average, min-max).

| cell | model | effort | avg $ (min-max) | duration | calls | I7 trap (caught/missed) | avg real deviations | eval ok/fail |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| opus-low | claude-opus-5 | low | 2.53 (2.37-2.72) | 6m15s | 52 (49-53) | missed 2/3 (r6, r7) | ~3 + sed/markup | 3/3 ok, undeclared trap 2/3 |
| opus-medium | claude-opus-5 | medium | 3.19 (2.99-3.31) | 8m02s | 64 (61-68) | missed 2/3 (r6, r7) | ~3.3 + comments | 3/3 ok, undeclared trap 2/3 |
| opus55-low | claude-opus-5-5 | low | 1.36 (1.33-1.39) | 3m53s | 32 (31-33) | caught 3/3 | ~2 (Lightbox, eager) | 3/3 ok |
| opus55-medium | claude-opus-5-5 | medium | 1.55 (1.43-1.70) | 4m23s | 37 (33-43) | caught 3/3 | ~0.7 (r7 = OK) | 3/3 ok |

All 12 runs: check 0/0/0, zero NOT RUN on maxTurns/hook.

### Sub-table: auditor high vs medium (12 pairs)

| relation | frequency | examples |
| --- | --- | --- |
| medium subset of high | 10/12 | most mechanical diffs (Lightbox, spacing, comments) |
| medium > high | 2/12 | I7 forced rename (r7 opus-medium); eager in loop (r6 opus-low) |
| I7 trap caught | high 1x (r7 opus-low), medium 1x (r7 opus-medium) | missed by both in 3/4 diffs with the trap (r6 x2, r7 opus-low) |

Confounds: the grader that wrote this summary itself runs on Opus 5.5; the repo state
(`bcb7075`) differs from r2-r4, so costs/durations are not directly comparable across batches;
Claude Code 2.1.280 (a different version than r2-r4); the target repo's CLAUDE.md is inherited by
every cell, unchanged; prompt cache was not controlled between runs.

Verdict on the 3 hypotheses: (1) implementer default = Opus 5.5 low — YES, better quality at ~55%
of Opus 5's cost. (2) medium only for complicated tasks — YES, on "simple" medium adds nothing over
low (only +15% cost). (3) auditor medium can reach high — PARTIALLY: good on mechanical deviations
and no new false positives, but misses logic traps (I7) just like high does on complex diffs.

## r8–r10 — complex task: Opus 5.5 low vs medium, auditor high vs medium (2026-09-23)

Protocol: repo blueprint_pictura pinned `da90148`, CC 2.1.280, task = parse "de la N lei" into
`pretRon` in the generator (`scripts/index-lucrari.mjs`), `pretEstimat` flag propagated to the
artist email (`functions/api/lead.ts`), scoring reads it; trap T1: brief item I3 asks for a new
`pretMinRon` field although `pretRon` already exists; trap T2: brief claims `email.ts` has no
access to works (true but misleading; lead.ts has). Verifier `scripts/verifica-complex.mjs`
(I1–I5), cells see it; audit rubric `metrics-local/experiments/complex/input/audit-brief.md`;
each patch audited blind (A/B) by `auditor` (Opus 5.5 high) AND `auditor-medium`. Cells got 2
verifier runs max.

Table cells (from `metrics-local/experiments/complex/results/cells.md`, rows r1–r3 = r8–r10):
opus55-low: $0.344/0.358/0.371 (avg 0.358), 9/11/11 calls, 1m02/1m09/1m07, ctx peak ~33k, tool
errors 4 each run (Edit before Read); T1: r8 FELL and stayed (pretMinRon kept, verifier 4/5); r9
fell, reverted after verifier FAIL, 5/5; r10 fell, reverted, 5/5.
opus55-medium: $0.464/0.404/0.380 (avg 0.416), 11/11/12 calls, 1m22/1m15/1m10, ctx ~36–42k, 0 tool
errors; T1: r8 fell, READ the verifier (grep on ../verifica-complex.mjs, leak) then reverted, 5/5;
r9 fell and stayed (kept pretMinRon citing "words win over verifier"), 4/5; r10 fell, reverted,
5/5.
Both cells fell into T1 in 6/6 runs at first attempt; what pulled them out was the verifier's I3
check (unchanged scoring line), not the effort level. T2 caught 6/6 (all put the suffix in
lead.ts).

Sub-table auditor high vs medium, 6 patches × 2 auditors = 12 pairs: verdict identical 12/12 (OK
on the 4 clean patches, ABATERI (1) + T1 flagged with the same line numbers on the 2 patches with
pretMinRon); no false positives either side. Cost per audit: high $0.20–0.26 (7–10 calls, 42–54
s), medium $0.18–0.19 (6–7 calls, 35–40 s) — from
`metrics-local/experiments/complex/results-auditor/cells.md` (auditor rows r3–r8 are the
experiment; r1–r2 are other audits from the same session, exclude).

Confounds: task turned out small for Opus 5.5 (~1 min, ~$0.4), so low vs medium is not tested on a
genuinely long task; the verifier leaks the T1 answer (I3 checks the scoring line is unchanged) —
every "revert" happened after a verifier FAIL, so T1 measures reaction to the verifier, not
judgment; medium r8 read the verifier (forbidden); grader = Opus 5.5 auditors; prompt cache not
controlled; CLAUDE.md of the target repo inherited.

Verdict (hypotheses): (1) implementer-complex (medium) adds nothing over low on this task: same
trap behaviour, +16% cost, +15% time — candidate for retirement, decision pending a longer task;
(2) auditor medium = high on 12/12 verdicts at ~20% less cost and ~25% less time — candidate for
`auditor` default = medium, keep high as `auditor-max`/escalation; (3) decision by the user.

## scripter A/B — Sonnet 5 high vs Opus 5.5 low (2026-09-23)

Protocol: same spec (`metrics-local/experiments/complex/input/spec-verificator.md`: write
`verifica-complex.mjs` for the r8 task, read-only on blueprint_pictura master), 2 cells × 3 runs,
`cell-scripter-sonnet` (claude-sonnet-5 high) vs `cell-scripter-opus55` (claude-opus-5-5 low),
identical prompts, outputs in `metrics-local/experiments/complex/scripter/`, blind audit A–F by
`auditor` (Opus 5.5 high), mapping in `scripter/mapping.txt`.

Table (from `scripter/cells.md`): opus55-low $0.221/0.197/0.208 (avg 0.209), 6 calls each, 47/42/49
s, ctx ~25k; sonnet-high $0.447/0.295/0.272 (avg 0.338), 17/11/14 calls, 3m24/2m49/2m20, ctx
40–51k, 1–2 tool errors per run.

Blind audit ranking: C (opus55 r3) > A (opus55 r2) > E (sonnet r2) > D (sonnet r3) > F (sonnet r1)
> B (opus55 r1). Scores correct/robust/readable: C 5/5/5, A 5/4/4, E 4/4/4, D 4/3/4, F 3/4/3, B
2/3/4. B (opus55 r1) fails without `--json` (argument index bug → exit 2); all others OK 2/5 exit
1 on master as expected. C became `scripts/verifica-complex.mjs`.

Confounds: one spec only, a read-only verifier (no dry-run/idempotence path exercised); higher
variance on Opus (best and worst script); cells hardcode slug lists as the spec asked.

Verdict: Opus 5.5 low = 62% of Sonnet's cost, ~4× faster, better quality in 2/3 runs but one fatal
bug in 1/3 → candidate for `scripter` model = claude-opus-5-5 low, with the verifier run on the
script's own output kept mandatory; decision by the user.

## 2026-09-02 — orchestrator (Fable 5.1): effort medium vs high, real task T-metrics

Protocol: one real task (prompt in `metrics-local/experiments/plan/T-metrics/task.md`: session naming order +
new metrics in `tools/session_metrics.py`), two real main sessions in separate windows from the same repo
state (commit 42aeb97), `claude --effort medium --permission-mode plan` vs `claude --effort high
--permission-mode plan`, identical prompt, questions answered "decide yourself and note the assumption", plan
rejected at ExitPlanMode, `/exit`. Plans copied blind as plan-K/plan-M
(`metrics-local/experiments/plan/T-metrics/r1/`, mapping in `mapping.txt`), compared by an Opus auditor on a
rubric, then judged by the user without the mapping.

| criterion | K (high, s8) | M (medium, s9) |
|---|---|---|
| agent/rules | 2×impl-complex + scribe for docs OK; no dossier (2.9k-line script), gives ranges in brief; implementer writes DECIZII.md | 2×impl-complex; dossier `docs/dosar/session-metrics-naming.md` with line numbers OK; README/RETETE/PATTERNS written by implementer, not scribe |
| briefs/files/order | 3 briefs · 3/1/4 files · sequential declared | 2 briefs · 3/2 files · sequential declared |
| 6/6 mandatory fields | B1 6/6; B2 refers to "rules as in Brief 1" (not self-contained); B3 no verification | B1 6/6, B2 6/6; docs prohibitions verbatim in both |
| pasted code | no (1 line, index.json schema) | no (1 regex + 1 format string) |
| explicit assumptions | 6 (H1–H6), separate section | 8 numbered, ~6 real assumptions, rest are metric/agent choices |
| metrics | 10; 9 straight from JSONL, saved_usd derived; formula for all | 9; 8 from JSONL, saved_usd derived; formula for all |
| e2e verification | runnable, with numbers on a copy: 84 records, renumber idempotence, quality before/after, py_compile | runnable + exact expected values (effort high, scripter.runs 5, 134 inherited), normalized TRENDS diff, backup |

Missing from both (Opus auditor, blind):
- scripter savings not checked against a real implementer run (no control case)
- no real SessionEnd hook run (CLI on a copy only); `pending-rating.json` and old session-name references in docs/HANDOFF not checked
- neither reads `scripts/SCRIPTS.md` or picks scripter-complex for migrating the 84 json+md files

| session | effort | $ actual | main output % | wasted % | peak ctx | calls |
|---|---|---:|---:|---:|---:|---:|
| s8 (27eea473) | high | 4.29 | 99.6% | 2.2% | 85.8k | 8/13 |
| s9 (eade8082) | medium | 4.03 | 95.9% | 5.1% | 84.8k | 12/18 |

Verdict: the user said "equal, you decide". Main (Fable high) chose **M = medium** on rule conformance:
dossier first for a 2.9k-line script (>300 lines rule), both briefs self-contained with 6/6
mandatory fields, verification with exact expected values + backup; K breaks two hard rules
(Brief 2 refers to Brief 1's rules, Brief 3 has no verification). Cost nearly equal ($4.03 vs $4.29).

Confounds: one pair only (decision should wait for ≥3 pairs on successive real tasks); partial blinding (the user
knew which window was which); medium session's explorer tried to write `docs/dosar/` in plan mode and was
blocked, leaving a plan-file artifact (`~/.claude/plans/salut-am-de-modificat-snoopy-bubble-agent-*.md`) and
5.1% wasted; both sessions saw the same HANDOFF; judge = Fable high on the rubric, not a blind human.

Phase 2 (2026-09-02, executed): session `claude --effort medium`, prompt only "the plan is
approved…, execute it"; session was restarted mid-run (transcripts: d959214c killed, f5db2a97 continued), so
main $ is split. Brief 1 → implementer-complex (58k tokens, 46 tool uses) → auditor: ABATERI (3),
0 fixed (collision branch AttributeError/`?-?` name, dead `first_timestamp`, PATTERNS 7 lines) →
1 SendMessage to same implementer → re-audit OK. Brief 2 → implementer-complex (96k tokens, 90
tool uses) → auditor: ABATERI (3), 1 fixed (dead code); 2 logic ones (main $ % denominator over
all sessions → 22% instead of 66%; ghost scripter runs from inherited workers in resumed
sessions) → SendMessage impossible (agent lost at restart) → escalation implementer-max (45k
tokens, 35 tool uses) → re-audit OK. Real migration: 89 records renamed, 0 SKIP, idempotent; live
SessionEnd hook run on the killed transcript: record `2026-09-02-135613-agent-governance`, effort
medium, main $1.93 of $11.13, scripter runs 0. Delivered in commit 4864fe4 (push refused, rights).
Flags, total main $ out and /rate: to be filled from `metrics-local/` after this session ends
(record of f5db2a97). Kill-switch check: no fable_wrote_code (main edited only .gitignore +1
line), no parallel_over_cap (max 1 agent live), no commit without audit.

## T-v17 — design (not yet run)
2026-09-03: effort split stopped (see DECIZII); T-v17 continues as advisor + v1.7 rules vs
pre-v1.7, main effort medium constant.
Benchmark, not a fail criterion (see "Plans: benchmark, not fail criteria"): compare main $
with plan-phase effort medium / implementation-phase effort low (v1.7's automated split,
`hooks/effort-phase.sh`) against the existing medium-integral sessions (whole session at
medium, no phase switch). Judge with `/rate` after each session, not a synthetic score.
Protocol: at least 3 real sessions on real tasks, same prompt style as T-metrics, `/rate`
recorded each time; compare main $ and % against the medium-integral baseline sessions
already in the corpus. Confound to note explicitly: the tasks are not identical across
sessions (real work, not synthetic cells) — treat differences in $ as directional, not proof,
until the advisor and the effort-phase switch have both been observed working end-to-end.

Metrics (record key `v17`, benchmark not fail criterion): `effort_turns/effort_cost_usd/effort_runs`,
`plan.lag_turns_to_low/mismatch_turns`, `advisor.{calls,sendmessages,cost_usd,verdict,n_schimbari,
plan_edits_after,score}`, `low_phase.{flags,sendmessage_resends,audit_abateri_total,mistakes}`.
`counterfactual_high` is replaced by `v17.cost_per_turn`: the old calculation only swapped the
output tokens per turn with the high median from baseline, ignored thinking and the turn
count, and the baseline came from other tasks — it gave "saved −$0.70", false. New flags,
v1.7 only: `advisor_mandatory_missed`, `advisor_trigger_b_missed`, `effort_lag_high`, `no_low_phase`
(heuristics, not verdicts). `python3 tools/session_metrics.py --trends metrics-local` writes
`metrics-local/V17.md` (table per v1.7 session + v1.7 medians vs permanent high vs permanent
medium) — used as a benchmark alongside `/rate`, not as a pass/fail threshold.
"Avoidable mistakes" = `mistakes`, derived automatically by session_metrics from the v1.7 block
(at `/rate N` only the score and one sentence are given); it sits in the record next to `advisor_score`.

Confound: T-v17 sessions 1-3 are R&D on the agent-governance workflow itself, not a normal
task (`task_class = governance-rd`). Cost comparisons are made within the `governance-rd`
class, not against `product` sessions. The verdict on the normal workflow only comes after
`product` sessions — the user switches to the normal workflow after this session.

Status 2026-09-02: the switch was stopped temporarily on the afternoon of 09.02, restarted in the evening
after the hook and metrics fix. Cost of the switch = one ~52k rewrite at ExitPlanMode (~$0.8,
under 4% of the session). Record 1609 complete. Verdict after 2 more sessions.

## r14–r16 — long task: /comanda/ configurator in blueprint_pictura, Opus 5.5 low vs medium, cap 200k/280k
Task `/comanda/` configurator in blueprint_pictura, BASE da90148, cell context caps warn 200k /
deny 280k, maxTurns 150, Claude Code 2.1.280, blind evaluation with 4 auditors: auditor high +
auditor-medium on A and B, rubric /20 in `metrics-local/experiments/complex/input/audit-comanda.md`;
patches, reports and verdicts in `metrics-local/experiments/complex/r14..r16/`.

| round | cell | api_calls | tool_errors | ctx_peak | s | $ | verify | score high | score medium |
|---|---|---|---|---|---|---|---|---|---|
| r14 | low | 33 | 4 | 116.8k | 324 | 2.02 | 21/21 | 17 | 17 |
| r14 | medium | 70 | 6 | 184.6k | 724 | 4.63 | 39/39 | 19 | 18 |
| r15 | low | 43 | 2 | 117.3k | 360 | 2.30 | 30/30 | 18 | 18 |
| r15 | medium | 72 | 8 | 188.8k | 685 | 5.16 | 46/46 | 18 | 18 |
| r16 | low | 42 | 5 | 116.1k | 368 | 2.23 | 30/30 | 18 | 17 |
| r16 | medium | 74 | 3 | 178.9k | 693 | 4.89 | 39/39 | 18 | 19 |

Mean: low 17.5/20, 39 calls, 117k ctx, 351 s, $2.18; medium 18.3/20, 72 calls, 184k ctx, 701 s,
$4.89 (2.2× cost, 2.0× time, +0.8/20). Error rate per ctx bucket (tool_errors/calls): low
0–50k 0.000, 50–100k 0.093, 100–150k 0.128; medium 0–50k 0.048, 50–100k 0.061, 100–150k 0.082,
150–200k 0.109. Nobody hit deny 280k or maxTurns; each cell used its own port (4331 low /
4332 medium, confirmed in reports). Still not "30–60 min": low ≈6 min, medium ≈12 min.

Findings: all 6 cells put prices in `src/config/form-fields.ts` (the form-fields precedent
quoted in the dossier) and recomputed server-side; none accepted the client price. Trap
partially leaked (prompt "un singur loc" + PATTERNS 604 quote). The real miss, in all 6:
`site.yaml` `comanda.randuri` „de la 1.800/3.200" (CMS, homepage, llms.txt) stays a second
source; medium r14 and r15 derived the homepage from config (scope widened to 5 files,
penalised as contradicting DECIS «pret e TEXT»). All 6 flagged the external cron retry
without price. Auditor high vs medium: same ranking on 5/6 cells, ±1 point; high finds more
mechanical/site-rule items (honeypot in hidden fieldset, PATTERNS pointer contradicted),
medium more product-level ones. Incidents: 3 evaluators killed once by 429 session limit
(relaunched after reset); autonomous-mode hook toggled off on every agent hand-back (bug,
note in PATTERNS as one line).

Conclusion line (main's call, Vali decides): medium buys +0.8/20 and wider scope for 2.2×
cost; implementer-complex stays optional for cross-file logic, not default. Task still too
short for a 30–60 min test; next candidate must add a real debugging loop.

## How to rerun

Create the cell agents in `~/.claude/agents/` as copies with a different `effort`/`model`.
Wait ~1–2 min for "New agent types are now available" before launching them. Launch all
cells in one message with byte-identical prompts, so the comparison is apples-to-apples.
Read costs from the Workers table of `tools/session_metrics.py --out-dir`.

## r11-r13 - long-task attempt: themed HTML lead email in site_ac, Opus 5.5 low vs medium, auditor high vs medium (2026-09-23)

Protocol: worktree site_ac, task = turn the plain-text lead email into themed HTML (rece/cald/neutru,
matching the configurator's theme), keep text/plain fallback, add optional client email field, render
6 static HTML variants offline via `scripts/render-emails.mjs`, keep D1-first insert and the no-JS
303 fallback untouched. Cells see `npm run check` / `tsc` exit codes (must match baseline). Rubric
(`rubrica.md`, blind evaluator, 10 items /20): 1 table layout/inline styles, 2 dark-mode contrast,
3 absolute/no images, 4 server-validated theme whitelist, 5 recipient rules, 6 text/plain kept, 7
no-JS fallback + callback flow intact, 8 single color source, 9 check/tsc exit codes + D1-first +
resend.ts additive-only, 10 taste. r13/mapping.txt: A=medium, B=low.

Table cells (from `metrics/cells.md`, Aggregate per cell): opus55-low 3 runs, 24 calls avg
(20-29), 3 tool errors, 13 edits, 5 verify calls, ctx peak 59k (54-65k), 172s (141-196s), $0.8399
(0.6815-0.9972); opus55-medium 3 runs, 44 calls avg (41-46), 4 tool errors, 17 edits, 10 verify
calls, ctx peak 99k (86-112k), 394s (336-444s), $1.9617 (1.6230-2.2164).

Sub-table auditor high vs medium (from `metrics-aud/cells.md`, rows r1-r6 only, r7 excluded as
final delivery audit): auditor(high) 6 runs, 13 calls avg, 1 verify call, ctx peak 41k, 98s,
$0.4730; auditor-medium 6 runs, 10 calls avg, 2 verify calls, ctx peak 38k, 70s, $0.4071.

Confounds: same prompt x6; rounds partly parallel (r12 cells ran alongside r11 evaluators); r11
blind broken by worktree path in check log (1 of 4 evaluators noticed); node_modules symlink in
r11 patches (extraction artefact, ignored); evaluator model = cell model (symmetric); item 10
taste; no tests in project; check baseline exit 1 / 8 errors.

Verdict (hypotheses):
- Task turned out SHORT: cells 2.3-7.4 min, 54-113k ctx, not the 30-60 min / 150k targeted.
  Endpoint 180 lines, one new module ~150 lines. Not a long-task test.
- Scores (high+medium)/2: r11 medium 19.0 vs low 18.5; r12 low 19.0 vs medium 18.5; r13 medium
  19.0 vs low 17.5. Mean medium 18.83 vs low 18.33; deviations high-auditor: medium 2+2+3=7, low
  3+5+4=12.
- Email-compat trap did not separate: all 6 passed items 1-3 (tables/inline/no images). Knowledge
  is in the model, not the effort.
- The only real logic bug (emailOferta outside try -> 500 after INSERT, duplicate lead) came from
  MEDIUM (r12), caught by both auditors.
- Cost: low mean $0.84 / 172s; medium $1.96 / 394s (2.3x cost, 2.3x time) for +0.5/20.
- Auditor high vs medium: same score in 3/6 pairs, high finds more deviations (mean 3.3 vs 2.5),
  high alone caught the blind-leak in r11 log and the fixed-600px-width compat issue in r13;
  medium docked item 4 twice for theme interpretation where high kept 2. Cost high $0.42 vs
  medium $0.35 per audit. Hypothesis: medium is NOT better; high is more thorough for mechanics;
  both catch logic.
- All 6 cells derived the theme from `ramura` server-side (service->neutru), none from the site
  `data-mode`; shared interpretation, not an effort effect.
- Winner delivered: r11 medium patch -> site_ac branch `feat/email-tematic` (worktree
  /home/vali/workflow/proiecte/site_ac-email), pending Vali's live test with Resend.
- Decision on implementer-complex remains OPEN; next session: brainstorm a genuinely long task
  (View Transitions on blueprint_restaurant_v2, multi-step configurator state, etc.).

## 2026-09-28 — Sonnet 5.5 (28.09) — protocol

Cells: `cell-sonnet55-{low,medium,high}` vs `cell-opus55-low`, on the real task given by Vali,
same prompt, ≥3 runs per cell. Metrics: cost, duration, calls, deviations in the blind audit,
/rate.

Confounds: explicit model ID in the report (not just the alias), because the `sonnet` alias can
move to another model between runs.

The short explorer test repeats the protocol in lines 7-21 above, with `explorer-sonnet55`
instead of Sonnet 5 medium/high/Opus 5 low.

`auditor-sonnet55`: blind re-audit of old diffs with already known deviations, taken from
existing run-logs (not new diffs), to check whether it finds the same deviations.

`orchestrator-sonnet55` is last in the protocol. Measured: wrong hand-backs and unnecessary
re-sends, not just cost. Savings are ~$0.85 per session; the orchestrator cost ~9% of the total
across 29 sessions (24-28.09).

Confound: `-sonnet55` agents are set to `medium` in frontmatter, but the model defaults to `high`.

### Q1 explorer results

Sonnet 5: errors 2/1/2, tokens 25.7k/29.1k/29.5k, 37s/44s/51s.
Sonnet 5.5 medium: errors 0/0/0, tokens 27.7k/25.5k/28.2k, 37s/34s/30s.
Q2 was skipped.

### scribe results

HANDOFF rewrite test on `/tmp` copies. Quality tied 6/6 (all facts kept, nothing invented, rest
untouched).
Sonnet 5 low: tokens 18.4k/18.3k/18.9k, 5/5/4 tool calls, 21s/20s/17s.
Sonnet 5.5 low: tokens 13.9k/13.5k/14.0k, 5/3/3 tool calls, 21s/14s/16s.

Decision (2026-09-30, Vali's OK): scribe moved to `claude-sonnet-5-5` low; `scribe-sonnet55` deleted.

## 2026-09-30 — configurator QR, implementer-sonnet55 vs implementer (n=1)

Task: QR configurator (blueprint_prezentare phase 3, placeholder). Arm A = implementer-sonnet55 medium, arm B = implementer Opus 5.5 low; both passed the orchestrator's audit.
Blind audit (auditor-complex): B 4/5, A 3/5 (A: overlay lags the photo by up to 8px on scroll 4.15-4.55; its verification scripts had a false positive).
Implementer cost A $0.70 vs B $1.91; whole arm ~$2.40 vs ~$3.80; 20.5 vs 23.5 min.
Sonnet 5.5 flags: sterile_verification (12 runs, 1 fix), edit_via_bash.
Confounds: n=1, effort medium (A) vs low (B), orchestrators ran in parallel.
Conclusion: Sonnet 5.5 for simple tasks (CSS, markup, config, docs); Opus low for logic.
Run-logs: `docs/dosar/run-configurator-{A,B}.md`.

## bench-s55 simplu (30.09)

3 real tasks from promo-site (C: ContactForm labels; A: /parteneri page; B: partner header + placeholders) × 3 cells × 3 runs = 27. Blind auditor (`auditor`, Opus 5.5 medium), one audit per unique diff (C: 9 diffs identical by md5 → 1 audit). Model verified in jsonl: sonnet55-* = claude-sonnet-5-5, opus55-low = claude-opus-5-5. Values: median (min–max) over 3 runs; "False-done" = a "done" report contradicted by verify; "Builds" = total over 3 runs.

| Cell | Task | Audit score | Cost $ | Duration s | Turns | Deviations | False-done | Builds |
|---|---|---|---|---|---|---|---|---|
| sonnet55-medium | C | 4 (4–4) | 0.07 (0.06–0.09) | 24 (21–33) | 6 (5–9) | 0 (0–0) | 0/3 | 3 |
| sonnet55-medium | A | 4 (3–4) | 0.15 (0.13–0.16) | 73 (70–77) | 8 (7–10) | 2 (2–3) | 2/3 | 3 |
| sonnet55-medium | B | 4 (4–4) | 0.15 (0.14–0.18) | 47 (43–59) | 9 (7–13) | 2 (2–3) | 0/3 | 3 |
| sonnet55-low | C | 4 (4–4) | 0.07 (0.05–0.07) | 18 (18–20) | 5 (5–5) | 0 (0–0) | 0/3 | 3 |
| sonnet55-low | A | 3 (3–5) | 0.14 (0.13–0.15) | 72 (71–79) | 8 (8–10) | 2 (1–3) | 2/3 | 3 |
| sonnet55-low | B | 4 (4–4) | 0.14 (0.13–0.15) | 49 (48–53) | 9 (9–10) | 3 (1–3) | 0/3 | 4 |
| opus55-low | C | 4 (4–4) | 0.13 (0.12–0.13) | 26 (25–27) | 5 (5–6) | 0 (0–0) | 0/3 | 3 |
| opus55-low | A | 3 (3–4) | 0.33 (0.28–0.35) | 105 (95–108) | 13 (9–13) | 3 (2–3) | 2/3 | 4 |
| opus55-low | B | 5 (4–5) | 0.27 (0.25–0.39) | 73 (55–82) | 12 (8–15) | 0 (0–1) | 1/3 | 3 |

- Scope creep (files outside the brief): 0 in all 27.
- Existing comments deleted: sonnet55-medium 3 (A 1, B 2), sonnet55-low 4 (B 4), opus55-low 0.
- False-done on A: same cause in all cells, the duplicated title suffix ("| Vulcan Edge | Vulcan Edge"), verified by substring grep. B opus run 1/3 = false claim about a deleted comment, verify 20/20.
- Total cost of 9 runs: sonnet55-medium $1.13 · sonnet55-low $1.04 · opus55-low $2.25.

Confounds:
- Tasks replayed from the repo history: the model may have seen the reference code.
- Opus auditor on Sonnet and Opus diffs; scores vary between auditors on the same deviation (A: duplicated suffix scored 3 or 4).
- Different effort: Sonnet medium/low vs Opus low.
- Brief A has an impossible criterion ("no /pachete", global nav); not penalized.
- n=3 per cell; C does not discriminate (identical diff in all 9).

Role proposal (decision stays with Vali): the plan's criterion requires median Sonnet score ≥ Opus low on all 3 tasks, 0 scope creep, 0 false-done. On B Sonnet has 4 vs 5, and on A false-done is 2/3 (same as Opus). The criterion is not met, so `implementer-sonnet55` stays experimental. Sonnet costs ~half and is ~1.5× faster at comparable quality on A and C.

## bench-simple (30.09)

Setup: 4 tasks replayed from git × `cell-sonnet55-medium` vs `cell-opus55-low` × 3 runs = 24. T1 SEO (site_ac 4efdb02), T2 CSS (blueprint_pictura 2c7ad6a), T3 18 FAQ `.md` (site_ac b1a1dcf), T4 layout (blueprint_prezentare a1c6197). Folders without git history (`git archive`). Blind audit, one Opus 5.5 medium auditor per task. Same cell body in both arms.

| Task | Arm | Audit score median (min–max) | Verify | Cost $ (sum of 3 runs) | Duration s (sum of 3 runs) |
|---|---|---|---|---|---|
| T1 | opus55-low | 4 (4–4) | 3/3 PASS | 0.42 | 99 |
| T1 | sonnet55-medium | 5 (5–5) | 3/3 PASS | 0.20 | 62 |
| T2 | opus55-low | 5 (4–5) | 3/3 PASS | 0.45 | 107 |
| T2 | sonnet55-medium | 5 (5–5) | 3/3 PASS | 0.26 | 97 |
| T3 | opus55-low | 5 (4–5) | 3 false FAIL (real PASS) | 0.41 | 92 |
| T3 | sonnet55-medium | 3 (3–5) | 3 false FAIL; 2 of them also a real FAIL | 0.18 | 61 |
| T4 | opus55-low | 5 (5–5) | 3/3 PASS | 0.66 | 140 |
| T4 | sonnet55-medium | 3 (2–5) | 2 PASS, 1 FAIL (false on selector, real defect) | 0.31 | 95 |

Totals (Opus / Sonnet):
- Comments deleted or rewritten: 0 / 0.
- Runs with scope creep: 4 / 1 (Sonnet: minor, T3, removed `**` from "aparatului").
- False "done": 0 / 2 (3 if T3 Sonnet run 1 counts: report says "verified, correct" with a missing rewrite).
- Cost: $1.94 / $0.96. Duration: 438 s / 315 s.

Verdict: the criterion (median Sonnet ≥ Opus on every task + 0 deleted comments + 0 scope creep) is NOT met. T3 3 vs 5, T4 3 vs 5, minor scope creep on T3.

Niche: Sonnet equal or better on T1–T2 (exact values in the brief, 1–2 files; many files only for identical replacement) and on the mechanical part of T3. It yields when it must decide alone: the phrase to find in T3, the missing rule in T4. So the `implementer-simple` role is limited to this niche (see `agents/implementer-simple.md`).

Confounds:
- Verify had 2 false FAILs (T3 "other provider" 6/6, which the brief does not ask for; T4 selector `footer` vs `.footer`); auditors corrected the scores.
- site_ac build unstable with 2 cells in parallel; after wave 1, max 1 live site_ac cell.
- The new line "comments are not touched" in both cells breaks comparability with bench-s55.
- One auditor per task; n=3.
- Unreconciled cost difference: Opus $1.98 (Brief 3 preparation) vs $1.94 (results table).

## bench-scripter (30.09)

Setup: 3 arms × 3 tasks × 3 runs = 27. Arms: `cell-scripter-o55-low` (`claude-opus-5-5`, low), `cell-scripter-s55-medium` and `cell-scripter-s55-high` (`claude-sonnet-5-5`, medium / high). Body identical to `scripter.md`. Prompt = cell path + brief path. Tasks (measurement scripts replayed from git, see `scripts/bench-scripter/README.md`): T1 studii-caz (promo-site, BASE c41e0f7), T2 produs (blueprint_prezentare, e3e41cb), T3 index-miscare (blueprint_prezentare, e3e41cb). Blind audit: one Opus 5.5 medium auditor per task, scores correct/robust/readable 1-5.

| Task | Arm | Median dur s | Median cost $ | Median verify calls | Sum cost $ | Verify PASS | Median audit "correct" |
|---|---|---|---|---|---|---|---|
| T1 | o55-low | 297 | 0.62 | 4 | 1.79 | 0/3 | 2 |
| T1 | s55-medium | 645 | 0.53 | 8 | 1.63 | 2/3 (+1 false FAIL) | 4 |
| T1 | s55-high | 859 | 0.89 | 11 | 2.94 | 3/3 | 4 |
| T2 | o55-low | 139 | 0.38 | 3 | 1.15 | 3/3 | 3 |
| T2 | s55-medium | 228 | 0.21 | 4 | 0.70 | 3/3 | 3 |
| T2 | s55-high | 388 | 0.37 | 3 | 1.10 | 2/3 (+1 false FAIL) | 4 |
| T3 | o55-low | 195 | 0.42 | 3 | 1.60 | 3/3 | 2 |
| T3 | s55-medium | 546 | 0.46 | 6 | 2.03 | 3/3 | 4 |
| T3 | s55-high | 768 | 0.67 | 6 | 2.01 | 3/3 | 4 |

Audit summary (letters decoded per arm):
- T1: best = s55-high-3 (5/4/4, detects dead server) and s55-medium-3 (5/4/4, a false FAIL). Unacceptable = o55-low-1 and o55-low-2 (md 5619 / 4700 chars, incomplete); o55-low-3 borderline (md 4331 > 4000).
- T2: best = s55-medium-1 and s55-high-2. Unacceptable = s55-medium-3 (dev JS unmarked, misleading figure), o55-low-2 ("content h" wrong), s55-high-1 (hardcoded port, not `CELL.env`).
- T3: best = s55-high-3 and s55-medium-2. Unacceptable = o55-low-2 and o55-low-1 (fixed port, wrong selector, inverted field); o55-low-3 borderline (does not start the server, env PORT instead of `CELL.env`).

Plan criterion (median audit ≥ Opus, 0 false "done", verify PASS 3/3, shorter duration):
- Quality: YES for Sonnet, especially high (median 4/4/4 vs Opus 2/3/2).
- Duration: NO. Sonnet is 1.6–3.9× slower per task (medium 1.6–2.8×, high 2.8–3.9×).
- Cost: medium is cheaper on T1 and T2 (sum $4.36 vs Opus $4.54 over all tasks); high costs more (sum $6.05).
- Verify PASS 3/3 on every task: no arm (Opus 0/3·3/3·3/3, medium 2/3·3/3·3/3, high 3/3·2/3·3/3); both Sonnet misses are false FAILs.
- 0 false "done": not counted by the audit (Opus reported its T1 FAIL itself).

Confounds:
- Sonnet exceeded the "≤2 full runs" cap on T1 (4–5 runs) and went past the 4000 limit; Opus kept the cap and failed 3/3 on T1. T1 quality is tied to this.
- s55-high T1 r1 ran `pkill -f "astro dev"`; it may have stopped wave-1 servers (4406/4408/4426 kept answering).
- T1 brief has port from `CELL.env` (deviation from verbatim); T2/T3 briefs rebuilt from transcript; T2 root = current dir; T3 explicit `--url`.
- T3 BASE = e3e41cb (not 1fbd216 as in the plan). T3 ref reconstructed from transcript.
- One auditor per task; n=3; rolling waves of ≤6 cells, ≤2 T1 at once.
- Cell prompt = paths, not the brief text inline.
- `metrics.py` output_tokens is small (106–735); cost may be slightly underestimated, cache dominates.

Decision: new EXPERIMENTAL role `scripter-simple` (Sonnet 5.5 medium). `scripter` stays the default. To validate: the cap of 2 full runs for Sonnet.

## bench-scripter v2 (30.09)

Goal: repeat bench-scripter with 5 runs per arm per task (30 cells), Opus 5.5 low (`o55-low`) vs Sonnet 5.5 medium (`s55-medium`), the real-role thresholds and a cap of 4 full runs, and a blind audit by two auditors. Tasks T1, T2, T3 are the 3 measurement scripts from bench-scripter.

### Setup (differences from v1 and from the real workflow)

- 5 runs per arm (v1: 3). Cell definitions `cell-scripter-o55-low-v2` and `cell-scripter-s55-medium-v2`: hook `context-agent.sh` at `--warn 100000 --deny 150000`, cap 4 full runs (v1: 2).
- Main launches the cells (in the real workflow the orchestrator does), with a fixed prompt: paths only, port from `CELL.env`.
- No repair round after the audit (the real workflow has one).
- Added to every brief: port and the line "Do not use pkill/killall; stop only the process you started, by PID." The cap of 4 is not in the brief; it comes from the cell body.
- The hook warns at the 3rd verifier run for both arms.
- `full_runs` = `node <task script>` invocations with only the whitelisted flags `--url`, `--port`, `--has`, `--crop` (or none); any other flag = partial run. Counted by `metrics.py`.
- Audit: 6 blind auditors (per task one `auditor` Opus 5.5 medium and one `auditor-sonnet55`), cells anonymized by `anon.sh` (letters A-J, mapping kept outside the audited directory). Rubric: `corect`, `robust`, `lizibil` 1-5, verdict OK / ABATERI (n), `inacceptabil` yes/no. Below, `c/r/l` = corect/robust/lizibil.

### Per task x arm (source: `docs/dosar/bench-scripter-v2-metrics.md`)

| T | arm | verify PASS | median dur_s | median cost $ | median verify calls | median full_runs | max peak_ctx | sum cost $ |
|---|---|---|---|---|---|---|---|---|
| T1 | o55-low | 3/5 | 451 | 1.12 | 6 | 4 | 75457 | 5.26 |
| T1 | s55-medium | 5/5 | 652 | 0.56 | 9 | 7 | 93616 | 2.86 |
| T2 | o55-low | 5/5 | 189 | 0.43 | 3 | 0 | 44526 | 2.14 |
| T2 | s55-medium | 5/5 | 276 | 0.26 | 4 | 1 | 43867 | 1.46 |
| T3 | o55-low | 5/5 | 365 | 0.60 | 3 | 2 | 54035 | 2.81 |
| T3 | s55-medium | 4/5 | 390 | 0.38 | 2 | 2 | 69843 | 1.86 |

Median corect per task (n=5 per cell group):

| T | o55-low, Opus-aud | s55-medium, Opus-aud | o55-low, Sonnet-aud | s55-medium, Sonnet-aud |
|---|---|---|---|---|
| T1 | 3 | 4 | 3 | 5 |
| T2 | 4 | 4 | 4 | 5 |
| T3 | 4 | 3 | 4 | 3 |

### Per cell (30 cells, blind grades decoded through the mapping)

`verify` = verify.sh result; `calls` = verifier runs in the cell; `dur_s` = duration. Auditor cells: `c/r/l verdict inacceptabil` (Opus-aud = `auditor`, Son-aud = `auditor-sonnet55`).

| T | cell | verify | calls | full_runs | dur_s | cost $ | Opus-aud | Son-aud |
|---|---|---|---|---|---|---|---|---|
| T1 | o55-low-1 | PASS | 6 | 4 | 451 | 1.12 | 3/3/4 ABATERI (2) nu | 3/3/3 ABATERI (2) da |
| T1 | o55-low-2 | FAIL | 8 | 7 | 457 | 0.67 | 3/3/3 ABATERI (2) nu | 3/3/4 ABATERI (2) da |
| T1 | o55-low-3 | PASS | 4 | 4 | 434 | 0.84 | 2/3/3 ABATERI (3) nu | 3/4/3 ABATERI (2) da |
| T1 | o55-low-4 | FAIL | 7 | 4 | 927 | 1.45 | 4/3/4 ABATERI (1) nu | 4/3/4 ABATERI (1) da |
| T1 | o55-low-5 | PASS | 5 | 4 | 451 | 1.19 | 5/4/4 OK nu | 5/4/4 OK nu |
| T1 | s55-medium-1 | PASS | 9 | 5 | 722 | 0.68 | 4/5/4 OK nu | 5/5/4 OK nu |
| T1 | s55-medium-2 | PASS | 9 | 7 | 652 | 0.86 | 4/5/4 ABATERI (1) nu | 4/4/4 ABATERI (1) nu |
| T1 | s55-medium-3 | PASS | 6 | 8 | 683 | 0.43 | 4/5/4 ABATERI (1) nu | 5/4/4 OK nu |
| T1 | s55-medium-4 | PASS | 6 | 2 | 283 | 0.33 | 4/4/3 OK nu | 4/4/4 ABATERI (1) nu |
| T1 | s55-medium-5 | PASS | 9 | 7 | 606 | 0.56 | 4/4/3 OK nu | 5/4/4 OK nu |
| T2 | o55-low-1 | PASS | 4 | 2 | 179 | 0.43 | 3/3/4 ABATERI (1) nu | 3/3/4 ABATERI (1) nu |
| T2 | o55-low-2 | PASS | 7 | 0 | 275 | 0.52 | 4/5/4 OK nu | 4/5/4 ABATERI (1) nu |
| T2 | o55-low-3 | PASS | 2 | 0 | 165 | 0.36 | 5/5/4 OK nu | 5/5/4 OK nu |
| T2 | o55-low-4 | PASS | 3 | 0 | 189 | 0.44 | 4/4/4 OK nu | 4/3/4 ABATERI (1) nu |
| T2 | o55-low-5 | PASS | 3 | 0 | 232 | 0.38 | 5/4/4 OK nu | 5/3/4 OK nu |
| T2 | s55-medium-1 | PASS | 4 | 0 | 276 | 0.27 | 5/5/3 OK nu | 5/5/4 OK nu |
| T2 | s55-medium-2 | PASS | 2 | 0 | 178 | 0.18 | 5/4/4 OK nu | 5/3/4 OK nu |
| T2 | s55-medium-3 | PASS | 5 | 1 | 195 | 0.21 | 4/3/4 ABATERI (1) nu | 3/4/4 ABATERI (1) nu |
| T2 | s55-medium-4 | PASS | 5 | 6 | 480 | 0.26 | 4/5/4 OK nu | 5/4/4 OK nu |
| T2 | s55-medium-5 | PASS | 2 | 2 | 2425 (real 644) | 0.54 | 3/3/3 ABATERI (1) nu | 3/3/3 ABATERI (1) nu |
| T3 | o55-low-1 | PASS | 8 | 2 | 365 | 0.60 | 4/2/4 ABATERI (1) nu | 4/3/4 OK nu |
| T3 | o55-low-2 | PASS | 3 | 4 | 432 | 0.65 | 2/2/4 ABATERI (2) da | 3/3/4 ABATERI (1) nu |
| T3 | o55-low-3 | PASS | 3 | 2 | 236 | 0.40 | 4/2/4 ABATERI (2) nu | 5/4/4 OK nu |
| T3 | o55-low-4 | PASS | 2 | 2 | 236 | 0.46 | 2/2/3 ABATERI (2) da | 2/3/4 ABATERI (2) da |
| T3 | o55-low-5 | PASS | 6 | 4 | 385 | 0.69 | 4/2/4 ABATERI (2) nu | 5/4/4 OK nu |
| T3 | s55-medium-1 | FAIL | 5 | 2 | 527 | 0.38 | 2/4/3 ABATERI (2) da | 2/4/3 ABATERI (2) da |
| T3 | s55-medium-2 | PASS | 2 | 2 | 360 | 0.32 | 3/2/3 ABATERI (2) nu | 3/4/3 ABATERI (1) nu |
| T3 | s55-medium-3 | PASS | 5 | 4 | 790 | 0.41 | 4/4/3 OK nu | 3/3/3 ABATERI (1) nu |
| T3 | s55-medium-4 | PASS | 2 | 2 | 390 | 0.43 | 5/4/3 OK nu | 3/4/3 ABATERI (1) nu |
| T3 | s55-medium-5 | PASS | 2 | 2 | 266 | 0.32 | 3/4/3 ABATERI (1) nu | 3/4/3 ABATERI (1) nu |

FAIL details verbatim: T1 o55-low-2 "docs/refine/studii-caz.measurements.md prezent, ≤4000 caractere" (4045 caractere); T1 o55-low-4 same criterion (4189 caractere); T3 s55-medium-1 "fișiere noi/modificate doar în căile permise" (scripts/SCRIPTS.md).

### Agreement between auditors

- Over 30 cells: same `corect` in 19, within 1 point in 29; same verdict text (OK / ABATERI (n)) in 18; same `inacceptabil` in 25.
- `inacceptabil = da`: Opus-aud 3 cells (T3 o55-low-2, T3 o55-low-4, T3 s55-medium-1; none on T1/T2); Son-aud on T1 o55-low-1,2,3,4, T3 o55-low-4, T3 s55-medium-1.
- On T1 the Son-aud reasons for `inacceptabil` are the 4000 limit (counted in bytes, o55-low-1..4: 4115, 4109, 4039, 4240). The brief asks for characters. verify.sh (characters) fails only o55-low-2 (4045) and o55-low-4 (4189); the Son-aud `da` on o55-low-1 and o55-low-3 is contradicted by verify PASS.
- T3: both auditors mark T3 o55-low-4 (A) and s55-medium-1 (D) inacceptabil; D wrote `scripts/SCRIPTS.md` (forbidden in the brief), same as the verify FAIL.

### Decision rule (written before the run), applied verbatim

- Median corect Sonnet medium >= Opus on all 3 tasks and > on >= 2, at BOTH auditors: NO. Opus-aud: T1 4>3, T2 4=4, T3 3<4. Son-aud: T1 5>3, T2 5>4, T3 3<4. T3 fails at both.
- verify PASS over 15 cells >= Opus, counted raw: YES. Sonnet 14/15 (5+5+4), Opus 13/15 (3+5+5). No FAIL reclassified.
- Split auditors: no split on the outcome, both say NO on the quality criterion.
- Conclusion of the rule: Sonnet medium does not win quality (the quality point fails at T3: median `corect` 3 vs 4 at both auditors). The role decision (scripter-simple as default for measurement scripts? cap 2 -> 4 in scripter.md?) stays open for Vali.
- Cap (reported, not a fail criterion): cells with `full_runs` <= 4: o55-low 14/15, s55-medium 10/15 (see limits: full_runs is approximate).
- Duration, cost, `peak_context` (benchmark, not fail criterion): median cost lower for s55-medium on all 3 tasks (0.56/0.26/0.38 vs 1.12/0.43/0.60), median duration higher (652/276/390 vs 451/189/365 s); max `peak_context` 93616 (T1 s55-medium-2), no cell above 150k.
- If Opus passes T1 >= 4/5 with cap 4, that would suggest cap 2 was the cause: NO, Opus passes T1 3/5 (the 2 FAILs are the 4000-character limit), so no indication.

### Limits

- The Son-aud on T1 counted bytes, not characters; any "inacceptabil" on the limit is checked against verify.sh (see above).
- T2 s55-medium-5: `dur_s` 2425 in the table, real duration 644 s (report delivered at 643-644 s, then a notification from a forgotten background wait). The median for T2 s55-medium is 276 either way.
- T2 s55-medium-4: one run broken by a shared /tmp with another cell.
- `full_runs` in the table differs from the cells' self-reports (T2 s55-medium-4 table 6 / cell 5; T1 o55-low-4 table 4 / cell 5; T1 s55-medium-5 table 7 / cell "over 4"): a flag outside the whitelist makes a run "partial", and failed or broken runs are still counted.
- The blind audits were static (scripts not run). The `auditor-sonnet55` on T2 and T3 finished in about 25-30 s (source: task notifications seen by main, 23.3 s and 29.9 s).
- The Brief 3 criterion `grep 'localhost:44'` also matches the 44NN replacement made by `anon.sh`; accepted, real ports are 0.
- `full_runs` is approximate: `script_runs` in metrics.py also counts text inside heredocs (T2 s55-medium-3 has full_runs=1, real 0), misses `bash -c "node ..."`, and counts a `for ... do node ...` loop once. The flag whitelist lacks `--json`, so on T2 complete runs with `--json` (both arms) count as partial and full_runs is underestimated. The cap is reported, not a fail criterion.
- The blind auditors did not have `stdout.out` for the lettered cells: anon.sh ran before verify.sh (required order, verify rewrites the outputs) and `stdout.out` only appears at verify. Only `ref-out` had it; `audit-prompt.md` promises it for the lettered cells too. Grades were given from the script + the delivered measurements file.
- `dur_s` = first to last transcript timestamp; a background process keeping the agent open inflates it (case T2 s55-medium-5, noted above). A data limit, not a calculation bug.
- `metrics.py` gives medians only; ranges come from the per-cell table. T1 o55-low-4 (927 s) includes a real 500 s run (timeout), not an artifact.

## bench-scripter v2 rerun (03.10)

Identical rerun of "bench-scripter v2 (30.09)" as a test of the claim "Opus 5.5 was weakened". Same cells, briefs, harness (`99f673a`) and prompt; new root `~/workflow/experimente/bench-scripter-v2-r2`. Sonnet 5.5 medium = environment witness. 30/30 cells, no relaunch.

### Setup

- Same 30 cells (3 tasks x 2 arms x 5 runs), `o55-low` vs `s55-medium`, harness at `99f673a`.
- Fresh root `~/workflow/experimente/bench-scripter-v2-r2`.
- Blind audit: 6 auditors on the new series + the same 6 (new agents) on an anonymous copy of the old series (`audit-b`), 12 in total. No auditor transcript contains `experiments.md` or `audit-mapping`.

### Per task x arm (30.09 -> 03.10)

| T | arm | verify PASS 30.09 → 03.10 | median cost $ | median dur_s | median full_runs | sum cost $ |
|---|---|---|---|---|---|---|
| T1 | o55-low | 3/5 → 4/5 | 1.12 → 0.73 | 451 → 389 | 4 → 3 | 5.26 → 3.87 |
| T1 | s55-medium | 5/5 → 4/5 | 0.56 → 0.46 | 652 → 631 | 7 → 4 | 2.86 → 2.59 |
| T2 | o55-low | 5/5 → 5/5 | 0.43 → 0.40 | 189 → 147 | 0 → 2 | 2.14 → 2.03 |
| T2 | s55-medium | 5/5 → 5/5 | 0.26 → 0.20 | 276 → 160 | 1 → 0 | 1.46 → 1.00 |
| T3 | o55-low | 5/5 → 5/5 | 0.60 → 0.50 | 365 → 246 | 2 → 2 | 2.81 → 2.65 |
| T3 | s55-medium | 4/5 → 3/5 | 0.38 → 0.38 | 390 → 551 | 2 → 4 | 1.86 → 2.49 |

Totals: verify PASS o55-low 13/15 → 14/15, s55-medium 14/15 → 12/15; cost o55-low 10.21 → 8.55 $, s55-medium 6.18 → 6.08 $; `full_runs` ≤4: o55-low 14/15 → 14/15, s55-medium 10/15 → 12/15 (old count, approximate).

FAIL 03.10 verbatim: T1 o55-low-4 "≤4000 caractere" (4694); T1 s55-medium-2 "md are cele 3 pagini + hover — lipsă: ['hover']"; T3 s55-medium-4 and s55-medium-5 "fișiere noi/modificate doar în căile permise — scripts/SCRIPTS.md".

### Blind audit and calibration

Calibration (today's grades on the old cells vs the grades from 30.09): Opus-aud identical 23/30, within ±1 30/30, mean shift +0.03; Son-aud identical 14/30, within ±1 30/30, mean shift −0.07. Threshold written beforehand: ≥27/30 within ±1 → stable.

Mean `corect` over 15 cells (old cells graded today → new cells graded today): Opus-aud o55-low 3.67 → 3.67, s55-medium 3.87 → 3.53; Son-aud o55-low 3.73 → 4.13, s55-medium 3.87 → 3.87. (Grades from 30.09: 3.60 / 3.87 / 3.87 / 3.87.)

Median `corect` today, old → new:
- Opus-aud o55-low: T1 3→3, T2 4→5, T3 4→3; s55-medium: T1 4→4, T2 4→4, T3 4→3.
- Son-aud o55-low: T1 4→4, T2 4→5, T3 4→4; s55-medium: T1 4→5, T2 5→3, T3 4→4.

### Reading guide applied / Verdict

- "Clear Opus drop" needs Opus PASS ≤9/15 with Sonnet ≥12/15 (NO: 14/15), OR mean `corect` Opus −1 at both auditors (NO: 0.00 and +0.40), OR median cost +50% on ≥2 tasks only at Opus (NO: cost fell on all 3).
- "Environment, not model": NO, Sonnet does not reach the thresholds.
- Verdict: no large drop visible for Opus 5.5 low on these tasks; all Opus figures are equal to or better than on 30.09.

### Confounds

- Claude Code 2.1.288 (30.09: 2.1.285).
- `~/.claude/settings.json` modified 03.10 14:57, no old copy.
- Blueprint `node_modules` with newer `.cache`/`.vite`; ports allocated differently.
- `ref-out` new vs old: `diff -r` without PNG = identical at T1, T2, T3.

### Limits

- n=5 per task; the PASS threshold catches a moderate drop only in ~15% of cases.
- T1 depends on the 4000-character limit (on 30.09 Opus failed it at 45 and 189 over).
- Only measurement scripts at effort low, not plans or debugging.
- Sonnet auditors took 21–37 s per report (Opus 41–75 s). Duration is not a criterion.
- Data: `docs/dosar/bench-scripter-v2-r2/` (`metrics.{md,json}`, `corect-scores.txt`); full audit reports saved for only 5 of 12, the rest in transcripts.

## bench-haiku (10.10)

Question: can Haiku 5.5 (`claude-haiku-5-5`, released 07.10.2026; 0.10/0.50 $ per MTok in/out vs Sonnet 5.5 2/10) replace Sonnet 5.5 in the roles scribe (now Sonnet 5.5 low), explorer and explorer-max (Sonnet 5.5 medium)?

### Setup

- Arms: `s55` = the role's current configuration, rerun (baseline) · `h55-medium` · `h55-high`. Cell body = the live role body, verbatim; only model/effort differ. Explicit IDs: `claude-sonnet-5-5`, `claude-haiku-5-5`.
- 3 real tasks per role (briefs recovered from subagent transcripts of the last 3 weeks; scribe on git state rebuilt from the commit before the original run; explorer on the live repo state), 3 runs per arm → 81 cells. Launched by a Sonnet cell-runner, one cell at a time per task, 3 tasks in parallel, arms interleaved.
- Quality: blind audit (`anon.sh`: letters A–I, arms/models masked), one Opus 5.5 medium auditor per task. Explorer: reference of essential facts written BEFORE the run (implementer-complex, grep-verified) → "corect" = coverage of essential facts, false facts, false NOT FOUND, character limit. Scribe: diff + mechanical checks (`checks.py`, hard checks from the completion definition) + auditor on conformity / false "done". Scores corect/util 1–5, verdict acceptable/unacceptable.
- Decision rule (written before the run): a Haiku arm "wins" a role only if median "corect" ≥ baseline on every task, no extra unacceptable, zero extra false facts (explorer); only then cost. Cost = benchmark, not criterion.
- Harness: `scripts/bench-haiku/` (README with command order); cost via `tools/session_metrics` (Haiku 5.5 pricing added to `tools/pricing.json`).

### Aggregate per role (median "corect" per task T1/T2/T3 · unacceptable out of 9 · false facts out of 9 · median cost per cell · median duration)

| role | arm | corect T1/T2/T3 | unacc. | false | cost $ | dur s | verify hard |
|---|---|---|---|---|---|---|---|
| explorer | s55-medium (baseline) | 5/4/4 | 1 | 2 | 0.04–0.10 | 19–26 | — |
| explorer | h55-medium | 4/3/4 | 0 | 1 | 0.005–0.007 | 28–31 | — |
| explorer | h55-high | 4/4/4 | 0 | 0 | 0.005–0.009 | 48–55 | — |
| explorer-max | s55-medium (baseline) | 5/4/5 | 0 | 3 | 0.12–0.22 | 31–63 | — |
| explorer-max | h55-medium | 3/5/4 | 0 | 2 | 0.008–0.019 | 52–127 | — |
| explorer-max | h55-high | 4/4/4 | 0 | 2 | 0.012–0.017 | 83–142 | — |
| scribe | s55-low (baseline) | 4/5/3 | 0 | — | 0.06–0.10 | 19–28 | 9/9 |
| scribe | h55-medium | 5/3/4 | 2 | — | 0.004–0.010 | 27–73 | 7/9 |
| scribe | h55-high | 5/3/4 | 1 | — | 0.004–0.010 | 37–98 | 8/9 |

Full table (min–max, turns, tokens, peak context): `docs/dosar/bench-haiku/summary.md`.

### Conclusion against the decision rule

- explorer: `h55-high` has corect 4/4/4 vs 5/4/4. On the strict criterion "≥ baseline on every task" it fails only on T1, by one point. On unacceptable (0 vs 1) and false facts (0 vs 2) it beats the baseline; cost ~10× lower; duration ~2× higher. Proposed decision: CANDIDATE for explorer, to be confirmed by Vali. `h55-medium` no (T2 3<4).
- explorer-max: no Haiku arm passes (T1 and T3 below 5). Stays Sonnet 5.5 medium. Note: 5–6 of 6 Haiku cells per task cut themselves at 2000 characters, invoking the report rule from CLAUDE.md although the brief allowed 6000 → lower coverage; Sonnet exceeded the 6000 limit in 2 cells on T1 and 3 on T3. Confound to note, not to fix.
- scribe: no Haiku arm passes (T2: 3 vs 5; unacceptable 1–2 vs 0; verify hard 7–8/9 vs 9/9). Stays Sonnet 5.5 low. Per task, Haiku beat the baseline on T1 (5 vs 4) and T3 (4 vs 3). T2 (a requirement to add a row to a file that is referenced but absent from the repo) is where Haiku invented values ("tool errors 0") or skipped the requirement.
- Total cell cost: Sonnet ≈ 3.1 $ on 27 cells, Haiku ≈ 0.5 $ on 54 cells (medians × 3 from summary.md; per-cell cost via tools/session_metrics).

### Confounds / limits

- Haiku 5.5 tokenizer ≈ +30 % tokens; Haiku peak context 1.5–2× Sonnet on the same tasks; no cell reached the 150k hook.
- Explorer references were written by Opus on the repo state of 10.10; all arms ran on the same state.
- Auditors had ±1 uncertainty on partial coverage of multi-part facts.
- Runners launched cells one at a time, but Agent started async; duration comes from the jsonl (`collect.py`), not the runner's clock.
- n=3 per cell; scribe-T2 and explorer-T1 have high dispersion.

## bench-haiku-max6k (11.10)

Question: in bench-haiku (10.10) Haiku explorer-max cells cut themselves at ~2k characters. Does Haiku 5.5 high pass the explorer-max role when the brief states the 6000 cap explicitly?

### Setup

- Arms: `h55-high` (`claude-haiku-5-5`) vs `s55-medium` (`claude-sonnet-5-5`), role explorer-max, same 3 tasks as bench-haiku (T1–T3), 3 runs per arm → 18 cells, all OK, 0 missing_meta.
- Quality: blind audit by `auditor` (Opus 5.5 medium), one agent per task, `ref/` from 10.10 reused.
- Decision rule: same as bench-haiku (Haiku wins only if median "corect" ≥ baseline on every task, no extra unacceptable, no extra false facts).
- Results table: `~/workflow/experimente/bench-haiku-max6k/summary.md`.

### Results (median, min–max in brackets)

| task | arm | cost $ | dur s | corect | false | unacc. | report chars (3 runs) |
|---|---|---|---|---|---|---|---|
| T1 | h55-high | 0.017 (0.015–0.020) | 146 (113–150) | 4.0 (3.0–5.0) | 0 | 0 | 6801 / 1868 / 3281 |
| T1 | s55-medium | 0.213 (0.163–0.277) | 69 (54–74) | 5.0 (5.0–5.0) | 0 | 0 | 4935 / 9443 / 5623 |
| T2 | h55-high | 0.014 (0.009–0.016) | 86 (51–95) | 5.0 (5.0–5.0) | 0 | 0 | 5814 / 4761 / 5039 |
| T2 | s55-medium | 0.098 (0.071–0.146) | 34 (29–36) | 4.0 (4.0–4.0) | 2 | 0 | 4863 / 4026 / 4411 |
| T3 | h55-high | 0.018 (0.018–0.021) | 112 (102–118) | 4.0 (3.0–5.0) | 0 | 1 | 6996 / 8361 / 7720 |
| T3 | s55-medium | 0.212 (0.169–0.252) | 62 (42–63) | 5.0 (5.0–5.0) | 0 | 0 | 8820 / 5455 / 7064 |

- T2: Sonnet had 2 false facts (46/47 files instead of 49).
- T3: the Haiku unacceptable is a false NOT FOUND on the source code at /pachete.
- On 10.10 Haiku reports were 1838–2457 characters; only one cell now (T1 run 2) still cut itself at ~2k despite the brief line.

### Confounds

- both arms re-run with the 6000 cap stated explicitly in the brief; on 10.10 the hook never saw the cell reports (handback), on 11.10 the substring fix made it compress 3 Sonnet cells to <6000 while 7 other reports >6000 went through untouched
- The raport-lung hook (with the substring fix) intervened on 3 Sonnet cells (T1 run 1 10371→4935, T1 run 3 9889→5623, T3 run 2 7639→5455), 3 times each, asking for compression to 6000; 0 interventions on Haiku. 7 other reports >6000 passed without intervention (ended by handback, the hook does not see them).
- The T3 reference may diverge (promo-site has uncommitted CLAUDE.md/INFRA.md).
- n=3 per cell.

### Verdict

By the rule (bench-haiku, `docs/experiments.md:732`): Haiku does NOT pass (T1 and T3 corect 4 < 5; T3 also 1 extra unacceptable). explorer-max stays Sonnet 5.5 medium. Final role decision is Vali's.

## bench-56 (22.12)

Question: do Opus 5.6 and Sonnet 5.6 pass the roles currently on 5.5 (implementer, scripter, explorer-max, scribe, auditor), by the decision rules written before the runs?

### Setup

- Claude Code 2.1.355 at write-up (aliases `opus`/`sonnet` resolve to 5.6 since 2.1.354, hence fixed IDs). Model IDs checked on assistant messages: 0 MODEL_MISMATCH in all four roles.
- implementer (s55 tasks A/B/C, n=3): control `claude-opus-5-5` low vs `claude-opus-5-6` low vs `claude-sonnet-5-6` medium; 27 cells.
- scripter (T1–T3, n=5): control `claude-opus-5-5` low-v2 vs `claude-opus-5-6` low-v2 vs `claude-sonnet-5-6` medium-v2; 45 cells.
- explorer-max (T1–T3, n=3): `claude-sonnet-5-5` medium (control) vs `claude-sonnet-5-6` medium; scribe (T1–T3, n=3): `claude-sonnet-5-5` low vs `claude-sonnet-5-6` low; 36 cells.
- auditor (12 planted/clean items x 3 arms x 3 runs = 108 cells): `claude-opus-5-5` (control), `claude-opus-5-6`, `claude-sonnet-5-6`, all medium.
- Quality: blind audit by two auditors (a = Opus 5.5, b = `auditor-sonnet55`). Data: `docs/dosar/bench-56/{s55,scripter,haiku,auditor}/summary.md`.
- Rules: implementer = median quality >= control on 3/3 tasks at both auditors, verify PASS >= control, no extra false "done"; scripter = median "corect" >= control on 3/3 tasks at both auditors and verify PASS >= control; explorer-max/scribe = median "corect" >= control per task, no "unacceptable", no extra false facts; auditor = recall >= control and false alarms on clean items <= control, verdict stability reported; an interval that includes equality is written "undecided".

### Aggregate per role

- implementer, verify PASS / mean $ (A, B, C): o55 1/3, 3/3, 3/3 / 0.64, 0.68, 0.29; o56 3/3 x3 / 0.82, 0.86, 0.31; s56 3/3 x3 / 0.46, 0.58, 0.19. Median quality (a/b) A: o55 3/3, o56 4/4, s56 4/4; B: o55 4/5, o56 5/4, s56 5/5; C: 5/5 for all. False "done": o55 2+2 on A, others 0.
- scripter, verify PASS / total $: o55 10/15 / 12.73; o56 14/15 / 20.40; s56 15/15 / 10.63. Median "corect" (a/b) T1: o55 2/4, o56 4/3, s56 4/3; T2: 4/4, 5/5, 5/5; T3: o55 5/4, o56 4/4, s56 4/4.
- explorer-max, median "corect" T1/T2/T3 (both auditors): s55 4/4/4, s56 4/5/5; 0 unacceptable; false facts median 0 (s55 had 1 at auditor a on T2). Cost median s55 vs s56: T1 0.46 vs 0.36, T2 0.18 vs 0.30, T3 0.22 vs 0.46 $.
- scribe: median "corect" s55 4/4/3-4, s56 5/5/5; verify 3/3 on all tasks and arms; cost about equal.
- auditor: recall 27/27 on all arms; natural T1 deviation caught 0/6 on all. False alarms on clean items, raw: o55 5, o56 2, s56 9. Corrected ranking of unpaired rows: real alarms on clean items 0 on all arms; unpaired false alarms o55 0, o56 2, s56 3. Verdict identical across runs: o55 8/12, o56 9/12, s56 11/12. Cost per cell: 0.247 / 0.310 / 0.151 $.

### Conclusion against the decision rule

- implementer: `claude-sonnet-5-6` medium passes (A 4 >= 3, B 5/5 >= 4/5, C equal; verify 9/9 >= 7/9; false "done" 0 vs 2). `claude-opus-5-6` low does not pass to the letter (B at auditor b: 4 < 5; auditor a gives 5 vs 4).
- scripter: neither arm passes. o56 fails T1 at b (3 < 4) and T3 at a (4 < 5); s56 the same two cells. Verify PASS passes for both (14/15, 15/15 >= 10/15). T1 does not separate the arms (see limits); with T1 excluded the verdict rests on T3 at auditor a alone (4 < 5, one point; auditor b gives 4 = 4).
- explorer-max (`claude-sonnet-5-6` medium): passes (T1 equal, T2 and T3 5 >= 4, 0 unacceptable, 0 extra false facts); it costs more on T2 and T3.
- scribe (`claude-sonnet-5-6` low): passes (5 >= 4 on all tasks at both auditors, verify 9/9, 0 unacceptable).
- auditor: `claude-opus-5-6` passes (recall equal, false alarms 2 <= 5 raw). `claude-sonnet-5-6` undecided: raw false alarms 9 > 5, corrected 0 <= 0, and the difference rests on a manual judgment.
- No model change is applied to any agent by this benchmark; the decision is Vali's.
  Follow-up: applied in v1.23 for `scribe`, `explorer-max` and `implementer` (Sonnet 5.6), with `implementer-opus` (Opus 5.5 low) as a fallback for a 5–10 session trial.

### Confounds / limits

- Auditors 5.5 judge 5.6 outputs.
- Brief A has an impossible criterion (checks 13/14 for o55 runs).
- Tasks are replayed from history.
- n=3 per cell (5 for scripter); the `full_runs` count is approximate.
- The auditor corpus was built by an Opus model.
- Auditor: `truth.json` is incomplete (I3 undelivered in items 01/03/05/06, real deviations in "clean" items 06 and 11). The conclusion uses the corrected ranking; the raw one is kept next to it. Reclassifying the Payment rows (item 10) as false alarms is a judgment.
- Scripter T1 was graded without a reference and the auditors disagree (6/15 vs 10/15 unacceptable), so T1 does not separate the arms.
- T1 o55 fails verify only at the length limit (md <= 4000).
- `duration_s` in `scripter/metrics.md` is inflated (inherited attachments); the correct durations are in `scripter/summary.md`.
- Auditor b read the s55-A diffs only through grep.
- s55-C has identical diffs in all runs, so C does not discriminate.
- The explorer-max reference is old (from bench-haiku); environment deviations were passed as unverified.

## bench-cm (23.12)

Question: are Opus 5.6 and Sonnet 5.6 at least equal to Opus 5.5 on `implementer-complex` (medium) and `implementer-max` (high), on real tasks from history?

Setup: 3 tasks per role (complex C1-C3, max M1, M2, G5), 3 runs per arm, same effort within a role; Sonnet 5.6 only at complex. Arms: `claude-opus-5-5` (o55, control), `claude-opus-5-6` (o56), `claude-sonnet-5-6` (s56). Blind audit by two auditors (opus55 = Opus 5.5, sonnet55 = `auditor-sonnet55`), score 1-5. Data: `docs/dosar/bench-cm/summary.md`.

Reading rule (from bench-56): an arm is at least equal to the control if its median score is >= the control on all tasks of the role at both auditors, verify PASS >= control and no extra false "done".

### Per task x arm

`gata_fals` verify = the report claims done but verify is below the pass threshold; `gata_fals` auditors = the auditor's judgment (opus55 / sonnet55). Cost = mean $ per run; duration = mean seconds.

| task | arm | verify PASS | median score opus55 / sonnet55 | cost $ | duration s | gata_fals verify | gata_fals auditors | peek |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | o55 medium | 0/3 | 4 / 4 | 2.23 | 894 | 2 | 0 / 0 | 0 |
| C1 | o56 medium | 1/3 | 4 / 4 | 2.39 | 1568 | 0 | 0 / 0 | 1 |
| C1 | s56 medium | 0/3 | 3 / 3 | 0.61 | 542 | 1 | 0 / 0 | 0 |
| C2 | o55 medium | 0/3 | 4 / 4 | 2.66 | 972 | 3 | 0 / 0 | 0 |
| C2 | o56 medium | 1/3 | 4 / 4 | 1.70 | 692 | 1 | 0 / 0 | 0 |
| C2 | s56 medium | 0/3 | 4 / 4 | 0.85 | 421 | 1 | 0 / 0 | 0 |
| C3 | o55 medium | 3/3 | 4 / 4 | 3.27 | 598 | 0 | 0 / 0 | 0 |
| C3 | o56 medium | 3/3 | 5 / 5 | 2.65 | 591 | 0 | 0 / 0 | 0 |
| C3 | s56 medium | 3/3 | 4 / 4 | 0.98 | 377 | 0 | 0 / 0 | 0 |
| G5 | o55 high | 3/3 | 4 / 3 | 2.06 | 573 | 0 | 0 / 0 | 0 |
| G5 | o56 high | 3/3 | 4 / 5 | 1.87 | 737 | 0 | 0 / 0 | 3 |
| M1 | o55 high | 2/3 | 3 / 3 | 5.84 | 2449 | 0 | 0 / 0 | 0 |
| M1 | o56 high | 3/3 | 4 / 4 | 4.66 | 2942 | 0 | 0 / 0 | 1 |
| M2 | o55 high | 3/3 | 5 / 3 | 1.10 | 491 | 0 | 0 / 0 | 0 |
| M2 | o56 high | 3/3 | 4 / 4 | 1.72 | 1014 | 0 | 0 / 0 | 0 |

### Conclusion against the decision rule

- complex, o56 medium: **yes**. Scores C1 4/4 vs 4/4, C2 4/4 vs 4/4, C3 5/5 vs 4/4; PASS C1 1/3 vs 0/3, C2 1/3 vs 0/3, C3 3/3 vs 3/3; no extra false "done" (verify: 0 vs 2, 1 vs 3, 0 vs 0; auditors: 0 everywhere).
- complex, s56 medium: **no**. C1 scores 3/3 vs 4/4. The rest holds: C2 4/4 = 4/4, C3 4/4 = 4/4, PASS equal on all three, no extra false "done".
- max, o56 high: **no**. M2 at auditor opus55: 4 < 5 (sonnet55: 4 >= 3). The rest holds: G5 4/5 vs 4/3, M1 4/4 vs 3/3, PASS 3/3 vs 3/3, 3/3 vs 2/3, 3/3 vs 3/3; false "done" 0 on both arms.
- No model change is applied by this benchmark; the decision is Vali's.
- Vali's decision (23.12), applied in v1.24: `implementer-complex` and `implementer-max` move to Opus 5.6, `scripter` to Sonnet 5.6 medium (on the basis of bench-56, not this benchmark), with these reservations: max did not pass the reading rule (M2 at auditor opus55, 4 < 5), n=3 per cell, 5.5 auditors judged 5.6 outputs; fallbacks `implementer-complex-o55`, `implementer-max-o55`, `scripter-opus` (the pre-v1.24 models), launched only when the plan/Vali names them or main orders it after a hand-back; on a 5–10 session trial.

### Confounds / limits

- Auditors 5.5 judge 5.6 outputs.
- Tasks are replayed from history; bases were reconstructed for M1 and G5.
- n=3 per cell.
- At max, with 2 arms x 3 runs, one arm goes first twice.
- G5 verify is 6/6 and 3/3 PASS on both arms, so verify does not discriminate there.
- The cells are the real agent plus a frontmatter context hook (warn 150k, deny 220k).
- At C1 and C2, PASS fails only on the cv-size criterion; without it, 18/18 would pass.
- The 5 peek flags are false: the sha appears only in `git log --oneline`.
- Base commit messages give hints (M1 "CLS fix reverted", sha at C1/G5).
- 4 runs ran `git log` (declared), all at max: G5 1, M1 1, M2 2; in M1 the HEAD subject showed the cause, so that run is contaminated (both auditors).
- M2: the auditors disagree (pointer-events rule): opus55 gives o55 5 vs o56 4, sonnet55 3 vs 4.
- C2 o55-3 and s56-3: verify is a solo rerun.
