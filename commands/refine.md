Refine on target: $ARGUMENTS
Format: /refine [auto] <section | page | site> [dev-url]. No arguments → ask for the target.
`auto` counts only as the FIRST token of the arguments (the rest is multi-line prose).

Tier (first thing you do, with the step 0 line): print one line `tier: section|page|site`.
section = a component, an element or one section; page = a whole page or ≥2 sections;
site = ≥2 pages or "site". Every prompt to the explorer, the scripter (brief-0) and the
refiner carries the tier's numbers, written out explicitly. A number given by the operator
in the arguments wins and is sent to ALL steps.

| | section | page | site |
|---|---|---|---|
| dossier | 4,000 | 10,000 | 24,000 |
| measurements | 4,000 | 12,000 | 30,000 |
| plan soft / hard | 12,000 / 15,000 | 25,000 / 30,000 | 45,000 / 55,000 |
| reads beyond the dossier | 5 × 80 lines | 10 × 80 | 20 × 80 |
| operator summary | in the report | file `docs/refine/<slug>.summary.md` ≤4,000 | file ≤7,000 |
| implementation briefs | 3 | 6 | 12 |

`auto` mode (exception to "/rate and /handoff are run by the operator"): no
AskUserQuestion; on the refiner's questions take the recommended/default option; approve
SHOULD, COULD and MAYBE (and any MUST), except items that break the site or leave the theme
(list them in the final report); the summary is shown anyway; at the end run `/rate N` with
the mark from the scale in `commands/rate.md` (5 only if what was proposed was delivered and
the audit is OK) and the word "auto" in the note, then `/handoff`.

You (main) do NOT read the target's code and do NOT propose items off the top of
your head. The flow, in order:

0. Router. Print exactly one line:
   `refine: <page|section> → refiner-complex|refiner`
   `refiner-complex` for a whole page or two or more sections; `refiner` for one section or
   one element. Mixed signals → `refiner-complex`. Slug: the target, lowercased, dashes.

1. Preparation (no agents). At most 3 commands (`ls`, `grep -rl <name>` — file lists only) →
   the list of the target's paths. Then name the spec sections: file + heading from the
   project's DECISIONS / PATTERNS (you do not read them), and `docs/polish/<slug>*.md` if such
   a file already exists (the refiner reuses its numbers instead of asking for new ones).
   If the target does not name the page ("this page", "here") → `AskUserQuestion` immediately,
   before any agent.

2. Two agents in parallel, launched in the SAME message: `explorer` and one `orchestrator`
   for brief 0. The files are disjoint (explorer: the dossier; scripter: the script, the
   screenshots, the measurements), neither depends on the other's result, only the scripter
   runs a browser. On the first result notification
   write one line, no action; on the second move to step 3.

   2a. `explorer` — brief:
       Goal: write `docs/refine/<slug>.dossier.md` (≤ the tier's dossier cap), the file the refiner
       reads instead of exploring.
       Files: write only that one. Read: the paths below + the named spec sections.
       Target's paths: <the list from step 1>. Spec sections: <file + heading, each>.
       Contents, in this order: the target's structure (sections, components, tokens used,
       line ranges `file:from-to`) · the SITE INVENTORY — reusable components and sections
       from other pages, one line each: name, path, what it does · the spacing, typography and
       color scales from the tokens file · the key rules from the named spec sections, quoted
       short (at most 2 lines each).
       Done when: the file exists, is ≤ the tier's dossier cap, every section of the target has a
       line range, the inventory has at least 5 entries or an explicit "the site has no other
       pages", every named spec section is quoted.
       Verification: `wc -c` on the file; `grep -c ':' ` on the ranges.
       Forbidden: commit, push, seed, calls to real services, editing any other file, copying
       whole file contents into the dossier (paths and ranges only).

   2b. You do not launch the worker. Write `<scratchpad>/brief-0.md` (below) with Write in one
       message, then launch ONE `orchestrator` in background in the NEXT message (never the same
       one; the explorer goes out with it) with: the brief-0 path, run-log `docs/dosar/run-<slug>.md`,
       "a single brief", the prohibitions; no plan path (the plan comes at step 3).
       Worker named in brief-0: `scripter` (Sonnet 5.6 medium). Brief-0:
       Goal: write and run `scripts/verify-<slug>.mjs`, which produces the three screenshots
       and `docs/refine/<slug>.measurements.md`. If a script from /polish already exists for
       this slug, adapt it instead of writing a new one.
       The brief gives the line ranges to read (server start/stop, screenshots, hover — you
       take them from `grep -n` on the old script, you do not read it) and names any sibling
       `scripts/masoara-*.mjs` whose measurement functions are reused.
       Files: `scripts/verify-<slug>.mjs`, `docs/refine/<slug>.measurements.md`,
       `docs/refine/<slug>-{mobile,tablet,desktop}.png`.
       The script: ONE browser for the whole run, `browser.close()` in `finally`. Starts and
       stops the dev server itself (also in `finally`) when it does not receive a URL.
       Screenshots: full page, long side ≤1568px — the API downscales anything above, so a
       very tall mobile page is clipped to the requested target, not to the whole page.
       Flags: `--crop "<selector>" <breakpoint>` for one extra crop, `--has "<selector>"` for
       the presence/absence checks used by the ADD/REMOVE acceptances. Idempotent: running it
       twice gives the same numbers. `--paths <routes>` runs only a subset of routes. An
       over-long report never changes the exit code: full report to a file, summary on stdout.
       Measurement script, not a transformation: no dry-run/SCRIPTS.md.
       The measurements (≤ the tier's measurements cap), per section and per breakpoint: box (top,
       height) · padding and gap · font-size, line-height, weight · colors + contrast ratio ·
       image dimensions · offset from the container · empty areas over 120px · the number of
       distinct spacing values and of distinct font-size values (consistency) · overflow · the
       presence or absence of the given selector. Numbers only — no proposed items.
       Done when: the script runs once, exit code 0, the three PNGs exist with the long side
       ≤1568px, the measurements file is ≤ the tier's measurements cap and every section from the target
       has a line with numbers at all three breakpoints.
       Verification: run the script; `ls -l` on the three PNGs; `wc -c` on the measurements.
       Forbidden: commit, push, seed, calls to real services, proposing design items, writing
       to any path outside the four files above.

   You never open the screenshots yourself.

