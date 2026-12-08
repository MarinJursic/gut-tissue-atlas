# Gut Tissue Atlas

**Can we tell how much of one protein a gut cell contains by looking at its other proteins?** A lab had already measured a protein called **MUC2** in these cells. We hid that measurement from a model, let it make a prediction, then checked its answer against the lab result.

A researcher can use the atlas to **find where a prediction goes wrong**. Drag the divider over a cell to compare its lab measurement with its prediction. Click the cell to see the two numbers. Under **Prediction settings**, switch between using the cell alone and including its neighbors.

[![Walkthrough of one gut cell. A strong measured signal turns pale as the divider reveals the prediction. Eight nearby cells appear when the spatial model is selected.](outputs/showcase.webp)](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/showcase.mp4)

**[Watch the 26-second walkthrough with sound](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/showcase.mp4)** · [Download the offline viewer](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/atlas.html)

**The cell in the video.** We chose a visible miss from donor B006. For cell 582203, the lab measured **2.525**. The cell-only model predicted **−0.006**. Adding eight nearby cells moved the estimate to **0.052**. All three numbers use the same normalized protein-intensity scale. [Source measurements](https://doi.org/10.5061/dryad.pk0p2ngrf)

<details>
<summary>Read the narration</summary>

Each dot is a cell in human gut tissue. Darker dots held more of a protein called mucin two.

We hid that measurement and asked a model to predict it from nine other proteins.

Watch the circled cell as the divider passes. It turns pale. The model missed a strong signal.

Now the model uses eight nearby cells, too. Its estimate for this cell barely changes.

Across eight people, adding neighbors helped in only three.

</details>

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
