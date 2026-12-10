import "./style.css";
import { guidedAtlas } from "./guide.js";
import fieldSource from "../public/data/field-lens.json";
import lensPage from "atlas:field-lens";
import { fieldPlanner } from "./field-planner.js";
import study from "../public/data/study.json";
import packedProfiles from "../public/data/profiles.bin";
import packedCounts from "../public/data/counts.bin";
import packedPrediction from "../public/data/predictions.bin";
import packedMask from "../public/data/mask.bin";
import { pointScene } from "./scene.js";
import { markerMaps } from "./markers.js";
import { linkedMaps } from "./maps.js";
import { binOf, fmt, sid } from "./geometry.js";
const $ = (id) => document.getElementById(id);
function initialize() {
  const data = {
    study,
    profiles: new Uint32Array(
      packedProfiles.buffer,
      packedProfiles.byteOffset,
      packedProfiles.byteLength / 4,
    ),
    counts: new Uint16Array(
      packedCounts.buffer,
      packedCounts.byteOffset,
      packedCounts.byteLength / 2,
    ),
    predictions: new Float32Array(
      packedPrediction.buffer,
      packedPrediction.byteOffset,
      packedPrediction.byteLength / 4,
    ),
    mask: packedMask,
  };

  const s = {
    mode: "volume",
    layer: 16,
    encoding: "relief",
    spacing: "spread",
    selected: null,
    yaw: 1.38,
    tilt: 1.39,
    zoom: 1,
  };
  let view = "guide";
  let guide;
  const marks = Array.from({ length: study.sections.length }, () => {
    const mark = document.createElement("i");
    document.querySelector(".section-marks").append(mark);
    return mark;
  });
  const planner = fieldPlanner();
  const scene = pointScene($("cloud"), $("overlay"), data, s, (i) => {
    s.selected = i;
    update();
  });
  const maps = linkedMaps(data);
  const marker = markerMaps();
  function update() {
    const flat = s.mode === "slice";
    $("volume").setAttribute("aria-pressed", String(!flat));
    $("slice").setAttribute("aria-pressed", String(flat));
    $("layer").value = s.layer;
    marks.forEach((mark, i) =>
      mark.classList.toggle("active", i + 1 === s.layer),
    );
    $("reliefNote").hidden = s.encoding !== "relief";
    $("legMin").parentElement.hidden = s.encoding === "relief";
    $("layerOut").textContent = sid(s.layer) + " / 16";
    const z = (s.layer - 1) * study.spacingUm;
    $("layer").setAttribute(
      "aria-valuetext",
      `Section ${s.layer}, relative depth ${z} micrometers`,
    );

    $("spaceWrap").hidden = flat;
    $("legMin").textContent = s.encoding === "depth" ? "0 µm" : "0";
    $("legMax").textContent =
      s.encoding === "depth" ? "75 µm" : study.scaleMax + "+ profiles / bin";
    $("stageHint").textContent = flat
      ? `${z} µm depth · Select a point to inspect`
      : "Drag to rotate · Click to inspect";
    $("cloud").setAttribute(
      "aria-label",
      flat
        ? "Two-dimensional section. Click to inspect a profile, or use Enter and arrow keys."
        : "3D duodenum. Drag or use arrow keys to rotate. Pinch or use plus and minus to zoom. Enter inspects a measured profile.",
    );
    $("profileText").hidden = s.selected === null;
    if (s.selected !== null) {
      const i = s.selected,
        sec = Math.floor(i / study.displayPerSection) + 1;
      const x = data.profiles[i * 3] / 16,
        y = data.profiles[i * 3 + 1] / 16,
        row = data.profiles[i * 3 + 2],
        idx = binOf(x, y, study);
      const measured = data.counts[(sec - 1) * study.grid ** 2 + idx];
      $("profileText").innerHTML =
        `<span class="profile-id num">${sid(sec)} / ROW ${fmt(row)}</span><div class="facts">X ${fmt(+x.toFixed(1))} · Y ${fmt(+y.toFixed(1))} px<br>Z ${(sec - 1) * 5} µm · ${measured} profiles / bin</div>`;
      $("pick").innerHTML = 'Next profile <span aria-hidden="true">→</span>';
    }
    $("footerMeta").textContent =
      view === "plan"
        ? planner.footer()
        : view === "markers"
          ? "1,800 cells per patch · 8 donors"
          : view === "experiment"
            ? maps.footer()
            : `${fmt(study.displayPerSection * (flat ? 1 : s.layer))} displayed profiles · ${study.sections.length} source sections · 1 donor`;
    scene.draw();
  }
  function show(name) {
    view = name;
    document.body.dataset.view = name;
    $("guide").hidden = name !== "guide";
    if (name === "guide") {
      guide ??= guidedAtlas(fieldSource);
      guide.show(location.hash.slice(1));
    } else guide?.suspend();
    $("fieldLens").hidden = name !== "lens";
    if (name === "lens" && !$("lensFrame").hasAttribute("srcdoc")) {
      $("lensFrame").srcdoc = lensPage.replace("/* INLINE_DATA */", () =>
        JSON.stringify(fieldSource),
      );
    }
    if ($("studies").open) $("studies").close();
    $("fieldPlan").hidden = name !== "plan";
    $("navPlan").setAttribute("aria-pressed", String(name === "plan"));
    const exp = name === "experiment";
    const isMarker = name === "markers";
    $("specimen").hidden = name !== "specimen";
    $("markers").hidden = !isMarker;
    $("navMarker").setAttribute("aria-pressed", String(isMarker));
    $("experiment").hidden = !exp;
    $("navSpec").setAttribute("aria-pressed", String(name === "specimen"));
    $("navExp").setAttribute("aria-pressed", String(exp));
    update();
    if (name === "plan") planner.draw();
    if (exp) maps.draw();
    if (isMarker) marker.draw();
    window.scrollTo(0, 0);
  }
  for (const [id, mode] of [
    ["volume", "volume"],
    ["slice", "slice"],
  ]) {
    $(id).onclick = () => {
      scene.setMode(mode);
      s.selected = null;
      update();
    };
  }
  $("layer").oninput = (e) => {
    s.layer = Number(e.target.value);
    s.selected = null;
    update();
  };
  $("encoding").onchange = (e) => {
    s.encoding = e.target.value;
    update();
  };
  $("spacing").onchange = (e) => {
    s.spacing = e.target.value;
    update();
  };
  $("zoomIn").onclick = () => scene.zoom(1.22);
  $("zoomOut").onclick = () => scene.zoom(1 / 1.22);
  $("reset").onclick = () => scene.reset();
  $("pick").onclick = () => {
    $("specSettings").close();
    scene.pickCenter();
    $("cloud").focus();
  };
  const routes = {
    plan: "plan",
    lens: "lens",
    muc2: "markers",
    tissue: "specimen",
    packing: "experiment",
  };
  document.querySelector(".skip").onclick = (event) => {
    event.preventDefault();
    $("main").focus();
  };
  function route() {
    show(routes[location.hash.slice(1)] || "guide");
  }
  for (const [id, hash] of [
    ["navPlan", "plan"],
    ["navMarker", "muc2"],
    ["navSpec", "tissue"],
    ["navExp", "packing"],
  ]) {
    $(id).onclick = () => {
      location.hash = hash;
    };
  }
  window.addEventListener("hashchange", route);
  $("methodCopy").innerHTML = `
    <h3>Choosing fields for imaging</h3><p>Eight scout groups are learned from three protein measurements. The planner selects disjoint 512-pixel fields whose combined scout profile resembles the section. Author cell-type labels are used only to score the plans. Each benchmark donor is excluded when fitting its scout groups. Four-field error averaged 16.22 points against 20.80 for random fields. A follow-up using high/low protein groups scored 15.24 on the same donors. The S2-omics comparison adapts its published selection score to these three scout proteins. <a href="https://doi.org/10.1038/s41556-025-01811-w">S2-omics paper</a> · <a href="https://doi.org/10.5061/dryad.pk0p2ngrf">Source data</a>.</p>
    <h3>Masked MUC2 in eight donors</h3><p>The marker study uses separate 2D CODEX sections published by Hickey et al. One 1,800-cell duodenum patch per donor is evaluated using models trained on the other seven donors. Inputs are nine other measured protein markers, with optional means over 8 or 24 neighboring cells. MUC2 and annotation labels are excluded from all inputs. Lines around a selected cell show the neighbors used by its spatial model. Color uses a shared training-derived scale. Select a cell to read its unclipped values. Model selection uses inner donor holdouts. The source supplies tissue-normalized fluorescence in z units. A fixed-scale smooth absolute loss is an exploratory follow-up. <a href="https://doi.org/10.5061/dryad.pk0p2ngrf" target="_blank" rel="noreferrer">CC0 source data</a>.</p>
    <p>The cell-only and neighborhood models averaged 0.3027 and 0.3007 mean absolute error across donors. Neighbors helped in three of eight donors. A constant training median scored 0.1981. <a href="https://doi.org/10.1038/s41586-023-05915-x">Source paper</a>.</p>
    <h3>One duodenum, sixteen sections</h3><p>Han et al. imaged healthy human duodenum block B014-H-a1 from one donor with CODEX on an Akoya PhenoCycler-Fusion 2.0 at 40×. Space-map registered the serial sections. A dot marks a segmented profile. Adjacent sections can intersect the same physical cell.</p>
    <h3>Geometry and color</h3><p>Supplementary Dataset 2 contains ${fmt(study.total)} profiles. The relief uses all profiles. The point view samples ${fmt(study.displayPerSection)} per section. X and Y use aligned image coordinates in registration pixels. Section centers are 5 µm apart, relative to S01. Both 3D spacing settings exaggerate depth for inspection. Lateral physical calibration is unavailable in this table.</p>
    <p>Local count uses every source profile in a ${study.bin} × ${study.bin} pixel bin. In relief view the copper section is the current selection. The two point-cloud views color profiles by section depth or local count. The count scale saturates at the training 99th percentile. Volume shading adds a depth cue. The coordinate file contains no per-cell protein-marker intensities.</p>
    <h3>Predicting local packing</h3><p>Four ridge regressions predict S13–S16 from S11 and S12. Inputs are the counts in the same bin and the mean of its eight neighbors in each observed section. Each horizon uses earlier section pairs and targets wholly within S01–S12 for training. Scaling is fitted on training inputs. The baseline repeats S12.</p>
    <p>Evaluation covers ${fmt(study.maskBins)} bins averaging at least one profile across training sections. The two maps use this same field and scale. The mean absolute error across ${fmt(study.testBins)} observations was ${study.model.toFixed(2)} profiles per bin for the model and ${study.baseline.toFixed(2)} for the baseline.</p>
    <h3>Scope and reuse</h3><p>One registered specimen supports a within-block comparison. Section bins are spatially correlated. Alignment used the published full stack. Section loss, deformation and segmentation can affect counts. This experiment evaluates morphology after registration.</p>
    <p>Geometry adapted from Rongduo Han et al., <em>Space-map</em> (2026), Supplementary Dataset 2. Changes include sampling, quantization, aggregation and predictions. The results are based in part on data generated by the NIH Human BioMolecular Atlas Program.</p>
    <p><a href="https://doi.org/10.1038/s41592-026-03310-8" target="_blank" rel="noreferrer">Paper</a> · <a href="https://snyderlabs.stanford.edu/spacemap/" target="_blank" rel="noreferrer">Stanford release</a> · <a href="https://doi.org/10.35079/HBM632.RMQV.469" target="_blank" rel="noreferrer">HuBMAP collection</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>`;
  $("methodOpen").dataset.dialog = "methods";
  document.querySelectorAll("[data-dialog]").forEach((button) => {
    button.onclick = () => $(button.dataset.dialog).showModal();
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.querySelector(".close").onclick = () => dialog.close();
    dialog.onclick = (event) => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        dialog.close();
    };
  });
  $("specNotes").onclick = () => {
    $("studies").close();
    $("methods").showModal();
  };
  const full = $("stageFull");
  if (!document.fullscreenEnabled) full.hidden = true;
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      full.hidden = true;
    }
  };
  document.addEventListener("fullscreenchange", () => {
    const label = document.fullscreenElement
      ? "Exit fullscreen"
      : "Enter fullscreen";
    full.title = label;
    full.setAttribute("aria-label", label);
  });
  $("cloud").addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      s.selected = null;
      update();
    }
  });
  route();
}
try {
  initialize();
} catch (error) {
  $("loadError").hidden = false;
  $("loadError").textContent =
    "The specimen could not load. Reopen the atlas or rebuild the local file.";
  console.error(error);
}
