Generated photos for the current project: $ARGUMENTS
Modes: `prompt <what is missing>`, `check <path>`, `place <path>`. Rules:

1. Source of truth = the project's photo recipe: the "Photos"/"Poze" section of `docs/RECIPES.md`
   or `docs/RETETE.md`, plus the style sheet if one exists (e.g. `docs/prompturi-poze.md`).
   Read only those sections. If the project has no recipe, say so and ask; do not invent one.
2. If the mode or the target is unclear, ask; do not assume.

## prompt <what is missing>
3. One copy-ready block per photo, in this order:
   - file name (final path under the project's image folder)
   - aspect ratio (e.g. 16:9, 4:5)
   - where it appears on the site (page + section)
   - the full prompt, with the style sheet text included verbatim (not "see style sheet")
4. Wide frames (16:9 and wider) keep the subject in the central third, so crops on mobile
   do not cut it.
5. No text, logos or watermarks in the image. Match light and materials to the neighbouring
   photos on the same page.

## check <path>
6. Main does NOT open the image. Launch one `explorer-max` with the path, the requested aspect
   ratio, the target resolution and the style sheet section. It judges:
   - aspect ratio matches the request
   - wide frames: subject in the central third
   - no text, no artefacts, no wrong anatomy (hands, faces, reflections)
   - light and materials consistent with the style sheet and the neighbouring photos
   - resolution ≥ the target
7. Verdict: `OK`, or `REJECT` + the reason in one line + the rewritten prompt, ready to copy.

## place <path>
8. Follow the project's recipe step by step: the optimisation script, the KB cap per image,
   alt text (describes the scene, not "photo of"), a row in `docs/CREDITS.md`.
9. Run the project's content checker after placing. If it fails, fix and re-run.
10. Report the URL where the photo is visible (dev server), max 3 URLs.
11. No recipe in the project → say so and ask before placing anything.

Report: mode, files touched, checker result, "Look at:" URLs (place only).
