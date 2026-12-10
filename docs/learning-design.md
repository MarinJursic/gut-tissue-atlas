# From the gut to its cells

The walkthrough asks a question a newcomer can answer by moving one square. If a microscope can image only four places, how much does the choice of place affect what you count?

## Why this sequence

Utah’s *Cell Size and Scale* lets a learner move from familiar objects to microscopic ones with one control. The Human Reference Atlas Organ Gallery places tissue blocks in a larger anatomical context. Here visitors start with a rotatable organ, then open a measured slice by selecting the copper bend. The information button and screen reader descriptions explain that the microscope data come from another person. [Utah teaching materials](https://teach.genetics.utah.edu/content/cells/) · [Human Reference Atlas applications](https://apps.humanatlas.io/) · [NIDDK digestive anatomy](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works)

Heer and Robertson tested animated transitions between statistical graphics. Their experiments support using motion to help people track marks as a view changes. Here, the outlined field stays in the same measured coordinate system as the camera moves closer. Keeping that field connected to its cell locations should help a newcomer understand the zoom. That is a design hypothesis for this interface. [Original experiments](https://idl.uw.edu/papers/animated-transitions)

| Action | What changes | What it teaches |
| --- | --- | --- |
| Turn the intestine | The copper bend rotates with the rest of the reference surface. | The duodenum is the first part of the small intestine, just beyond the stomach. |
| Open the slice | A labeled handoff introduces a measured map from one donor. Four squares mark microscope-sized fields. | A tissue section is a thin slice containing many cells. |
| Open the outlined field and pick a cell | The same coordinates enlarge. The selected cell links to the eight closest other centers. | Here, a neighborhood is defined by physical proximity. Connections depict distance. |
| Switch A to B | One square moves and three stay fixed. The sampled share changes. The section-wide reference stays at 29.5%. | Sampling a different place can change the mix a researcher reports. |

The initial selected cell is the annotated enterocyte nearest the center of field A. Neighbors are computed across the entire section, using Euclidean distance in source-image pixels. Equal distances are resolved by source order. The first neighborhood includes five annotated enterocytes among eight neighbors. This example illustrates the local group.

Sampling A gives 212 enterocytes among 770 selected cells. Sampling B gives 318 among 768. These are counts from a static, measured specimen. B was chosen as an illustrative alternative with nearly the same cell count in the fourth field. The article and the tissue atlas describe enterocytes’ absorptive role. This viewer uses the authors’ cell-type labels as a proxy for that role. [Hickey et al.](https://doi.org/10.1038/s41586-023-05915-x) · [Measurements](https://doi.org/10.5061/dryad.pk0p2ngrf) · [Human Protein Atlas](https://www.proteinatlas.org/humanproteome/tissue/intestine)

## Anatomy and specimen provenance

The small intestine reference is by Kristen Browne and Heidi Schlehlein for HuBMAP’s Human Reference Atlas. It is based on the National Library of Medicine’s Visible Human Male. The offline viewer uses the v1.2 surface, preserves its triangle connectivity and applies a display transform, quantization, shading and a copper highlight to the duodenum. Regenerate the compact 3D asset with the command below. It checks the source GLB digest before selecting the eight visible organ surface meshes. [Reference organ and creators](https://doi.org/10.48539/HBM789.XTDK.794) · [Pinned GLB](https://github.com/hubmapconsortium/ccf-3d-reference-object-library/blob/f1a3a63f110e27ff0736047d52d04dba5d3087f9/VH_Male/v1.2/VH_M_Small_Intestine.glb) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

```sh
python analysis/reference_organ.py
```

All subsequent microscope views in the walkthrough use Hickey donor B006. The organ transition identifies the anatomical region. The data do not establish an extraction point on the reference mesh. The separate rotatable 16-section stack under **Explore 3D tissue** is from Space-map donor B014-H-a1. [Space-map geometry](geometry.md)

## A first-use test

Give a first-time visitor the opening screen without an introduction. Allow 30 seconds to start and two minutes to explore. Observe their first action and ask three questions without pointing to controls.

1. Where in the body did you start, and what does a dot represent after zooming in?
2. Pick a different cell. What do the lines tell you about the other cells?
3. Move the fourth square. Which choice is closer to the whole slice, and what practical decision could that inform?

Record whether the visitor starts unaided, distinguishes a nearby cell from a signaling partner, identifies A as closer in this specimen, and can explain why a researcher would care where a microscope looks. Repeat with a phone and with reduced motion. The browser checks below verify data and interaction behavior. A participant comprehension study is still pending.
