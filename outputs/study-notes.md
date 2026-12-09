# Gut Tissue Atlas

The field planner chooses square areas for follow-up imaging using three scout proteins. A researcher can import cell coordinates and scout measurements, set a field budget and open the exported rectangles in QuPath. In an eight-donor retrospective study, four planned fields had a mean cell-type composition error of 16.22 percentage points versus 20.80 for random fields. A follow-up using high/low scout groups scored 15.24 on the same donors. One donor was worse than random, and one was essentially tied. [Field protocol](../docs/field-protocol.md) · [Source measurements](https://doi.org/10.5061/dryad.pk0p2ngrf)

## The separate MUC2 experiment

Compare a measured protein with a model’s prediction for the same cell. Drag the divider across a real patch of human duodenum, then select a cell to see its measurements and the neighbors used by the spatial model.

## What the experiment found

Nearby cells improved the primary MUC2 prediction in three of eight held-out donors. Mean absolute error was 0.3027 using the cell’s other markers and 0.3007 with neighborhood averages. Predicting the training median scored 0.1981. Each donor supplied one 1,800-cell patch. Errors use the source’s tissue-normalized fluorescence z units. [Source study](https://doi.org/10.1038/s41586-023-05915-x) · [CC0 data](https://doi.org/10.5061/dryad.pk0p2ngrf)

## What the MUC2 film shows

One dot is one cell. The 26-second walkthrough follows cell 582203 in a healthy duodenum patch from donor B006. The lab measured a strong MUC2 signal of 2.525 normalized units. Sliding the divider reveals a cell-only estimate of −0.006. Including the eight nearest cells moves that estimate to 0.052. This deliberately chosen example shows how someone can inspect a model error. The eight-donor comparison above covers all 14,400 scored cells.

The Space-map study separately tested forecasts of cell packing in four deeper sections. The spatial model averaged 11.12 profiles/bin absolute error, compared with 11.91 for repeating the last section. The full stack had already been registered. Geometry adapted from Han et al., Supplementary Dataset 2, under CC BY 4.0. [Paper](https://doi.org/10.1038/s41592-026-03310-8) · [Stanford release](https://snyderlabs.stanford.edu/spacemap/) · [License](https://creativecommons.org/licenses/by/4.0/)
