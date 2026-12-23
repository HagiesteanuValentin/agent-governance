Polish the target: $ARGUMENTS
Format: /polish [auto] <component | section | page | site> [dev-url] [lead=opus|expert]. No
arguments → ask for the target. `auto` counts only as the FIRST token of the arguments (the
rest is multi-line prose).

Tier (first thing you do, before step 1): print one line `tier: section|page|site`.
section = a component, an element or one section; page = a whole page or ≥2 sections;
site = ≥2 pages or "site". Every prompt to the explorer, the scripter (brief-0) and the lead
carries the tier's numbers, written out explicitly. A number given by the operator in the
arguments wins and is sent to ALL steps.

| | section | page | site |
|---|---|---|---|
| dossier | 3,000 | 10,000 | 24,000 |
| measurements | 3,000 | 12,000 | 30,000 |
| plan soft / hard | 12,000 / 15,000 | 25,000 / 30,000 | 45,000 / 55,000 |
| reads beyond the dossier | 5 × 80 lines | 10 × 80 | 20 × 80 |
| operator summary | in the report | file `docs/polish/<slug>.summary.md` ≤4,000 | file ≤7,000 |
| implementation briefs | 3 | 6 | 12 |

`auto` mode (exception to "/rate and /handoff are run by the operator"): no
AskUserQuestion; on the lead's questions take the recommended/default option; approve MUST,
SHOULD, COULD and MAYBE, except items that break the site or leave the theme (list them in
the final report); the summary is shown anyway; at the end run `/rate N` with the mark from
the scale in `commands/rate.md` (5 only if what was proposed was delivered and the audit is
OK) and the word "auto" in the note, then `/handoff`.

You (main) do NOT read the target's code and do NOT propose items off the top of
your head. The flow, in order:

1. Preparation (no agents). Plan path: `docs/polish/<target-slug>.md`. If the file already
   exists → this is round 2: skip to step 6; exception: `lead=` given explicitly (stay here).
   "Different direction" goes to step 6 FIRST, which renames the plan to `.v<n>.md` (otherwise
   the second design-lead overwrites v1), then comes back here with signal (c).
   Gather for the brief: the target exactly as the
   operator said it, the URL, the paths of the sources of truth that exist (CLAUDE.md,
   docs/DECISIONS.md, PATTERNS.md, docs/RECIPES.md), the breakpoints from CLAUDE.md if you
   know them. Concepts path: `docs/polish/<target-slug>.concepts.md` (only the expert uses
   it).
   Choosing the design lead, BEFORE any explorer. `lead=` forces it. Otherwise
   `design-lead-expert` (Opus 5 xhigh, two phases) on ≥1 signal: (a) the target is a site / whole page or the
   request is about direction ("premium", "identity", "atmosphere", "I don't like it"), with
   no concrete defect named; (b) material, texture, image, blend, mask; (c) round 2 after
   "different direction"; (d) ≤1 relevant section found in DECISIONS/PATTERNS (the target is
   not constrained). `design-lead` (opus) on: component/section with existing patterns;
   objective defects named by the operator (contrast, spacing, overflow, states, a11y). Mixed
   signals → opus. Write one line: "Design lead: <opus|expert> — <reason>"; the reason goes
   into the brief, on the `Lead:` line.
   Then choosing the ROUTE: the long route (2a-2c) when the lead is expert OR the target is a
   site / whole page / the grep does not give a clear list of paths; the short route (step 2,
   as today) only for opus on a component/section with ≤6 clear files.
   The target's paths — ONLY on the short route (on the long route step 2a pulls them):
   get them cheaply, without reading code (`ls`, `grep -rl <name>` — file
   lists only) and go straight into the brief; the design-lead reads
   the code itself, so that it has file:line evidence. You are also the one who names in the
   brief the relevant SECTIONS from DECISIONS / PATTERNS / RECIPES (the headings); the
   design-lead does not read the docs in full.
   If the target does not name the page ("this page", "here", a component without a page) →
   ask for the page with AskUserQuestion IMMEDIATELY, before any agent.
