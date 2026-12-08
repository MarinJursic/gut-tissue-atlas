# Tissue Neighborhood Atlas

Explore a measured 3D human duodenum and test whether neighboring cells help predict a masked protein marker in unseen donors. The offline viewer links a cell in a measured field to its prediction, so you can inspect where a model succeeds and where it misses.

**[Download the offline atlas](https://github.com/MarinJursic/tissue-neighborhood-atlas/releases/latest/download/atlas.html)** · [Release history](https://github.com/MarinJursic/tissue-neighborhood-atlas/releases) · [Mathematical methods](docs/mathematics.md) · [Reproduce the results](#reproduce-the-results)

![Rotatable Space-map duodenum and section inspector](outputs/desktop.png)

## Does a cell's neighborhood help?

The MUC2 study masks one measured CODEX protein-marker intensity. For each of eight donors, seven donors train the model and the eighth supplies a held-out 1,800-cell duodenum patch. Both primary models see nine other markers from each cell. The spatial model also sees the same nine markers averaged over nearby cells. Nested donor holdouts select the ridge penalty and neighborhood size.

| Model | Held-out mean absolute error |
| --- | ---: |
| Training median | 0.19811 |
| Linear ridge, cell only / with neighbors | 0.29532 / 0.30601 |
| **Additive ridge, cell only / with neighbors** | **0.30271 / 0.30066** |
| Additive ridge, shuffled neighbors | 0.31326 |
| Exploratory matched squared loss, cell only / with neighbors | 0.30470 / 0.31815 |
| Exploratory robust loss, cell only / with neighbors | 0.19308 / 0.19305 |

Errors are in the source's tissue-normalized fluorescence z units, averaged equally over donors. In the primary comparison the spatial model improved in **3 of 8 donors**. Both primary models lost to the training median. Leaving out the largest positive donor effect reverses the average neighborhood gain. Changing the training objective in a follow-up brought both robust models to about 0.193. Within this cohort the results provide little evidence for a dependable gain from neighbors.

![Mean errors for all models and signed neighborhood gains by held-out donor](outputs/marker-benchmark.png)

The **MUC2** tab shows both spatial fields on the same training-derived scale. Change the donor or model, then select a cell in either map. The numeric readouts retain the full measured and predicted values. The inspector reports error for high measured MUC2 separately. [Study view](outputs/marker-study.png) · [Protocol](docs/marker-protocol.md) · [Derivation, diagnostics and limitations](docs/mathematics.md) · [Every fold and candidate](public/data/marker-study.json)

## Does an earlier section predict deeper tissue packing?

The **Specimen** and **Packing** tabs use one separate Space-map donor. Rotate 96,000 source-linked profiles sampled from 3,141,469 profiles in 16 serial sections. Inspect a source row, switch to a 2D section, or scrub through depth. Phones open in 2D.

Four deeper sections were held out together. Mean absolute error was **11.91 profiles/bin** for repeating the last section, **11.52** for a fitted model using the same bin in two earlier sections, and **11.12** with the eight surrounding bins added. Error was highest in section 16. The published registration used the full stack. This is a within-specimen packing study. The eight-donor MUC2 study uses independent 2D sections and does not replicate this forecast. [Packing methods and provenance](docs/geometry.md) · [Packing ablation](public/data/packing-ablation.json) · [Linked packing maps](outputs/experiment.png) · [Mobile inspector](outputs/mobile.png)

## Run the viewer

Download the release's **atlas.html** and open it directly in a modern browser. It contains the data, code and fonts and runs offline. To serve the source checkout locally, use Node 22 or later.

~~~sh
npm ci
npm start
~~~

Open [the viewer on this computer](http://127.0.0.1:48327/). Use the arrow keys on the specimen to rotate and Enter to inspect a point. Use left and right on a marker map to step through matched cells. Select **Methods** for the sources and units in the viewer.

## Reproduce the results

The repository includes the measured marker subset, scored rows, aggregate grids and forecasts. A compact-data verification requires Python 3.12 and Node 22+. It refits the marker benchmark while intervening on held-out targets, checks the numerical solver, and independently recomputes displayed scores.

~~~sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
python analysis/verify_markers.py
npm ci
npm test
npm run build
npx playwright install chromium
CHROME_CHANNEL=chromium npm run test:ui
~~~

To regenerate the research artifacts, run the commands below. The first command retrieves the checksum-pinned duodenum records from the public Hickey archive (about 419 MB). The Space-map rebuild retrieves its 49 MB member. Source caches stay in ignored local storage. The later fits use only the packaged subset or count grids.

~~~sh
python analysis/marker_source.py
python analysis/marker_benchmark.py
python analysis/marker_figure.py
python analysis/rebuild.py
python analysis/packing_ablation.py
python analysis/verify.py
python analysis/verify_markers.py
npm test && npm run build
~~~

The source and prediction hashes identify the shipped edition. Verification of a model refit uses numerical tolerances for platform-dependent floating-point operations. [Data revisions and formats](docs/data.md) · [Repository and data rights](NOTICE.md) · [Citation](CITATION.cff) · [Changelog](CHANGELOG.md)
