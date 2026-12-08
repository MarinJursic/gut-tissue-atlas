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
python analysis/packing_ablation.py
python analysis/verify.py
python analysis/verify_markers.py
npm test && npm run build
```

The compact-data verifier refits the marker models, changes held-out targets to check for leakage, and verifies the linear algebra. The browser suite compares selected values to the scored rows and checks displayed neighbor IDs against the measured support coordinates. [Data revisions and formats](data.md)

## Record the film

With the viewer built and Chromium installed, run the command below. FFmpeg needs H.264, AAC, FLAC and animated WebP support. Set `FFMPEG` to the executable path if it is outside your shell path.

```sh
CHROME_CHANNEL=chromium node scripts/record-showcase.mjs
```

Playwright opens the real MUC2 patch for donor B006, selects cell 582203, drags the comparison divider and switches from the cell-only model to the neighborhood model. The script compares both on-screen predictions with the scored rows and checks that eight neighbors appear. It captures the field at 960 × 540 and adds a camera crop and a pointer showing the actual mouse events.

The original 26-second narration is stored as lossless audio in `scripts/media/walkthrough.flac`. It was synthesized locally with Kokoro v1.0, using the af_heart voice at speed 1.04. The audio ships with the recording script so the video can be rebuilt offline. [Voice model](https://huggingface.co/hexgrad/Kokoro-82M) · [ONNX conversion](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0)

The MP4 carries the voiceover. The looping WebP preview is silent. The README includes the transcript and the selected cell’s three values.
