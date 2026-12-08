import study from "../public/data/marker-study.json";
import binary from "../public/data/marker-predictions.bin";
import support from "../public/data/marker-patches.csv.gz";
import { palette } from "./geometry.js";

const models = {
  spatial: "Cell and neighbors · additive",
  cell: "Cell only · additive",
  median: "Training median",
  shuffled: "Shuffled neighbors · additive",
  linearCell: "Cell only · linear",
  linearSpatial: "Cell and neighbors · linear",
  matchedCell: "Cell only · matched squared loss (follow-up)",
  matchedSpatial: "Cell and neighbors · matched squared loss (follow-up)",
  robustCell: "Cell only · robust loss (follow-up)",
  robustSpatial: "Cell and neighbors · robust loss (follow-up)",
};
const $ = (id) => document.getElementById(id);
const format = (value) => value.toFixed(3);
const colors = Array.from(
  { length: 256 },
  (_, i) => "rgb(" + palette(i / 255).join(",") + ")",
);
const fields = Object.fromEntries(study.columns.map((name, i) => [name, i]));

export function markerMaps() {
  const values = new Float32Array(
    binary.buffer,
    binary.byteOffset,
    binary.byteLength / 4,
  );
  const c = $("markerField"),
    divider = $("divider");
  const count = study.corePerDonor;
  let fold,
    rows,
    model,
    selected = null,
    split = 50;
  let points = [],
    candidates = [],
    neighbors = [],
    positions = [];
  let bounds;
  const get = (i, key) => rows[i * study.columns.length + fields[key]];
  for (const donor of study.donors) $("mDonor").add(new Option(donor, donor));
  for (const [key, label] of Object.entries(models))
    $("mModel").add(new Option(label, key));
  $("mDonor").value = "B006";

  function inspect(index) {
    selected = index;
    neighbors = [];
    $("cellDetail").hidden = selected === null;
    if (selected !== null) {
      const [id, x, y] = points[selected];
      const k = ["spatial", "linearSpatial"].includes(model)
        ? fold.tuning[model].k
        : ["robustSpatial", "matchedSpatial"].includes(model)
          ? 8
          : 0;
      if (k) {
        neighbors = candidates
          .filter((p) => p[0] !== id)
          .map((p) => ({ p, distance: (p[1] - x) ** 2 + (p[2] - y) ** 2 }))
          .sort((a, b) => a.distance - b.distance || a.p[0] - b.p[0])
          .slice(0, k)
          .map((a) => a.p);
      }
      $("mId").textContent = fold.donor + " / Cell " + id;
      $("mValue").textContent =
        "Measured " +
        format(get(index, "measured")) +
        " / Predicted " +
        format(get(index, model)) +
        " z";
    }
    $("mNeighbors").textContent = neighbors.length
      ? neighbors.length + " nearest cells"
      : "";
    c.dataset.neighbors = neighbors.map((p) => p[0]).join(",");
    draw();
  }

  function draw() {
    if ($("markers").hidden || !fold) return;
    const { width: w, height: h } = c.getBoundingClientRect();
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const cw = Math.round(w * dpr),
      ch = Math.round(h * dpr);
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    const ctx = c.getContext("2d");
    ctx.setTransform(cw / w, 0, 0, ch / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const { left, top, dx, dy } = bounds;
    const scale = Math.min((w - 18) / dx, (h - 18) / dy);
    const project = ([, x, y]) => [
      (w - dx * scale) / 2 + (x - left) * scale,
      (h - dy * scale) / 2 + (y - top) * scale,
    ];
    positions = points.map(project);
    const radius = Math.max(
      1.35,
      Math.min(4.4, (Math.min(dx, dy) * scale) / 136),
    );
    const [lo, hi] = fold.displayLimits;
    function dot(x, y, r) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    // Clip each complete rendering so a centroid on the divider has both colors.
    for (const [field, start, end] of [
      ["measured", 0, split / 100],
      [model, split / 100, 1],
    ]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(w * start, 0, w * (end - start), h);
      ctx.clip();
      for (let i = 0; i < count; i++) {
        const t = Math.max(0, Math.min(1, (get(i, field) - lo) / (hi - lo)));
        ctx.fillStyle = colors[Math.round(255 * t)];
        dot(...positions[i], radius);
        ctx.fill();
      }
      ctx.restore();
    }
    if (selected !== null) {
      const [x, y] = positions[selected];
      ctx.strokeStyle = "#47382b";
      ctx.lineWidth = 1;
      for (const neighbor of neighbors) {
        const [px, py] = project(neighbor);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(px, py);
        ctx.stroke();
        dot(px, py, radius + 1.4);
        ctx.stroke();
      }
      dot(x, y, radius + 4);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#f6f5f1";
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#242720";
      ctx.stroke();
    }
  }

  function refresh() {
    const index = $("mDonor").selectedIndex;
    fold = study.folds[index];
    const stride = count * study.columns.length;
    rows = values.subarray(index * stride, (index + 1) * stride);
    points = Array.from({ length: count }, (_, i) => [
      get(i, "source_id"),
      get(i, "x"),
      get(i, "y"),
    ]);
    candidates = points.concat(support[fold.donor] || []);
    const xs = points.map((p) => p[1]),
      ys = points.map((p) => p[2]);
    const left = Math.min(...xs),
      top = Math.min(...ys);
    bounds = {
      left,
      top,
      dx: Math.max(...xs) - left,
      dy: Math.max(...ys) - top,
    };
    model = $("mModel").value;
    const high = [],
      other = [];
    for (let i = 0; i < count; i++) {
      const truth = get(i, "measured");
      (truth >= fold.highThreshold ? high : other).push(
        Math.abs(truth - get(i, model)),
      );
    }
    const mean = (a) =>
      a.length ? format(a.reduce((s, v) => s + v, 0) / a.length) : "—";
    $("mMae").textContent = format(fold.mae[model]);
    $("mHigh").textContent = mean(high);
    $("mOther").textContent = mean(other);
    $("mThreshold").textContent =
      high.length +
      " of " +
      count.toLocaleString("en-US") +
      " cells reach the training donors’ 90th percentile (" +
      format(fold.highThreshold) +
      " z).";
    const [lo, hi] = fold.displayLimits.map((v) => v.toFixed(2));
    $("mScale").innerHTML =
      "<span>Intensity (z)</span><span>" +
      lo +
      '</span><i aria-hidden="true"></i><span>' +
      hi +
      "</span>";
    inspect(selected);
  }
  function changeSplit(next) {
    split = Math.max(0, Math.min(100, next));
    divider.style.setProperty("--split", split + "%");
    divider.setAttribute("aria-valuenow", String(Math.round(split)));
    divider.setAttribute(
      "aria-valuetext",
      Math.round(split) + " percent measured",
    );
    draw();
  }
  function drag(e) {
    const r = c.getBoundingClientRect();
    changeSplit((100 * (e.clientX - r.left)) / r.width);
  }
  divider.onpointerdown = (e) => {
    if (e.button === 0) {
      divider.setPointerCapture(e.pointerId);
      drag(e);
    }
  };
  divider.onpointermove = (e) => {
    if (divider.hasPointerCapture(e.pointerId)) drag(e);
  };
  divider.onkeydown = (e) => {
    const next = {
      ArrowLeft: split - 2,
      ArrowRight: split + 2,
      Home: 0,
      End: 100,
    }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      changeSplit(next);
    }
  };
  c.onpointerdown = (e) => {
    const r = c.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    let best = null,
      nearest = 18 ** 2;
    positions.forEach(([px, py], i) => {
      const distance = (x - px) ** 2 + (y - py) ** 2;
      if (distance < nearest) {
        nearest = distance;
        best = i;
      }
    });
    inspect(best);
  };
  c.onkeydown = (e) => {
    if (e.key === "Escape") {
      inspect(null);
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "Enter"].includes(e.key)) return;
    e.preventDefault();
    inspect(
      selected === null
        ? Math.floor(count / 2)
        : (selected + (e.key === "ArrowLeft" ? -1 : 1) + count) % count,
    );
  };
  $("clearCell").onclick = () => {
    inspect(null);
    c.focus();
  };
  $("mDonor").onchange = () => {
    selected = null;
    refresh();
  };
  $("mModel").onchange = refresh;
  new ResizeObserver(draw).observe(c);
  refresh();
  return { draw };
}
