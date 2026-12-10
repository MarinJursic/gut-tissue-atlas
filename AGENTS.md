# Gut Tissue Atlas

- Use Node 22+ and `npm ci && npm start`. The app serves on loopback port 48327. `npm run build` produces the self-contained `outputs/atlas.html`.
- Rebuild with Python 3.12, `pip install -r analysis/requirements.txt`, then `python analysis/rebuild.py` and `python analysis/section_texture.py`. Keep source downloads, environments and scratch files out of Git. The rebuild checks its pinned journal member before processing.
- Run `python analysis/verify.py`, `npm test` and `npm run test:ui` after rebuilding. Use `npm run test:ui -- --capture` after visual changes. Inspect the actual screenshots at desktop and mobile widths.
- Keep one measured field prominent, use the paper background and warm intensity scale, and keep settings behind their controls. Link both experiment maps to one scale and selection. Preserve keyboard, touch and reduced-motion behavior.
- Keep the study manifest, reported metrics and UI synchronized. Carry source attribution and units into any new export. Distinguish source cell profiles, observed bin counts and inferred counts.
- Refit the marker study with `python analysis/marker_benchmark.py` from the shipped patch table. Re-extract the measured cohort with `python analysis/marker_source.py`. Run `python analysis/verify_markers.py` and regenerate the figure with `python analysis/marker_figure.py`. Rebuild the packing comparator with `python analysis/packing_ablation.py`.
- Treat donors as the evaluation units in the marker study. Keep the primary models and exploratory robust-loss follow-up labeled in the app, report and release notes.
- To prepare a release, update package and citation versions, changelog, and add a new `docs/releases/vX.Y.Z.md`. After a push to main, GitHub Actions verifies the compact refit and browser, then publishes that version's tag, offline HTML, film, results, figure and checksums. Existing releases are never replaced.

- Use `python analysis/field_lens.py` to rebuild the paired B006 field example from the pinned Hickey source. Rebuild field selection with `python analysis/field_benchmark.py` and `python analysis/field_figure.py`. Use `python analysis/field_benchmark.py --verify` to replay the compact benchmark. Keep user-imported scout tables local and separate model inputs from evaluation labels. Rebuild the field walkthrough with `node scripts/record-fields.mjs`.

- Rebuild the HRA surface with `python analysis/reference_organ.py` and record the introduction with `node scripts/record-guide.mjs`. Keep the HRA reference, B006 measured section and B014 serial specimen distinct. Preserve the region-to-cell camera path, the full-section neighbor search and the reduced-motion path.