3. The refiner (`refiner` or `refiner-complex`, per step 0) — one launch. The brief gives:
   the operator's prompt verbatim · the target · the paths of the target's files (at most 6;
   above that only the line ranges from the dossier) · the dossier path · the measurements
   path · the three PNG paths · the spec sections (file + heading, to be read with `Read`
   `offset`/`limit`) · the plan path `docs/refine/<slug>.md` · the line "If the arguments
   name only the target (no constraints), you have full freedom within the brand/design
   sources; the operator writes only the target and what must NOT change."
   Ceilings in the brief, the tier's numbers written out: plan soft/hard, reads beyond the
   dossier (each ≤80 lines, reported under `READ BEYOND DOSSIER`), operator summary (in the
   report, or the `.summary.md` file for page/site). Forbidden for it: browser, scripts, `Edit`, extra screenshots,
   commit/push, DECISIONS in full.
   It may ask for ONE extra crop with `CROP NEEDED: <selector> <breakpoint>` → you
   `SendMessage` the brief-0 `orchestrator` to have it produced → you `SendMessage` the refiner with the path.
   Once only. Resuming the `orchestrator` = a new scripter; it counts in its 3-run cap.

4. Adversarial review (you). First `wc -c` on the plan — the refiner has no Bash and cannot
   check its own ceiling; the plan is ≤ the tier's plan soft / hard cap. Then read the plan ONCE. Check, in
   this order:
   1. Every SHOULD quotes a number from the measurements or a screenshot.
   2. Every section of the page appears — as an item, or as "OK, no change + reason".
   3. There is at least one ADD from the inventory and at least one REMOVE, or an explicit
      "none, because …" for each.
   4. No item contradicts the named spec sections.
   5. Every acceptance is measurable by `scripts/verify-<slug>.mjs`.
   6. At least one SHOULD is structural (adds, removes, or rearranges) — not only pixels.
   Print the verdict as one line: `refine review: PASS | FAIL (n)`.
   On FAIL → ONE `SendMessage` to the same refiner with the numbered list of failures. The
   second check reads ONLY with `Read` `offset`/`limit` on the ranges from the refiner's
   `CHANGED: <items + lines>` — a second full read is refused. Fails again → `AskUserQuestion`.
   You mark `CUT` only on items that contradict the spec; you do not rewrite items.

5. Show the operator, verbatim, the SUMMARY FOR THE OPERATOR section from the refiner's
   report; do not read docs/refine/<slug>.md for it. Tier page/site: read
   `docs/refine/<slug>.summary.md` ONCE and show it verbatim. The operator chooses the items
   (SHOULD / COULD / MAYBE). Then implementation briefs as in
   /polish step 5: you WRITE `<scratchpad>/brief-N.md` from the approved items (the item
   numbers + the plan path + the script as the verifier, the "after" numbers). Tier section:
   launch ONE new `orchestrator`. Tier page/site: WAVES — a new `orchestrator` per ≤3 briefs,
   waves in sequence, run-log per wave `docs/dosar/run-<slug>-wN.md`, parallel inside a wave
   only on disjoint files; the 3-SendMessage ceiling is per orchestrator. Each gets the plan
   `docs/refine/<slug>.md`, its briefs, its run-log, the declared parallelism, the
   prohibitions; total briefs ≤ the tier's implementation briefs (3 / 6 / 12); you never
   launch the worker. Each brief runs the script only on the routes it touched (`--paths`);
   the full run + Lighthouse (mobile 4G, ≥95 unless the project docs give another threshold)
   runs once, in the last wave, and once more after fixes. Audit, HAND-BACK as in /polish step 5. The implementer reads its own acceptance criteria from the
   plan; you do not copy them in and you do not read the plan again. The refiner dies after
   the review; it is not relaunched.

Ceilings per /refine: 1 refiner · 1 explorer + 1 `orchestrator` (brief 0) · at most 2 `SendMessage` to the
refiner (review + crop) · at most 3 live agents for the skill on main (the `orchestrator` counts its own children). `docs/refine/` does not enter
a commit, like `docs/dosar/`. Final report as usual, last step: one `Look at:` line with ≤3
URLs, each with the visible change.
