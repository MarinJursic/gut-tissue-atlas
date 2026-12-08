import study from "../public/data/marker-study.json";
import binary from "../public/data/marker-predictions.bin";
import { palette } from "./geometry.js";

const models = {
  spatial: "Additive · cell + neighbors",
  cell: "Additive · cell only",
  median: "Training median",
  shuffled: "Additive · shuffled neighbors",
  linearCell: "Linear · cell only",
  linearSpatial: "Linear · cell + neighbors",
  matchedCell: "Matched squared loss · cell (follow-up)",
  matchedSpatial: "Matched squared loss · spatial (follow-up)",
  robustCell: "Robust · cell only (follow-up)",
  robustSpatial: "Robust · cell + neighbors (follow-up)",
};

export function markerMaps() {
  const values = new Float32Array(
    binary.buffer,
    binary.byteOffset,
    binary.byteLength / 4,
  );
  const el = (id) => document.getElementById(id);
  const canvases = [el("mObserved"), el("mInferred")];
  const positions = new Map();
  const colors = Array.from(
    { length: 256 },
    (_, i) => "rgb(" + palette(i / 255).join(",") + ")",
  );
  const count = study.corePerDonor;
  let fold, rows, selected, model;
  const col = Object.fromEntries(study.columns.map((name, i) => [name, i]));
  const get = (i, name) => rows[i * study.columns.length + col[name]];
  const format = (n) => n.toFixed(3);
  for (const donor of study.donors) el("mDonor").add(new Option(donor, donor));
  for (const [key, name] of Object.entries(models))
    el("mModel").add(new Option(name, key));
  el("mCell").textContent = format(study.macroMae.cell);
  el("mSpatial").textContent = format(study.macroMae.spatial);
  el("mConclusion").textContent =
    `Neighbors improved the primary model in ${study.donorsImproved} of ${study.donors.length} donors. The training median scored ${format(study.macroMae.median)}. In the follow-up, robust cell-only and spatial models both scored ${format(study.macroMae.robustSpatial)} to three decimals.`;

  function draw() {
    if (el("markers").hidden) return;
    const [lo, hi] = fold.displayLimits;
    for (const [j, canvas] of canvases.entries()) {
      const field = j ? model : "measured";
      const rect = canvas.getBoundingClientRect();
      const w = rect.width,
        h = rect.height;
      if (!w || !h) continue;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext("2d");
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      const xs = [],
        ys = [];
      for (let i = 0; i < count; i++) {
        xs.push(get(i, "x"));
        ys.push(get(i, "y"));
      }
      const left = Math.min(...xs),
        top = Math.min(...ys);
      const dx = Math.max(...xs) - left,
        dy = Math.max(...ys) - top;
      const scale = Math.min((w - 18) / dx, (h - 18) / dy);
      const points = xs.map((x, i) => [
        (w - dx * scale) / 2 + (x - left) * scale,
        (h - dy * scale) / 2 + (ys[i] - top) * scale,
      ]);
      positions.set(canvas, points);
      const radius = Math.max(1.0, Math.min(3.2, Math.min(w, h) / 130));
      for (const [i, [x, y]] of points.entries()) {
        const t = Math.max(0, Math.min(1, (get(i, field) - lo) / (hi - lo)));
        ctx.fillStyle = colors[Math.round(255 * t)];
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fill();
      }
      const [x, y] = points[selected];
      ctx.strokeStyle = "#fff8e4";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, radius + 4, 0, 2 * Math.PI);
      ctx.stroke();
    }
    el("mId").textContent =
      fold.donor + " / CELL " + get(selected, "source_id");
    el("mValue").textContent =
      `Measured ${format(get(selected, "measured"))} / Predicted ${format(get(selected, model))} z`;
  }

  function refresh() {
    const index = el("mDonor").selectedIndex;
    fold = study.folds[index];
    const stride = count * study.columns.length;
    rows = values.subarray(index * stride, (index + 1) * stride);
    model = el("mModel").value;
    selected ??= Math.floor(count / 2);
    const high = [],
      other = [];
    for (let i = 0; i < count; i++) {
      const truth = get(i, "measured");
      (truth >= fold.highThreshold ? high : other).push(
        Math.abs(truth - get(i, model)),
      );
    }
    const groupScore = (a) =>
      a.length ? format(a.reduce((s, v) => s + v, 0) / a.length) : "—";
    el("mMae").textContent = format(fold.mae[model]);
    el("mHigh").textContent = groupScore(high);
    el("mOther").textContent = groupScore(other);
    el("mThreshold").textContent =
      `${high.length.toLocaleString("en-US")} of ${count.toLocaleString("en-US")} cells meet the training donors’ 90th percentile (${format(fold.highThreshold)} z).`;
    el("mScale").textContent =
      `Shared MUC2 scale · ${fold.displayLimits.map((v) => v.toFixed(2)).join(" to ")} z`;
    draw();
  }
  for (const canvas of canvases) {
    canvas.addEventListener("pointerdown", (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left,
        y = e.clientY - rect.top;
      let best = Infinity;
      for (const [i, [px, py]] of positions.get(canvas).entries()) {
        const distance = (x - px) ** 2 + (y - py) ** 2;
        if (distance < best) {
          best = distance;
          selected = i;
        }
      }
      draw();
    });
    canvas.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      selected = (selected + (e.key === "ArrowRight" ? 1 : -1) + count) % count;
      draw();
    };
  }
  el("mDonor").onchange = () => {
    selected = null;
    refresh();
  };
  el("mModel").onchange = refresh;
  new ResizeObserver(draw).observe(el("mObserved"));
  refresh();
  return { draw };
}