2. Design lead. Two routes, per the choice from step 1. Either way: a single design lead.
   Every brief to a design lead starts with the operator's prompt word for word, no
   paraphrase — the expert decides from it whether there is a request for freedom.
   SHORT ROUTE — a single run of the `design-lead` agent. Brief: the goal in one sentence, the
   target, the paths, the plan path, the sections from the sources (headings),
   the URL, breakpoints. The design-lead does not have the Agent tool and does not delegate.
   Ask it for the file in its fixed format. Do not ask it for code. Ceilings in the brief
   (either route, either lead): the tier's plan soft/hard, reads beyond the dossier and
   operator summary values, written out as numbers. Plus:
   screenshots at 3 widths (the mandatory ones from CLAUDE.md, e.g. 320/390/1200), the states
   (error/success/no-JS/reduced-motion) only where the code or the resting screenshot shows a
   symptom, the measurements through a batch script, not a tool call per element; ~40 turns
   for one page, not 80. Its "before" numbers are the reference for every brief — they are
   not re-measured.
   You also ask it for the reusable verification script `scripts/verify-<slug>.mjs` (contents:
   the "Task with several briefs" rule from CLAUDE.md); the briefs do not rewrite it, they
   only run it.
   Any item that proposes a new technique on an existing asset (cutout from a mask, blend,
   image retouching, filter) gets a 5-minute PROOF on the real file, with the result in the
   item; otherwise the item is marked "feasibility unproven" and main treats it
   as a question, not as an item.
   Every design-lead brief (either lead) includes the line: "If the arguments name only the
   target (no constraints), you have full freedom within the brand/design sources; the
   operator writes only the target and what must NOT change."
   LONG ROUTE — 2a, then 2b ∥ 2c, then 2d; no text from you between them:
   2a. `explorer` → writes `docs/polish/<slug>.dossier.md` (≤ the tier's dossier cap): the target's
       paths with line counts, direct imports (one level), for every relevant section from
       CLAUDE.md / DECISIONS / PATTERNS / RECIPES a `file:from-to`, the path of tokens/theme,
       URL, breakpoints, the screenshot recipe (the range from RECIPES). Paths and ranges
       only, zero copied content. Reports the path + 3 lines.
   2b. You do not launch the worker. Write `<scratchpad>/brief-0.md` with Write in one message
       and launch the `orchestrator` in the NEXT message, never in the same one. The worker is `scripter`
       (Sonnet 5.6 medium); it writes `scripts/verify-<slug>.mjs` (the "Task with several briefs"
       rule from CLAUDE.md; it accepts a subset of routes with `--paths`, and an over-long report
       never changes the exit code: full report to a file, summary on stdout), runs it, writes
       `docs/polish/<slug>.measurements.md` (≤ the tier's measurements cap:
       numbers at each width — positions, dimensions, contrasts, overflow — and the paths of
       the three `-small.png` screenshots). Takes the selectors from the dossier. Does not
       propose items. No URL → just the script with the screenshot part commented out and a
       "no live" line in the measurements. Plus the goal, files, done, verification, forbidden,
       and the line "measurement script, not a transformation: no dry-run/SCRIPTS.md,
       idempotent = same numbers twice". Launch ONE `orchestrator` in background with: the
       brief-0 path, run-log `docs/dosar/run-<slug>.md`, "a single brief", the prohibitions.
       No plan path — the plan does not exist yet.
   2c. ONLY when the lead is the expert: `design-lead-expert`, Phase A, launched in the SAME
       message as the 2b `orchestrator`. Brief: the operator's prompt word for word, the goal, the target, the dossier path, the path of
       `docs/polish/<slug>.concepts.md`, the plan path, the reason from `Lead:`, breakpoints.
       No measurements, no code paths, no copied sections — they are in the dossier. The
       exception to "one agent at a time" is declared here: the files are disjoint
       (scripter: `scripts/verify-<slug>.mjs`, `measurements.md`, screenshots; expert:
       `.concepts.md`), only the scripter runs a browser, neither depends on the other's
       result. On the first result notification write one line, no action; on the second move
       to 2d, in the same message.
   2d. `SendMessage` to the expert, on the agentId from launch 2c, ≤5 lines: "Phase B", the
       `measurements.md` path, the plan path. A finished subagent resumes automatically on
       `SendMessage`, with its full context (docs "Resume subagents"); do NOT launch a second
       `design-lead-expert` — that was yesterday's mistake (2 launches, 0 SendMessage).
       When the lead is `design-lead` (opus): 2a → 2b → then the design lead, in series, a
       single phase, no concepts; brief: the goal, the target, the paths of the two files, the
       plan path, the reason from `Lead:`, breakpoints.
       No URL: the scripter delivers the script with the screenshot part commented out and
       "no live" in the measurements; Phase B runs without screenshots.
3. Adversarial review (you). Read the plan file ONCE. Against:
   DECISIONS (rejected items reintroduced? ceilings?), the JS/CSS budget, the scope the
   operator asked for, the tier's plan cap (`wc -c` first), the dimensions checklist (a dimension marked "OK" without evidence →
   new item or question).
   Exception: when the operator's prompt asks for freedom ("don't play it safe", "wow"), an
   item marked `against DECISIONS §x — Vali decides` is NOT cut for DECISIONS; Vali decides at step 4.
   For each item: KEEP / CUT (one-line reason, move it to "Rejected") /
   MERGE / ADD (same format, with acceptance). Rewrite vague items with measurable
   acceptance. Edit the file directly with Edit, change "State: v2 main".
   Do not launch a second design-lead for this.
   The aesthetic guard is required by the design-lead's format, you do not add it: verify
   that every numeric acceptance has a guard in words; missing → ask for it in one
   SendMessage to the live design-lead.
   Plan from `design-lead-expert`: the review is ONLY against DECISIONS (with the exception above) / budget / the
   operator's scope / missing dimensions — you do not rewrite taste items. Plus four
   objective checks (not taste): a `## Synthesis` section exists; the backbone concept is not
   "the page as it is + fixes"; at least one MUST has `From:` = the backbone concept; every
   element from "What looks different" of the backbone that survived synthesis has an item
   (otherwise it goes to "Rejected", with a reason). Missing one → a `SendMessage` to the
   live expert (counts in the 3-messages-per-agent ceiling).
   On the long route (either lead), `READ BEYOND DOSSIER` non-empty → note it in the final
   report: the dossier was incomplete, fix the explorer's brief next time.
