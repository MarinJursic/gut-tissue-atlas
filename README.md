# Gut Tissue Atlas

Slide across a patch of human duodenum to compare measured and predicted **MUC2 protein intensity** in the same cells. Select a cell to see the values and the neighbors used by its model.

[![Silent demo of the rotating tissue specimen, a swipe across the MUC2 patch, and one selected cell’s neighbors](outputs/showcase.webp)](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/showcase.mp4)

**[Open the offline viewer](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/atlas.html)** · [Watch the 10-second film](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/showcase.mp4) · [Still preview](outputs/desktop.png)

## Did nearby cells help predict MUC2?

Only in **3 of 8 donors**. Adding neighbors slightly improved the average for the primary model. A simpler approach, predicting the median MUC2 value from the training donors for every cell, was more accurate overall.

| Prediction | Average error ↓ |
| --- | ---: |
| Training median | 0.1981 |
| Cell’s nine other markers | 0.3027 |
| Same markers + neighborhood averages | 0.3007 |
| Shuffled neighborhoods | 0.3133 |

Each donor contributed one patch of 1,800 cells. The table shows mean absolute error in fluorescence z units, giving each donor equal weight. In an exploratory follow-up, a loss function less sensitive to large errors scored **0.1931** with or without neighbors. It reused the same eight donors. [Donor-by-donor figure](outputs/marker-benchmark.png) · [Math and full results](docs/mathematics.md)

## How it works

Seven donors train the models. The eighth supplies new cells for scoring. Each donor takes a turn. MUC2 stays hidden from every input, including neighbors.

```text
Nine other markers in a cell
  |
  +-- Use the cell alone ---------> prediction A --+
  |                                                |
  +-- Add nearby marker averages -> prediction B --+--> score both against
                                                       measured MUC2
```

[Study protocol](docs/marker-protocol.md)

## What does the 3D view show?

A separate Space-map specimen supplies 16 aligned sections from one donor. Rotate 96,000 measured cell profiles or inspect a single section. In four held-out sections, the packing error was **11.91 profiles/bin** when repeating the last section, **11.52** using the same bin in two earlier sections, and **11.12** when adding nearby bins. The result applies to this registered specimen. [Section results and limitations](docs/geometry.md)

## Run it

Open the downloaded **atlas.html** in a browser. For local development with Node 22 or later, run `npm ci && npm start` and open [localhost:48327](http://127.0.0.1:48327/). [Rebuild the data, test the viewer, or record the film](docs/reproduce.md)

## Sources

- MUC2 and the other protein measurements come from Hickey et al.’s CODEX intestine study. The deposited data are CC0. [Paper](https://doi.org/10.1038/s41586-023-05915-x) · [Dryad dataset](https://doi.org/10.5061/dryad.pk0p2ngrf)
- The 3D coordinates come from Han et al.’s Space-map Supplementary Dataset 2, adapted under CC BY 4.0. [Paper](https://doi.org/10.1038/s41592-026-03310-8) · [Stanford release](https://snyderlabs.stanford.edu/spacemap/) · [Attribution and licenses](NOTICE.md)
