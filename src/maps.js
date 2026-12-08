import { palette, sid, fmt } from "./geometry.js";
const $ = (id) => document.getElementById(id);

export function linkedMaps(data) {
  const { study, counts, predictions, mask } = data,
    size = study.grid ** 2;
  const supported = [];
  for (let i = 0; i < mask.length; i++) if (mask[i]) supported.push(i);
  const xVals = supported.map((i) => i % study.grid),
    yVals = supported.map((i) => Math.floor(i / study.grid));
  const xmin = Math.min(...xVals) - 2,
    ymin = Math.min(...yVals) - 2;
  const cols = Math.max(...xVals) - xmin + 3,
    rows = Math.max(...yVals) - ymin + 3;
  let section = 13,
    selected = supported[Math.floor(supported.length * 0.55)],
    field = "model";
  const panes = [$("truthMap"), $("fitMap")],
    layout = [];
  $("baseScore").textContent = study.baseline.toFixed(2);
  $("modelScore").textContent = study.model.toFixed(2);
  $("testSection").innerHTML = study.scores
    .map(
      (s) =>
        `<option value="${s.section}">${sid(s.section)} · ${(s.section - 1) * study.spacingUm} µm</option>`,
    )
    .join("");
  const worst = study.scores.reduce((a, b) => (a.model > b.model ? a : b));
  $("failure").textContent =
    `${sid(worst.section)} has the largest model error, ${worst.model.toFixed(2)} profiles per bin. It is the farthest section from S12.`;
  const max = Math.max(...study.scores.flatMap((s) => [s.model, s.baseline]));
  $("bars").innerHTML = study.scores
    .map(
      (s) =>
        `<button class="barrow" data-section="${s.section}" aria-label="${sid(s.section)} mean absolute errors, baseline ${s.baseline.toFixed(2)}, model ${s.model.toFixed(2)}"><span>${sid(s.section)}</span><span class="bars"><i style="width:${(100 * s.baseline) / max}%"></i><i style="width:${(100 * s.model) / max}%"></i></span><span>${s.model.toFixed(2)}</span></button>`,
    )
    .join("");
  const truth = (i) => counts[(section - 1) * size + i];
  const model = (i) => predictions[(section - 13) * size + i];
  const repeat = (i) => counts[(study.trainEnd - 1) * size + i];
  function right(i) {
    if (field === "error") return Math.abs(model(i) - truth(i));
    return field === "model" ? model(i) : repeat(i);
  }
  function draw() {
    const cap = study.scaleMax;
    $("commonScale").textContent =
      `Shared scale · 0–${cap}+ profiles / ${study.bin} px bin`;
    const name =
      field === "error"
        ? "Absolute error"
        : field === "model"
          ? "Predicted"
          : "Repeat S12";
    $("rightMapTitle").textContent = name;
    $("fitMap").setAttribute(
      "aria-label",
      name +
        " count field. Select a linked bin with the arrow keys or pointer.",
    );
    for (let k = 0; k < 2; k++) {
      const c = panes[k],
        rect = c.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const dpr = Math.min(devicePixelRatio || 1, 2),
        w = rect.width,
        h = rect.height;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const ctx = c.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const scale = Math.min((w - 10) / cols, (h - 12) / rows);
      const x0 = (w - cols * scale) / 2,
        y0 = (h - rows * scale) / 2;
      layout[k] = { scale, x0, y0 };
      const rgb = Array.from(
        { length: 256 },
        (_, j) => "rgb(" + palette(j / 255).join(",") + ")",
      );
      for (const i of supported) {
        const value = k === 0 ? truth(i) : right(i);
        ctx.fillStyle = rgb[Math.min(255, Math.round((255 * value) / cap))];
        ctx.fillRect(
          x0 + ((i % study.grid) - xmin) * scale,
          y0 + (Math.floor(i / study.grid) - ymin) * scale,
          scale + 0.35,
          scale + 0.35,
        );
      }
      const x = x0 + ((selected % study.grid) - xmin + 0.5) * scale,
        y = y0 + (Math.floor(selected / study.grid) - ymin + 0.5) * scale;
      ctx.strokeStyle = "#10110e";
      ctx.lineWidth = 3.5;
      ctx.strokeRect(x - 5, y - 5, 10, 10);
      ctx.strokeStyle = "#fff4d8";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - 5, y - 5, 10, 10);
    }
    $("binCoord").textContent =
      `${sid(section)} · BIN (${selected % study.grid}, ${Math.floor(selected / study.grid)})`;
    $("binValues").textContent =
      `Measured ${truth(selected)}  /  ${name} ${right(selected).toFixed(field === "baseline" ? 0 : 2)}`;
    document
      .querySelectorAll(".barrow")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(Number(b.dataset.section) === section),
        ),
      );
  }
  function setSection(s) {
    section = s;
    $("testSection").value = String(section);
    draw();
  }
  $("testSection").onchange = (e) => setSection(Number(e.target.value));
  $("mapField").onchange = (e) => {
    field = e.target.value;
    draw();
  };
  $("bars").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) setSection(Number(b.dataset.section));
  };
  panes.forEach((c, k) => {
    function choose(e) {
      if (!layout[k]) return;
      const r = c.getBoundingClientRect(),
        { scale, x0, y0 } = layout[k];
      const x = Math.floor((e.clientX - r.left - x0) / scale) + xmin,
        y = Math.floor((e.clientY - r.top - y0) / scale) + ymin;
      const i = y * study.grid + x;
      if (x >= 0 && x < study.grid && mask[i] && selected !== i) {
        selected = i;
        draw();
      }
    }
    c.addEventListener("pointerdown", choose);
    c.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") choose(e);
    });
    c.addEventListener("keydown", (e) => {
      const offsets = {
        ArrowDown: study.grid,
        ArrowUp: -study.grid,
        ArrowLeft: -1,
        ArrowRight: 1,
      };
      const step = offsets[e.key];
      if (!step) return;
      e.preventDefault();
      for (let j = selected + step; j >= 0 && j < size; j += step) {
        if (
          Math.abs(step) === 1 &&
          Math.floor(j / study.grid) !== Math.floor(selected / study.grid)
        )
          break;
        if (mask[j]) {
          selected = j;
          draw();
          break;
        }
      }
    });
    new ResizeObserver(draw).observe(c);
  });
  return {
    draw,
    footer: () =>
      `${fmt(study.testBins)} held-out bin observations · 4 sections · 1 donor`,
  };
}