4. The operator's OK. You do NOT read `docs/polish/<target-slug>.md` (no `cat`, `sed`, or
   `wc`) to produce this summary. Plan from the expert: before the summary show the 3
   `SYNTHESIS:` lines from the report. Show the operator, verbatim, the SUMMARY FOR THE
   OPERATOR section from the design-lead's own report — intro, then one block per
   section/component, one plain-language line per item (what + why) — plus its CUT/ADDED
   BY YOU line and the plan path. Tier page/site: the summary is in
   `docs/polish/<slug>.summary.md`; read that file ONCE and show it verbatim.
   Plan from the expert: also copy verbatim the `R1…Rn` rejections list from the report. Vali
   revives a rejection by writing its number ("R3"); you send it to the live expert as a new item (`SendMessage`, counts toward the ceiling below).
   After its summary add ONE line of your own: "Cut/added by main: P<n> (reason) /
   none".
   Wait for: approve all / cut / add. Their changes go into the file before step 5 (ask an
   `explorer` with the item number to apply a change if you need to check the item first;
   never read the plan yourself). Direction-level replies ("more from C3", "make the backbone
   C2", "cut X") go to the SAME live expert via `SendMessage` → it rewrites the plan; you do
   not launch another lead. Ceiling: 2 such messages per /polish (a 3rd is the CLAUDE.md
   ceiling).
5. Implementation. Split the approved items into sequential briefs under the normal rules
   (ceiling on files and risk, not on count: CSS items in the same file go 8–10 at a time;
   ≤6 files; JS separate from CSS; MUST first). The verification script comes from the
   design-lead (short route) or from brief 0 (long route); every brief runs it,
   none redo the screenshots.
   After go, WRITE each brief to `<scratchpad>/brief-N.md` from the approved items (the plan
   has no `## Brief N`; you write them, not extract them). A brief with items from the report's
   `MOTION:` line (marked `(motion)`) → write `implementer-complex` as the worker in brief-N.md;
   take the mark from the report, do not read the plan. Tier section: launch ONE new
   `orchestrator` (the 2b one is dead). Tier page/site: WAVES — a new `orchestrator` per ≤3
   briefs, waves in sequence, run-log per wave `docs/dosar/run-<slug>-wN.md`, parallel inside a
   wave only on disjoint files; the 3-SendMessage ceiling is per orchestrator. Each `orchestrator` gets: the plan path, the brief paths, its run-log (`docs/dosar/run-<slug>.md`, or `-wN` per wave),
   the declared parallelism, the prohibitions. You never launch the worker yourself.
   The prohibitions: as in CLAUDE.md ("The relevant prohibitions"). The brief gives: the plan
   path + the item numbers (the implementer reads its own acceptance criteria from the plan;
   you do not copy them in, you do not read the plan) + the verification (build, screenshots
   at each breakpoint in the downscaled variant, compared by IT against the acceptance).
   Verification in briefs: each brief runs the script only on the routes it touched
   (`--paths`). The full run + Lighthouse (mobile 4G, ≥95 unless the project docs give another
   threshold) runs once, in the last wave, and once more after fixes.
   Brief cap: the tier's implementation briefs (3 / 6 / 12). PARALLEL briefs (up to the brief cap) are allowed when the files are disjoint (e.g. assets/images vs
   CSS, shared tokens/config included), none depends on another's result, at most one runs a
   build/browser (or each has its own port and `--out`); the build is done by the last brief
   or by the `orchestrator`. Declared at plan time, with the file list per brief. A worktree
   only when the lists cannot be guaranteed disjoint (it costs the dependencies + the merge,
   audited by you).
   For texture/material targets (subjective ones): brief 1 is a PROOF PAGE with 2–3 variants
   side by side (e.g. rim 0.94 / 0.86 / none), the operator's verdict on it, then the
   implementation — a proof costs less than a re-send. Take the variants from the item's
   `Variants` line, do not invent them.
   A PERFORMANCE criterion is mandatory when the items add SVG filters / `feTurbulence` /
   multiple masks / `mix-blend-mode`: the verification script measures the render time at 390
   with the CPU throttled 4× (Playwright CDP `Emulation.setCPUThrottlingRate`), before/after;
   default threshold: paint under 100ms (the operator can change it at plan time).
   The `orchestrator` audits each brief. You read the run-log SUMMARY + `git diff --stat`,
   verdict as in orchestrare.md «Audit»; HAND-BACK → `SendMessage` to the
   same `orchestrator` (≤3). An item delivered and audited →
   mark it in the plan `✔ <date>`.
6. Live verification (the operator). After the last brief, tell them, per element and in the
   same plain style as step 4, what changed and where to look. What they report as incomplete is NOT redesigned: reopen the item or add
   a new one in the SAME file and go straight to step 5. The design lead is relaunched only
   if the operator asks for a different design direction, not for remaining items.
   "Different direction" → rename the plan to `docs/polish/<slug>.v<n>.md`, then step 1 with
   signal (c) active. The dossier, measurements, and `.concepts.md` are reused if the target
   is the same — you do not relaunch 2a/2b. The new expert starts directly in Phase B, with
   the backbone named by the operator (or the remaining concept); Phase A is only redone if
   the operator asks for new concepts.

Ceilings per /polish: 1 design lead (`design-lead` or `design-lead-expert`); the long route
= explorer + `orchestrator` (brief 0) + the chosen lead (the expert in two phases, one launch, at most 3
`SendMessage`), not counted in the implementation briefs; ≤2 agents in parallel on the long
route; ≤2 explorers total; implementation briefs up to the brief cap (step 5) without a new OK from the operator. Final
report as usual, last step: one `Look at:` line with ≤3 URLs, each with the visible change.
