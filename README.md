# Gut Tissue Atlas

Start just beyond the stomach. Turn the small intestine, step inside a measured tissue slice, and pick a cell to see its eight closest neighbors. Then move one microscope field to see how much the choice of place changes the cells you count.

[![The copper duodenum on the rotatable small intestine reference model](outputs/guide-cover.jpg)](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/gut-to-cells.mp4)

**[Download the offline atlas](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/atlas.html)** · [Watch the 23-second introduction](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/gut-to-cells.mp4) · [Watch the 53-second field walkthrough](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/one-field-apart.mp4) · [Try the QuPath example](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/qupath-example.zip)

## Where should you image next?

The field planner extends the B006 walkthrough to eight donors. Give it cell coordinates and three protein measurements from an overview scan. It picks square fields whose combined cells resemble the section and exports the coordinates for QuPath.

1. Open **atlas.html**. Choose **Four fields**, then **Open the field planner**. Choose a section and an imaging budget of 1, 2, 4 or 8 fields. Click an outlined field to inspect its coordinates.
2. Choose **Export fields**. In QuPath, open the matching full-resolution image and import the GeoJSON annotations. The example includes both the image and the plan. [QuPath instructions](docs/qupath-example.md)
3. To plan your own section, choose **Compare plans & import**. Supply one row per cell with local image coordinates `x` and `y` in pixels and tissue-normalized `Cytokeratin`, `CD45` and `Vimentin` intensities. The offline viewer processes the file locally. [Command-line workflow and sample input](docs/reproduce.md#plan-fields-for-another-section)

```text
Overview scan (3 proteins per cell)
    ├── Count scout groups across the whole section
    └── Count the same groups in each 512 × 512 pixel field
                         │
             Choose fields whose combined mix
             comes closest to the whole section
                         │
                 Export squares to QuPath
```

**Try one change.** In the opening walkthrough choose **Four fields**. For a magnified view, choose **Explore 3D tissue** and open **Inspect the fourth field** in the studies menu. The lens shows a real B006 field. Switch from A to B and count the cells. Three fields stay fixed. In the four fields together, the share of enterocytes changes from 212 of 770 (27.5%) to 318 of 768 (41.4%). Their share in the whole section is 29.5%. The paired example was chosen to illustrate sampling in one donor.

[![A lens magnifies the field selected on the measured B006 section](outputs/fourth-field.jpg)](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/one-field-apart.mp4)

## Did four fields represent the tissue?

We tested 377,540 cells across eight healthy human duodenum sections from eight donors. For each donor, the model learned its scout groups from the other seven. After the fields were chosen, we compared their mix of 25 published cell types with the mix in the entire section.

| Four-field selection method | Cell-type composition error ↓ |
| --- | ---: |
| Match the section’s scout profile (primary) | **16.22 points** |
| Spread the fields apart | 19.38 points |
| S2-omics selection score adapted to the scout data | 19.46 points |
| Random fields, average of 2,000 draws per donor | 20.80 points |

A simpler follow-up kept the same field search and grouped cells by whether each of the three proteins was above its training median. Its error was **15.24 points** on the same donors. Both options are available for a new section. The simpler rule is the one to test next on an independent cohort.

An error of 16 points means about 16% of the cell-type proportions would need to shift between categories to match the section. The planner beat random selection on average. **For six donors the gain exceeded twice the simulation error of the random mean. One donor was essentially tied and one was worse.** In that last donor, selected fields contained about 15% CD4+ T cells versus 6% across the section. This was a retrospective test using one organ and one assay. [Donor-by-donor figure](outputs/field-benchmark.png) · [Protocol, budgets and limitations](docs/field-protocol.md)

<details><summary>Short planner walkthrough and transcript</summary>

[Watch the 25-second planner overview](https://github.com/MarinJursic/gut-tissue-atlas/releases/latest/download/field-planner.mp4)

If you can image only four places in a tissue section, where should you look? Three protein measurements give us a rough picture of the whole section. The planner picks four squares whose cells have a similar mix. Export the squares, and you can open those exact locations on the matching image in QuPath. We checked the choices against cell types from eight donors. On average, they represented the tissue better than four random squares.

</details>

## Other studies in the viewer

- **MUC2.** Hide a protein measurement and compare the model’s estimate with the lab result in the same cell. Neighborhood information helped in three of eight donors. Mean absolute error was 0.3027 z for the cell alone, 0.3007 z with neighbors, and 0.1981 z for the training median. [Cell walkthrough](https://github.com/MarinJursic/gut-tissue-atlas/releases/download/v1.2.1/showcase.mp4) · [Math and results](docs/mathematics.md)
- **3D tissue and packing.** Rotate 16 aligned sections from a separate Space-map donor. For four held-out sections, adding surrounding counts reduced packing error from 11.52 to 11.12 profiles/bin. Repeating the last section scored 11.91. [Geometry and limits](docs/geometry.md)

## Sources and setup

The reference intestine is adapted from Browne and Schlehlein’s Human Reference Atlas model (CC BY 4.0). [Reference anatomy](https://doi.org/10.48539/HBM789.XTDK.794) · [Design research and first-use test](docs/learning-design.md)

The field planner and MUC2 study use Hickey et al.’s public CODEX measurements and author annotations (CC0). The 3D geometry is adapted from Han et al.’s Space-map release (CC BY 4.0). The S2-omics benchmark here uses scout proteins in place of its original H&E image features. [Hickey paper](https://doi.org/10.1038/s41586-023-05915-x) · [Dryad data](https://doi.org/10.5061/dryad.pk0p2ngrf) · [Space-map paper](https://doi.org/10.1038/s41592-026-03310-8) · [S2-omics paper](https://doi.org/10.1038/s41556-025-01811-w) · [Licenses](NOTICE.md)

For development, use Node 22+ and run `npm ci && npm start`. Open [the local viewer](http://127.0.0.1:48327/). [Reproduce the studies and releases](docs/reproduce.md)
