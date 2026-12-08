# Tissue Neighborhood Atlas

Rotate a healthy human duodenum reconstructed from 16 measured serial sections. Inspect individual cell profiles, then compare observed cell packing with a spatial model’s predictions on four held-out sections.

![The interactive duodenum point cloud](outputs/desktop.png)

## Run

Use Node.js 22 or newer and npm. The derived specimen and results ship in the repository. Starting the viewer requires no scientific Python environment or source-data download.

```sh
npm ci
npm start
```

Open [the local viewer](http://127.0.0.1:48327/). Set `PORT` to choose another port. To produce the portable edition, run `npm run build` and open `outputs/atlas.html` in a browser. That file embeds all geometry, data, scripts, styles and fonts and works offline.

Drag or use the arrow keys on the focused volume to rotate. Use the zoom buttons or +/−. Scrubbing in 3D reveals sections up to the slider. In 2D the slider selects a single section. Click a point or press Enter to inspect a source row. Phones open on section 8 in 2D. In Experiment, move over either map, tap a bin, or use the arrow keys to inspect both values at the same location. Methods opens the study notes. Escape returns focus to the viewer navigation.

## Experiment

**Can nearby tissue in earlier aligned sections help forecast local cell packing in deeper sections?** Training used S01–S12. S13–S16 were held out together. All four predictions used the same two observed input sections, S11 and S12. The reference baseline repeats each bin’s measured S12 count.

| Held-out section | Depth from S01 | Repeat S12 MAE | Spatial model MAE |
| --- | ---: | ---: | ---: |
| S13 | 60 µm | 5.65 | 5.48 |
| S14 | 65 µm | 7.76 | 7.42 |
| S15 | 70 µm | 9.21 | 8.56 |
| S16 | 75 µm | 25.04 | 23.03 |
| **Pooled** | | **11.91** | **11.12** |

Errors are profiles per 192 × 192 registration-pixel bin. A bin covers the same image-coordinate area in each section. All 3,141,469 source profiles contribute to their respective grids. The scoring field contains 4,134 bins averaging at least one profile across training sections, giving 16,536 held-out observations. Empty test bins inside this field count toward the error. The model’s pooled MAE is 6.63% lower on this split. S16 has the highest error and contains 153,506 segmented profiles, compared with 193,424 in S12.

For each horizon from one to four section steps, a ridge regression with fixed alpha 1 learns from earlier examples within S01–S12. At an observed anchor section and its predecessor the four features are the count in the same bin and the mean of the eight surrounding bins in each section. Neighborhood means use zero padding at the boundary of the fixed 128 × 128 grid with origin (0, 0). Each training anchor uses tissue support derived only from sections seen through that anchor. Each model fits its own standardizer on those training examples. Predictions are bounded below at zero and rounded to two decimals before scoring. The maps display identical bins with a shared linear color scale capped at 169, the ceiling of the training 99th percentile. The readouts and MAE use the uncapped values. Choose the absolute-error field to locate misses in S16.

The baseline comparison measures the combined effect of learning, the second observed section and spatial context. It cannot isolate a causal neighborhood contribution. This is a within-specimen evaluation using published whole-stack registration. Section alignment, tissue deformation, missing tissue and segmentation affect agreement. Bins and serial sections are correlated. There is one biological replicate and no independent-donor test.

## Data and reuse

| Item | Verified source or decision |
| --- | --- |
| Specimen | One healthy human duodenum block, B014-H-a1, one donor. HuBMAP collection HBM632.RMQV.469 lists 16 section acquisitions from that donor. |
| Acquisition | CODEX spatial proteomics, Akoya PhenoCycler-Fusion 2.0 at 40×. Sixteen consecutive 5 µm sections span 80 µm of tissue. Center offsets are 0–75 µm relative to S01. |
| Published input | Han et al., *Space-map* (2026), Supplementary Dataset 2. Member `Datasets/codex_duodenum.csv.gz` in `41592_2026_3310_MOESM8_ESM.zip`. Accessed 2026-12-08. |
| Pinned revision | Member SHA-256 `32a1d49cb49e34c4bcd10ea5fa5aee1b5dafccc9a5a1d7a19e61eced3bd023b8`, 49,252,114 bytes. Parent ZIP ETag `512bc5af114e4c02b42bcc8ea4b6f052`. |
| Fields actually present | `raw_x,raw_y,x,y,layer`. X and Y in the viewer come from the published aligned `x,y` image-coordinate frame. A “registration pixel” is one unit in that frame. The table does not supply a specimen-specific lateral µm calibration. |
| Display | Uniform sample without replacement of 6,000 profiles per section, fixed PCG64 seed 20261208 + section number. Every displayed row retains its 1-based data-row identifier (excluding the header). Coordinates are rounded down to 1/16 registration pixel, preserving bin membership. |
| Depth display | Both 3D settings separate the measured section planes for legibility. Compact and expanded use 62 and 385 registration-coordinate units of display spacing per 5 µm section step. The 2D ruler uses registration pixels. |
| Attribution and changes | Rongduo Han and colleagues, Stanford Space-map. Results are based in part on data generated by the NIH Human BioMolecular Atlas Program. Adaptations include sampling, quantization, projection, binning, modeling and screenshots. |

The journal distributes the paper and accompanying author-supplied data under CC BY 4.0, with any separately credited material subject to its own terms. The geometry member has no separate credit line. The publication’s supplement provides the geometry used here. HuBMAP also licenses published portal data under CC BY 4.0 and requires compliance with its external sharing policy. [Paper, supplementary files and reuse terms](https://www.nature.com/articles/s41592-026-03310-8) · [License](https://creativecommons.org/licenses/by/4.0/) · [Stanford release](https://snyderlabs.stanford.edu/spacemap/) · [HuBMAP collection](https://doi.org/10.35079/HBM632.RMQV.469) · [HuBMAP policy](https://hubmapconsortium.org/policies/external-data-sharing-policy/)

### Why the experiment uses geometry

Inspection of the duodenum member and Supplementary Table 6 found coordinates and section identifiers. Table 6 also has acquisition identifiers. Neither has a per-cell protein-marker intensity field. The Stanford archive lists multi-gigabyte preprocessed TIFF stacks for each section. An inspected stack has 60 planes and an image-shape tag. The antibody panel documents assay cycles, but the inspected sources did not establish a validated per-cell intensity table or an unambiguous channel-and-centroid mapping for this cropped image product. The atlas therefore uses the requested independent morphology experiment on the published aligned profiles. It makes no marker estimates or diagnostic claims. [Authors’ dataset conventions](https://github.com/czhu/space-map/blob/20fd09a85d7aa3fd0d837516a0e64827d5a00b46/space_map/api/data.py) · [Supplementary tables](https://static-content.springer.com/esm/art%3A10.1038%2Fs41592-026-03310-8/MediaObjects/41592_2026_3310_MOESM3_ESM.zip)

## Rebuild and verify

For the data rebuild, use Python 3.12 and curl. The fetcher retrieves only the compressed duodenum member with bounded HTTP range requests and verifies its hash. The full journal ZIP, the 411 GB Stanford archive, raw images and donor metadata are unnecessary. The source cache lives in ignored `work/`.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
python analysis/fetch.py
python analysis/rebuild.py
python analysis/verify.py
npm ci
npm run build
npm test
npm run test:ui
```

The browser tests use locally installed Google Chrome. Alternatively, run `npx playwright install chromium`, then `CHROME_CHANNEL=chromium npm run test:ui`. By default they open the portable file directly. To test the running server, use `ATLAS_URL=http://127.0.0.1:48327/ npm run test:ui`. Add `-- --capture` to refresh the three screenshots.

Python checks every displayed point against the source row and verifies that replacing every held-out count leaves the learned predictions and scoring mask unchanged. Node independently recomputes each MAE and the spatial mask from the shipped binaries. Browser tests exercise pointer and keyboard rotation/selection, touch inspection, scrubbing, error maps, method-dialog focus and responsive layouts. They check that the specimen canvas contains visible geometry.

The array format is little-endian. `profiles.bin` contains section-major uint32 triples of scaled X, scaled Y and source row. `counts.bin` contains sixteen row-major uint16 grids. `predictions.bin` contains four float32 grids and `mask.bin` contains one uint8 grid. The manifest records per-section counts, all scores and file hashes. [Study manifest](public/data/study.json)

### Release checks

The portable file and loopback server passed the browser suite at 320, 390, 768, 1024 and 1440 CSS pixels. Fresh source retrieval matched the pinned digest. Rebuilding in a clean checkout produced the same portable file as the working build. The desktop, linked comparison and mobile captures were inspected visually.

The design-taste landing-page checker finished with 17 open findings. Its checks flag this application's specimen title, full-width canvas and inspector, compact status footer, container alignment, and absence of a sales action and staged scroll animation. The atlas uses those spaces for measured geometry, navigation and data inspection.

## Design references and assets

The museum collection suggested a large rotatable object with its identifier nearby. Cellora informed the quiet inspector and warm type on charcoal. Designed Cells informed depth lighting, which here follows the measured point cloud. Vitessce provided a closer scientific interaction reference for two maps sharing one location and color field. All specimen imagery is rendered from the published coordinates. Instrument Serif and DM Sans are bundled under the SIL Open Font License 1.1. The portable file embeds both font notices. [Online Collection](https://www.awwwards.com/sites/online-collection) · [Cellora](https://dribbble.com/shots/27536220-Cellora-Scientific-Research-Platform-UI-Design) · [Designed Cells](https://dribbble.com/shots/26682784-Designed-Cells-Emotional-3D-Website) · [Vitessce](https://vitessce.io/docs/components/)

[Experiment screenshot](outputs/experiment.png) · [Mobile screenshot](outputs/mobile.png) · [Reusable product and study summary](outputs/study-notes.md)
