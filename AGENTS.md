# Tissue Neighborhood Atlas

- Use Node 22+ and `npm ci && npm start`. The app serves on loopback port 48327. `npm run build` produces the self-contained `outputs/atlas.html`.
- Rebuild with Python 3.12, `pip install -r analysis/requirements.txt`, then `python analysis/rebuild.py`. Keep source downloads, environments and scratch files out of Git. The rebuild checks its pinned journal member before processing.
- Run `python analysis/verify.py`, `npm test` and `npm run test:ui` after rebuilding. Use `npm run test:ui -- --capture` after visual changes. Inspect the actual screenshots at desktop and mobile widths.
- Keep the measured specimen prominent, typography restrained and warm count/depth colors consistent. Link both experiment maps to one scale and selection. Preserve keyboard, touch and reduced-motion behavior.
- Keep the study manifest, reported metrics and UI synchronized. Carry source attribution and units into any new export. Distinguish source cell profiles, observed bin counts and inferred counts.
