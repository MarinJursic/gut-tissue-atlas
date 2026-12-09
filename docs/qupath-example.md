# Open a four-field plan in QuPath

1. Open **B006-scout.png** as an image in QuPath. It shows the measured cell centers in public healthy duodenum section B006. Darker points have higher published Cytokeratin intensity. Color clips at −1 and 3 tissue-normalized z units. The 6-pixel glyph radius is a display choice.
2. Choose **File → Import objects from file** and open **example-field-plan.geojson**. The four named squares are the planner’s chosen fields. Each covers 512 × 512 full-resolution source pixels. The accompanying coordinate table lists the number of segmented cells in each field.
3. Select an annotation to inspect its location. For another image, check its origin, orientation, registration and resolution against the scout table before using its coordinates. This example uses region-local x and y. The archive’s array-wide Xcorr and Ycorr use a different frame.

The reference image is a rendering of published cell measurements. It preserves the coordinate origin and extent of B006 (9,407 × 9,071 pixels). The lab’s raw microscopy image is available through the source collection. The planner used Cytokeratin, CD45 and Vimentin, and the scout model for this plan was fitted on the other seven donors. The image and rectangles were derived from the Hickey CODEX intestine data (CC0). [Data and units](https://doi.org/10.5061/dryad.pk0p2ngrf) · [QuPath annotation coordinates](https://qupath.readthedocs.io/en/stable/docs/advanced/exporting_annotations.html)

QuPath 0.7.1 loaded all four polygons as named annotation objects and verified every bound and area against the coordinate table on this reference image. From the repository, the check can be repeated with:

```sh
QuPath script -i=outputs/B006-scout.png -a=outputs/example-field-plan.geojson -a=outputs/example-field-plan.csv tests/qupath-example.groovy
```
