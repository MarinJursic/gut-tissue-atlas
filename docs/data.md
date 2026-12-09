# Marker data and provenance

John W. Hickey and colleagues acquired multiplexed CODEX antibody fluorescence in intestinal tissue. The authors report 7 µm sections, 20× Keyence imaging, cell segmentation and normalization of per-cell, area-averaged fluorescence within tissue. X and Y in the source region are image pixels. MUC2 and the predictors are normalized protein-marker intensities. The release includes no donor clinical metadata. [Publication](https://doi.org/10.1038/s41586-023-05915-x) · [Dryad dataset and field dictionary](https://doi.org/10.5061/dryad.pk0p2ngrf) · [CC0 Zenodo mirror](https://zenodo.org/records/7311360)

## Pinned acquisition

The Dryad API identifies version 11, version ID 255258, file 2572152. The public Zenodo mirror is record 7311360, dated September 13, 2023. Both index the 2,910,503,850-byte file <code>23_09_CODEX_HuBMAP_alldata_Dryad_merged.csv</code>. Dryad lists full-file SHA-256 <code>2e466b80980588c19585906a37547c91f227d2ff88b184f6f2f9015af8bab432</code>. The acquisition script verifies instead the exact bytes it uses.

The header plus half-open byte interval [606904462, 1026068986) contains 377,540 complete Duodenum records. The interval ends at the start of the first following Ileum record. The SHA-256 of header plus records is <code>b1dbdacfbbff7a0f07769f7eb443406c10734c81b61955b2e8e1964f1948e835</code>. The code verifies the header separately, the region label on every row, and one unique duodenum region per donor. [Acquisition and patch selection](../analysis/marker_source.py)

| Donor | Cells in source region | Retained with context | Scored |
| --- | ---: | ---: | ---: |
| B004 | 44,170 | 2,197 | 1,800 |
| B005 | 23,558 | 2,088 | 1,800 |
| B006 | 56,310 | 2,113 | 1,800 |
| B008 | 78,213 | 2,178 | 1,800 |
| B009 | 43,092 | 2,136 | 1,800 |
| B010 | 34,133 | 2,118 | 1,800 |
| B011 | 66,845 | 2,189 | 1,800 |
| B012 | 31,219 | 2,221 | 1,800 |
| **Total** | **377,540** | **17,240** | **14,400** |

The core is the 1,800 nearest cells to a coordinate-selected center. The released halo includes every cell needed to reproduce up to 24 non-self nearest neighbors for each core cell, including distance ties. Cells in the halo supply context and are excluded from fitting and scoring. One source row per cell is retained, with the original archive ID. The compact CSV stores six decimals.

## Files

- <code>marker-patches.csv.gz</code> contains the donor, archive cell ID, X, Y, core flag, normalized MUC2 and nine other normalized markers. This file alone supports an offline refit.
- <code>marker-predictions.bin</code> is a little-endian float32 matrix with one row per core cell, grouped by the donor order in the manifest. Integer IDs and source pixel coordinates in this subset are exactly representable. Column names, hashes, donor order, nested scores, selected parameters and training display limits are in <code>marker-study.json</code>.
- The Space-map specimen and packing data are indexed independently. The 3D point cloud represents B014-H-a1. The MUC2 maps represent B004 through B012 as listed above. [Space-map dataset notes](geometry.md)

The upstream dataset is dedicated to the public domain under CC0 1.0. The figure, comparison maps and model results were computed for this project. The upstream authors supply the measurements, segmentation and published normalization.

## Release verification

The compact-data audit compares predictions from each donor fold with a refit after replacing that donor's target vector. A second intervention replaces every MUC2 value before feature construction and checks that every graph and cell feature stays identical. The browser suite verifies donor and model selection, shared cell identity and numeric readouts for all ten predictors, as well as the original viewer's keyboard, mobile and projection controls.

## Field planner

The field benchmark uses all 377,540 region-local cell positions and a compact summary of the three scout markers. The 25 paper-analysis Cell Type labels enter only the evaluation. The source hash, eight section density maps, eligible rectangle bounds, selections, failure groups and errors are recorded in `field-study.json`. `field-replay.json.gz` stores sufficient counts to repeat the selection and scoring. `field-model.json` contains the all-donor deployment scaler and eight centroids, distinct from the donor-excluded fits used for evaluation. The importer accepts normalized scout tables and processes them locally. [Protocol and results](field-protocol.md)
