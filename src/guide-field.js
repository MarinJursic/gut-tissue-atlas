import { fieldData } from "./field-lens/data.js";
const clay = "#a34d2d",
  stone = "#8b887b";
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (t) => Math.max(0, Math.min(1, t));
export function guideField(canvas, raw, onCell, openField, changeField) {
  const c = canvas.getContext("2d");
  const { xy, enterocyte, fieldIds, plans, side } = fieldData(raw);
  const map = document.createElement("canvas");
  const ms = 1600 / raw.extent[0];
  map.width = 1600;
  map.height = Math.ceil(raw.extent[1] * ms);
  const painter = map.getContext("2d");
  const center = (key) => raw.fields[key].slice(0, 2).map((v) => v + side / 2);
  function dot(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < raw.total; i++)
    dot(
      painter,
      xy[2 * i] * ms,
      xy[2 * i + 1] * ms,
      1.56,
      enterocyte(i) ? clay : stone,
    );
  const distance = (i, x, y) => (xy[2 * i] - x) ** 2 + (xy[2 * i + 1] - y) ** 2;
  const initial = center("A");
  let cell = fieldIds.A.filter(enterocyte).reduce((a, b) =>
    distance(a, ...initial) <= distance(b, ...initial) ? a : b,
  );
  const anchor = [xy[2 * cell], xy[2 * cell + 1]];
  let nearest = [],
    last,
    projection;
  function select(index) {
    cell = index;
    // Search the entire section, including cells just outside the visible field.
    nearest = Array.from({ length: raw.total }, (_, i) => i)
      .filter((i) => i !== cell)
      .sort(
        (a, b) =>
          distance(a, xy[2 * cell], xy[2 * cell + 1]) -
            distance(b, xy[2 * cell], xy[2 * cell + 1]) || a - b,
      )
      .slice(0, 8);
    canvas.dataset.cell = cell;
    canvas.dataset.neighbors = nearest.join(",");
    onCell(nearest.reduce((sum, id) => sum + enterocyte(id), 0));
    if (last) paint(...last);
  }
  select(cell);
  function paint(progress, swap) {
    last = [progress, swap];
    if (progress < 0.01) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const d = Math.min(devicePixelRatio || 1, 2);
    if (
      canvas.width !== Math.round(w * d) ||
      canvas.height !== Math.round(h * d)
    ) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    const into = ease(clamp(progress - 1)),
      out = ease(clamp(progress - 2)),
      close = into * (1 - out);
    const fullScale = Math.min(
      (w * 0.9) / raw.extent[0],
      (h * 0.88) / raw.extent[1],
    );
    const cellScale = (Math.min(w, h) * 0.82) / 300;
    const scale = Math.exp(
      mix(Math.log(fullScale), Math.log(cellScale), close),
    );
    const a = center("A"),
      b = center("B"),
      focusX = mix(a[0], b[0], swap * out),
      focusY = mix(a[1], b[1], swap * out);
    const cx = mix(raw.extent[0] / 2, anchor[0], close),
      cy = mix(raw.extent[1] / 2, anchor[1], close);
    // Plane turns face-on as the viewer descends to the selected cell field.
    const tilt = (1 - close) * 0.16,
      roll = -(1 - close) * 0.045,
      cs = Math.cos(roll),
      sn = Math.sin(roll),
      ct = Math.cos(tilt);
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(roll);
    c.scale(scale, scale * ct);
    c.translate(-cx, -cy);
    const fullOpacity = 1 - ease(clamp((close - 0.35) / 0.42));
    if (fullOpacity > 0) {
      c.globalAlpha = fullOpacity;
      c.drawImage(map, 0, 0, map.width / ms, map.height / ms);
    }
    if (fullOpacity < 1) {
      c.globalAlpha =
        (1 - fullOpacity) * (1 - 0.53 * ease(clamp((close - 0.8) / 0.2)));
      const half = Math.hypot(w, h) / (2 * scale * ct) + 12;
      for (let i = 0; i < raw.total; i++) {
        const x = xy[2 * i],
          y = xy[2 * i + 1];
        if (Math.abs(x - cx) < half && Math.abs(y - cy) < half)
          dot(c, x, y, 4.7, enterocyte(i) ? clay : stone);
      }
    }
    c.globalAlpha = 1;
    const outline = (x, y, color, lw) => {
      c.strokeStyle = color;
      c.lineWidth = lw / scale;
      c.strokeRect(x - side / 2, y - side / 2, side, side);
    };
    c.globalAlpha = 1 - ease(clamp((close - 0.32) / 0.46));
    for (const k of ["1", "2", "3"]) outline(...center(k), "#777569", 1);
    c.fillStyle = "rgba(104,67,38,.10)";
    c.fillRect(focusX - side / 2, focusY - side / 2, side, side);
    if (progress > 2.65) {
      c.save();
      c.setLineDash([3 / scale, 3 / scale]);
      outline(...center(swap < 0.5 ? "B" : "A"), "#695d4e", 1.25);
      c.restore();
    }
    outline(focusX, focusY, "#5a3323", 2);
    function marker(x, y, letter, selected) {
      c.save();
      c.translate(x, y - side / 2);
      c.rotate(-roll);
      c.scale(1 / scale, 1 / scale);
      dot(c, 0, -14, 9, selected ? "#553e2d" : "#f8f6ee");
      c.strokeStyle = "#553e2d";
      c.lineWidth = 0.8;
      c.stroke();
      c.fillStyle = selected ? "#fffaf0" : "#553e2d";
      if (letter) {
        c.font = "600 11px system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(letter, 0, -13.6);
      } else {
        c.fillRect(-4, -14.6, 8, 1.2);
        c.fillRect(-0.6, -18, 1.2, 8);
      }
      c.restore();
    }
    if (progress < 1.65 && close < 0.55) marker(...a, "", true);
    if (out > 0.86) {
      marker(...a, "A", swap < 0.5);
      marker(...b, "B", swap >= 0.5);
    }
    if (close > 0.83) {
      c.globalAlpha = ease(clamp((close - 0.83) / 0.17));
      c.lineWidth = 1.25 / scale;
      c.strokeStyle = "#4a493d";
      c.beginPath();
      for (const id of nearest) {
        c.moveTo(xy[2 * cell], xy[2 * cell + 1]);
        c.lineTo(xy[2 * id], xy[2 * id + 1]);
      }
      c.stroke();
      for (const id of [cell, ...nearest]) {
        dot(c, xy[2 * id], xy[2 * id + 1], 4.7, enterocyte(id) ? clay : stone);
        c.beginPath();
        c.arc(
          xy[2 * id],
          xy[2 * id + 1],
          id === cell ? 7.3 : 5.7,
          0,
          2 * Math.PI,
        );
        c.stroke();
      }
    }
    c.restore();
    projection = { w, h, scale, cx, cy, cs, sn, ct };
  }
  function pointer(e) {
    if (!projection || ![1, 2, 3].includes(last?.[0])) return;
    const r = canvas.getBoundingClientRect(),
      { w, h, scale, cx, cy, cs, sn, ct } = projection;
    const dx = e.clientX - r.left - w / 2,
      dy = e.clientY - r.top - h / 2;
    const x = cx + (dx * cs + dy * sn) / scale,
      y = cy + (-dx * sn + dy * cs) / (scale * ct);
    if (last[0] !== 2) {
      const f =
        last[0] === 1 ? "A" : distanceTo("A") < distanceTo("B") ? "A" : "B";
      function distanceTo(id) {
        const [u, v] = center(id);
        return Math.max(Math.abs(x - u), Math.abs(y - v));
      }
      if (distanceTo(f) <= side / 2 + 24 / scale) {
        if (last[0] === 1) openField();
        else changeField(f);
      }
      return;
    }
    let pick = -1,
      best = Math.max(16 / scale, 7) ** 2;
    for (let i = 0; i < raw.total; i++) {
      const d = distance(i, x, y);
      if (d < best) {
        best = d;
        pick = i;
      }
    }
    if (pick >= 0) select(pick);
  }
  canvas.addEventListener("pointerup", pointer);
  canvas.addEventListener("keydown", (e) => {
    if (last?.[0] === 1 && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openField();
      return;
    }
    if (
      last?.[0] !== 2 ||
      !["ArrowLeft", "ArrowRight", "Enter"].includes(e.key)
    )
      return;
    e.preventDefault();
    // Move to a visible measured neighbor so a keyboard user can follow the same local cluster.
    const left = e.key === "ArrowLeft",
      { w, h, scale, cx, cy } = projection;
    const candidates = nearest.filter(
      (i) =>
        Math.abs(xy[2 * i] - cx) * scale < w * 0.46 &&
        Math.abs(xy[2 * i + 1] - cy) * scale < h * 0.46,
    );
    if (candidates.length)
      select(
        candidates.sort((a, b) => xy[2 * a] - xy[2 * b])[
          left ? 0 : candidates.length - 1
        ],
      );
  });
  return { paint, plans };
}
