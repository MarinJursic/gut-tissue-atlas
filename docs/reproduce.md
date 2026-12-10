# Reproduce the atlas

Use Node 22 or later and Python 3.12. The shipped marker patches and count grids are enough to check the model fits and run the viewer.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
python analysis/verify_markers.py
npm ci
npm test
npm run build
npx playwright install chromium
CHROME_CHANNEL=chromium npm run test:ui
```

Open `outputs/atlas.html` offline, or use `npm start` to serve it locally. To capture the desktop, phone and study views, add `-- --capture` to the browser test command.

## Rebuild from the published sources

The first command downloads about 419 MB from the public Hickey archive. The Space-map build retrieves a 49 MB journal archive member. Both verify pinned source hashes and cache downloads in the ignored work directory.

```sh
python analysis/marker_source.py
python analysis/marker_benchmark.py
python analysis/marker_figure.py
python analysis/rebuild.py
python analysis/section_texture.py
python analysis/reference_organ.py
python analysis/field_lens.py
python analysis/packing_ablation.py
python analysis/verify.py
python analysis/verify_markers.py
npm test && npm run build
```

The compact-data verifier refits the marker models, changes held-out targets to check for leakage, and verifies the linear algebra. The browser suite compares selected values to the scored rows and checks displayed neighbor IDs against the measured support coordinates. [Data revisions and formats](data.md)

## Record the films

For the 23-second organ-to-cell walkthrough, run `node scripts/record-guide.mjs` after building the viewer. It records the actual motion, a changed cell selection and the B006 field swap at 25 frames per second. It needs FFmpeg with H.264 support.


With the viewer built and Chromium installed, run the command below. FFmpeg needs H.264, AAC, FLAC and animated WebP support. Set `FFMPEG` to the executable path if it is outside your shell path.

```sh
CHROME_CHANNEL=chromium node scripts/record-showcase.mjs
```

Playwright opens the real MUC2 patch for donor B006, selects cell 582203, drags the comparison divider and switches from the cell-only model to the neighborhood model. The script compares both on-screen predictions with the scored rows and checks that eight neighbors appear. It captures the field at 960 × 540 and adds a camera crop and a pointer showing the actual mouse events.

The original 26-second narration is stored as lossless audio in `scripts/media/walkthrough.flac`. It was synthesized locally with Kokoro v1.0, using the af_heart voice at speed 1.04. The audio ships with the recording script so the video can be rebuilt offline. [Voice model](https://huggingface.co/hexgrad/Kokoro-82M) · [ONNX conversion](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0)

The MP4 carries the voiceover. The looping WebP preview is silent. The README includes the transcript and the selected cell’s three values.

## Plan fields for another section

The Python CLI uses the same three scout markers and fixed field geometry as the browser. Install the analysis requirements above. A compatible input contains cells from one section with nonnegative region-local image pixel coordinates and tissue-normalized marker values. Choose an output ending in `.geojson` for annotation polygons, or `.csv` for half-open pixel bounds. The measured example input contains 4,799 cells in a fixed window of B006. It exercises file import and is included in the all-donor training cohort for the deployment model.

```sh
python analysis/field_planner.py --input examples/scout.csv --budget 4 --out my-fields.geojson
python analysis/field_planner.py --input examples/scout.csv --budget 4 --method threshold --out high-low.geojson
python analysis/field_planner.py --donor B006 --budget 4 --out four-fields.csv
python analysis/field_benchmark.py --verify
```

To refit the scout models, rebuild every plan, figure and example from the checksum-pinned source, then verify the compact replay:

```sh
python analysis/field_benchmark.py
python analysis/field_benchmark.py --verify
python analysis/field_figure.py
python analysis/field_planner.py --input examples/scout.csv --budget 4 --method threshold --out high-low.geojson
python analysis/field_planner.py --donor B006 --out outputs/example-field-plan.csv
python analysis/field_planner.py --input examples/scout.csv --budget 4 --method threshold --out high-low.geojson
python analysis/field_planner.py --donor B006 --out outputs/example-field-plan.geojson
npm run build
CHROME_CHANNEL=chromium npm run test:ui -- --capture
```

The benchmark uses the same verified ~419 MB source slice as the marker study. Browser file import runs the all-donor model in a local worker. The primary held-out comparison uses separate models trained independently for each donor. The QC tests check the exported polygons, import a new scout table, and compare the imported plan against the Python implementation. [QuPath interoperability check](qupath-example.md)

To record the primary film, use `CHROME_CHANNEL=chromium node scripts/record-fields.mjs` with FFmpeg on the path (or set `FFMPEG`). It records the working planner and crops the actual B006 scout image at the coordinates downloaded from the viewer. The FLAC narration is bundled for offline rebuilding. The separate `record-showcase.mjs` command reproduces the earlier MUC2 film.
