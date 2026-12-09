# Choosing four tissue fields for follow-up

The primary decision is to select four disjoint 512 × 512 source-pixel squares on one healthy duodenum section. A researcher wants the cell-type proportions among cells in those squares to resemble the whole section. All candidate methods get the same area budget and the same eligible squares. One, two and eight fields are sensitivity analyses.

## Inputs and split

Use the eight archived Hickey duodenum regions. Scout inputs are the published, tissue-normalized Cytokeratin, CD45 and Vimentin intensities and the tissue-local x and y coordinates. For each held-out donor, fit a standard scaler and eight k-means groups on up to 4,096 randomly sampled cells from each of the other seven donors using fixed seeds. The scout profiles across the entire held-out section are available at planning time. The 25 published Cell Type categories are withheld until scoring. Labels are author annotations derived from the broader marker panel, which includes the scout channels.

Anchor the candidate grid at image pixel zero. Require 32 or more cells per field and an upper corner inside the section’s observed coordinate extent. Include edge cells in the whole-section composition. Use half-open rectangles and pooled cell counts. Publish source IDs for donors, bounds in local image pixels and actual selected cell counts.

## Methods and endpoint

- The atlas planner matches the pooled scout-group proportions to those of the whole section. Greedily add a field that minimizes total variation distance, then make improving single-field exchanges until the objective is locally optimal.
- Draw 2,000 uniform random plans without replacement per donor and budget. Report their expected error.
- Select a spatially spread plan by starting nearest the cell-weighted center and repeatedly choosing the farthest field from the current set.
- Reimplement the published S2-omics balance, coverage and size score with equal exponents. Use occupied 64-pixel squares as valid superpixels and their majority scout cluster as the cluster label. Maximize the joint score in pairs over the same disjoint candidate grid. This compares the published selection objective on shared scout measurements. The original method extracts clusters from H&E images. [S2-omics](https://doi.org/10.1038/s41556-025-01811-w)

Score each plan by half the sum of absolute differences between its 25 cell-type proportions and the section reference. Report 100 times this total variation distance in percentage points, averaged equally over donors. Smaller is better. Report donor results, worse cases and sensitivity to omitting one donor score. The source sections were previously explored for the separate MUC2 study. This retrospective design study has eight donors, one tissue type and no prospectively acquired fields.

## Results

All 377,540 cells contribute to a whole-section reference across eight donors. There were 1,714 eligible fields in total. The primary metric is total variation distance times 100. An error of 16 points means about 16 out of 100 units of cell-type proportion would need to move between categories to match the full mix. The unit of analysis is a donor section.

| Fields per section | Match section | Spatially spread | Adapted S2-omics score | Random mean |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 26.58 | 47.46 | 28.17 | 43.17 |
| 2 | 20.81 | 33.22 | 25.11 | 30.47 |
| **4** | **16.22** | **19.38** | **19.46** | **20.80** |
| 8 | 11.22 | 16.00 | 17.13 | 14.23 |

The four-field gain over the random mean was **4.58 percentage points**. Omitting one donor score at a time gives gains from 3.31 to 5.91 points, holding the original fitted folds fixed. Six donors had lower errors by more than twice the Monte Carlo standard error of their random mean. B011 was effectively tied (16.65 vs 16.67, Monte Carlo SE 0.18). B008 was worse (20.02 vs 15.29). In B008 the planned fields contained 15.38% CD4+ T cells, compared with 5.96% in the section. B012 retained the largest absolute planner error at 23.87 points.

[Donor results figure](../outputs/field-benchmark.png) · [Full plans and scores](../public/data/field-study.json)

## Exploratory grouping check

After reviewing the primary results, we repeated the same split, field search and scoring using a simpler rule. Split each of the three proteins above or below its training median to obtain eight groups. At budgets of 1, 2, 4 and 8 fields, its mean errors were 26.74, 20.52, **15.24** and 10.75 points. This check isolates the grouping step. Learned clusters offered no observed advantage at the primary four-field budget. Both strategies can be run on an imported section. Confirm the follow-up on new donors before choosing a default from these results.

## Scope for use

The unsupervised scout model learns from the three available channels. Selection matches the resulting eight group proportions over the section using pooled cell counts. It approximates a discrete subset optimization. Greedy initialization and improving exchanges give a local solution. The exported rectangles form an unweighted, fixed-area sample. Rare cell types can be absent, especially at small budgets.

The S2-omics score comparator uses the paper’s three equally weighted terms and joint pair search over every disjoint pair available at each step. Tissue coverage is the fraction of occupied 64-pixel subtiles and balance is cosine similarity to a uniform mixture of eight scout groups. The size term is a logistic function of the selected fraction of occupied subtiles. It optimizes diversity and tissue content, while the atlas aims to preserve natural proportions. No paired H&E images or pathology foundation-model embeddings were supplied here. The comparison is restricted to this shared-input task. [Published objective and search](https://doi.org/10.1038/s41556-025-01811-w) · [Earlier work on representative imaging fields](https://pmc.ncbi.nlm.nih.gov/articles/PMC10620917/)

Scout channels and validation labels come from the same existing multiplex assay. The author labels used the broader protein panel and included label transfer for several donors. They provide a withheld computational reference. The study does not establish prospective imaging savings, reproducibility after restaining, performance for other organs, or preservation of every rare population. The shipped model for user-supplied tables is fitted on all eight donors and expects comparable tissue-normalized measurements. Imported sections have no displayed validation score.
