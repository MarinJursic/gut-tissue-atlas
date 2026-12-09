import study from "../public/data/field-study.json";
import importWorker from "atlas:field-worker";

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");
const side = study.side,
  sub = study.densitySide;
const localKey = "__import";
export function fieldPlanner() {
  const donor = $("planDonor"),
    budget = $("planBudget"),
    method = $("planMethod"),
    canvas = $("planCanvas");
  for (const name of Object.keys(study.sections))
    donor.add(new Option(name, name));
  let local,
    active = 0,
    points = [],
    transform,
    run = null;
  const section = () =>
    donor.value === localKey ? local : study.sections[donor.value];
  const result = () => section().budgets[budget.value][method.value];
  function footer() {
    return (
      fmt(section().totalCells) +
      " cells · " +
      fmt(section().fields.length) +
      " eligible fields"
    );
  }
  function readPixels() {
    const s = section();
    if (s.sparse) return s.sparse;
    const raw = atob(s.density.pixels),
      dots = [];
    for (let i = 0; i < raw.length; i++) {
      const n = raw.charCodeAt(i);
      if (n)
        dots.push([i % s.density.width, Math.floor(i / s.density.width), n]);
    }
    return dots;
  }
  function draw() {
    if ($("fieldPlan").hidden || !points.length) return;
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2),
      cw = Math.round(w * ratio),
      ch = Math.round(h * ratio);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(cw / w, 0, 0, ch / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let xmin = Infinity,
      ymin = Infinity,
      xmax = -Infinity,
      ymax = -Infinity,
      peak = 0;
    for (const [x, y, n] of points) {
      xmin = Math.min(xmin, x);
      xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
      peak = Math.max(peak, n);
    }
    const pad = 17,
      scale = Math.min(
        (w - 2 * pad) / ((xmax - xmin + 1) * sub),
        (h - 2 * pad) / ((ymax - ymin + 1) * sub),
      );
    const x0 = (w - (xmax - xmin + 1) * sub * scale) / 2 - xmin * sub * scale;
    const y0 = (h - (ymax - ymin + 1) * sub * scale) / 2 - ymin * sub * scale;
    transform = { x0, y0, scale };
    for (const [x, y, n] of points) {
      const t = Math.sqrt(n / peak);
      ctx.fillStyle =
        "rgb(" +
        [243 - 142 * t, 241 - 138 * t, 232 - 139 * t]
          .map(Math.round)
          .join(",") +
        ")";
      ctx.fillRect(
        x0 + x * sub * scale,
        y0 + y * sub * scale,
        sub * scale + 0.12,
        sub * scale + 0.12,
      );
    }
    for (const [j, id] of result().indices.entries()) {
      const [x, y] = section().fields[id],
        px = x0 + x * scale,
        py = y0 + y * scale,
        len = scale * side;
      ctx.fillStyle = "rgba(169,65,33,.12)";
      ctx.fillRect(px, py, len, len);
      ctx.strokeStyle = j === active ? "#562216" : "#a44529";
      ctx.lineWidth = j === active ? 2.7 : 1.6;
      ctx.strokeRect(px, py, len, len);
      const fs = w < 420 ? 10 : 12;
      ctx.fillStyle = j === active ? "#562216" : "#944027";
      ctx.fillRect(px, py, fs + 3, fs + 3);
      ctx.font = "600 " + fs + "px system-ui";
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(j + 1), px + (fs + 3) / 2, py + (fs + 3) / 2);
    }
  }
  function refresh() {
    const s = section(),
      plan = result(),
      [x, y, n] = s.fields[plan.indices[active]];
    $("planFieldTitle").textContent =
      "Field " +
      (active + 1) +
      " of " +
      plan.indices.length +
      " · " +
      fmt(n) +
      " cells";
    $("planBounds").textContent =
      "x " +
      fmt(x) +
      "–" +
      fmt(x + side) +
      "  ·  y " +
      fmt(y) +
      "–" +
      fmt(y + side) +
      " px";
    $("planCanvas").setAttribute(
      "aria-label",
      "Selected field " +
        (active + 1) +
        " of " +
        plan.indices.length +
        ". Use left and right arrows to inspect each field.",
    );
    if (donor.value === localKey) {
      $("planScore").textContent =
        "This plan covers " +
        fmt(plan.cells) +
        " cells. Scoring its cell-type mix requires independent cell-type annotations.";
      $("planGap").textContent = "";
    } else {
      const random = s.budgets[budget.value].random.mean,
        gap = plan.largestGap;
      $("planScore").textContent =
        "Cell-type composition error is " +
        plan.error.toFixed(2) +
        " percentage points. The average for " +
        fmt(study.trials) +
        " random plans is " +
        random.toFixed(2) +
        ". Lower is better.";
      $("planGap").textContent =
        "Largest difference: " +
        gap.label +
        " cells make up " +
        gap.selectedPct.toFixed(1) +
        "% of the plan and " +
        gap.sectionPct.toFixed(1) +
        "% of this section.";
    }
    if (!$("fieldPlan").hidden) $("footerMeta").textContent = footer();
    draw();
  }
  function loadSection() {
    active = 0;
    const budgets = Object.keys(section().budgets);
    const previous = budget.value || "4";
    budget.replaceChildren(
      ...budgets.map(
        (b) => new Option(b + " " + (b === "1" ? "field" : "fields"), b),
      ),
    );
    budget.value = budgets.includes(previous) ? previous : budgets.at(-1);
    const available = section().budgets[budget.value];
    for (const option of method.options)
      option.disabled = !available[option.value];
    if (!available[method.value]) method.value = "match";
    points = readPixels();
    refresh();
  }
  donor.onchange = () => {
    stopImport();
    $("planMessage").textContent = "";
    loadSection();
  };
  budget.onchange = method.onchange = () => {
    active = 0;
    refresh();
  };
  canvas.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const count = result().indices.length;
    active =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? count - 1
          : (active + count + (e.key === "ArrowLeft" ? -1 : 1)) % count;
    refresh();
  };
  canvas.onpointerdown = (e) => {
    if (!transform) return;
    const rect = canvas.getBoundingClientRect(),
      { x0, y0, scale } = transform;
    const px = (e.clientX - rect.left - x0) / scale,
      py = (e.clientY - rect.top - y0) / scale;
    const j = result().indices.findIndex((id) => {
      const [x, y] = section().fields[id];
      return x <= px && px < x + side && y <= py && py < y + side;
    });
    if (j >= 0) {
      active = j;
      refresh();
    }
  };
  $("exportPlan").onclick = () => {
    const own = donor.value === localKey,
      name = own ? "local-section" : donor.value;
    const modelSource = "https://doi.org/10.5061/dryad.pk0p2ngrf";
    const source = own ? "User-supplied scout table" : modelSource;
    const rows = [
      [
        "section",
        "method",
        "model",
        "x_min_px",
        "y_min_px",
        "x_max_exclusive_px",
        "y_max_exclusive_px",
        "observed_cells",
        "source",
        "model_source",
      ],
    ];
    for (const id of result().indices) {
      const [x, y, n] = section().fields[id];
      rows.push([
        name,
        method.value,
        own ? "full-cohort scout model" : "donor-held-out scout model",
        x,
        y,
        x + side,
        y + side,
        n,
        source,
        modelSource,
      ]);
    }
    const polygons = $("planFormat").value === "geojson";
    const features = rows
      .slice(1)
      .map(([section, method, model, x, y, x1, y1, n], i) => ({
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [x, y],
              [x1, y],
              [x1, y1],
              [x, y1],
              [x, y],
            ],
          ],
        },
        properties: {
          objectType: "annotation",
          name: "Field " + (i + 1),
          section,
          method,
          model,
          observed_cells: n,
          source,
          model_source: modelSource,
          units: "source image pixels",
          classification: { name: "Planned field", color: [151, 61, 37] },
        },
      }));
    const content = polygons
      ? JSON.stringify({ type: "FeatureCollection", features }, null, 2) + "\n"
      : rows.map((r) => r.join(",")).join("\n") + "\n";
    const a = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([content], {
        type: polygons ? "application/geo+json" : "text/csv;charset=utf-8",
      }),
    );
    a.href = url;
    a.download =
      name + "-" + budget.value + "-fields." + (polygons ? "geojson" : "csv");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  function stopImport() {
    if (run) {
      run.worker.terminate();
      URL.revokeObjectURL(run.url);
      run = null;
    }
  }
  $("planFile").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    stopImport();
    e.target.value = "";
    const url = URL.createObjectURL(
      new Blob([importWorker], { type: "text/javascript" }),
    );
    const worker = new Worker(url);
    run = { worker, url };
    $("planMessage").textContent = "Planning fields locally…";
    worker.onmessage = ({ data }) => {
      stopImport();
      if (data.error) {
        $("planMessage").textContent = data.error;
        return;
      }
      local = data.section;
      if (![...donor.options].some((o) => o.value === localKey))
        donor.add(new Option("Imported section", localKey));
      donor.value = localKey;
      loadSection();
      $("planMessage").textContent =
        "Plan ready for " +
        file.name +
        ". Close settings to inspect and export it.";
    };
    worker.onerror = () => {
      stopImport();
      $("planMessage").textContent =
        "The section could not be processed. Check the CSV format.";
    };
    worker.postMessage(file);
  };
  new ResizeObserver(draw).observe(canvas);
  loadSection();
  return { draw, footer };
}
