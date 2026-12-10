"use strict";
const $ = (id) => document.getElementById(id);
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const xy = new Uint16Array(bytes(raw.xy).buffer),
  intensity = bytes(raw.intensity),
  bits = bytes(raw.typeBits);
const enterocyte = (i) => (bits[i >> 3] >> (i % 8)) & 1;
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const bg = "#201f1b",
  copper = "#dc9263";
const percent = (n, d) => ((100 * n) / d).toFixed(1),
  whole = percent(raw.refCount, raw.total);
const side = 512,
  fieldIds = {},
  plans = {};
for (const [k, [x, y, n, e]] of Object.entries(raw.fields)) {
  const ids = [];
  for (let i = 0; i < raw.total; i++) {
    const dx = xy[2 * i] - x,
      dy = xy[2 * i + 1] - y;
    if (dx >= 0 && dx < side && dy >= 0 && dy < side) ids.push(i);
  }
  if (ids.length !== n || ids.filter(enterocyte).length !== e)
    throw new Error("Field counts disagree");
  fieldIds[k] = ids;
}
for (const f of ["A", "B"]) {
  const keys = ["1", "2", "3", f],
    data = keys.flatMap((k, q) => fieldIds[k].map((i) => ({ i, q, k })));
  data.sort((a, b) => enterocyte(b.i) - enterocyte(a.i) || a.i - b.i);
  plans[f] = {
    data,
    n: data.length,
    e: data.reduce((a, d) => a + enterocyte(d.i), 0),
  };
}
const stops = [
  [112, 117, 102],
  [164, 146, 111],
  [218, 143, 93],
  [251, 223, 174],
];
const palette = Array.from({ length: 256 }, (_, i) => {
  const a = (i / 255) * 3,
    j = Math.min(2, Math.floor(a)),
    t = a - j;
  return (
    "rgb(" +
    stops[j]
      .map((c, k) => Math.round(c + (stops[j + 1][k] - c) * t))
      .join(",") +
    ")"
  );
});
const atlas = document.createElement("canvas"),
  texScale = 1700 / raw.extent[0];
atlas.width = 1700;
atlas.height = Math.ceil(raw.extent[1] * texScale);
const ac = atlas.getContext("2d");
ac.fillStyle = bg;
ac.fillRect(0, 0, atlas.width, atlas.height);
for (let i = 0; i < raw.total; i++) {
  ac.fillStyle = palette[intensity[i]];
  ac.beginPath();
  ac.arc(xy[2 * i] * texScale, xy[2 * i + 1] * texScale, 1.53, 0, Math.PI * 2);
  ac.fill();
}
const clamp = (t) => Math.max(0, Math.min(1, t)),
  ease = (t) => {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  },
  mix = (a, b, t) => a + (b - a) * t;
const center = (k) => [raw.fields[k][0] + 256, raw.fields[k][1] + 256];
let active = "A",
  counted = false,
  seq = 0,
  lastFrame,
  hit = [];
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
function line(c, x, y, u, v, color, width = 1, dash = []) {
  c.beginPath();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.setLineDash(dash);
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
  c.setLineDash([]);
}
function outline(c, x, y, w, h, color, width = 1, dash = []) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.setLineDash(dash);
  c.strokeRect(x, y, w, h);
  c.setLineDash([]);
}
function dot(c, x, y, r, col) {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
function crop(c, x, y, size, cx, cy, span) {
  c.save();
  c.beginPath();
  c.rect(x, y, size, size);
  c.clip();
  c.fillStyle = bg;
  c.fillRect(x, y, size, size);
  const z = size / span,
    left = cx - span / 2,
    top = cy - span / 2;
  if (span > 1600) {
    c.drawImage(
      atlas,
      x - left * z,
      y - top * z,
      raw.extent[0] * z,
      (atlas.height / texScale) * z,
    );
  } else {
    for (let i = 0; i < raw.total; i++) {
      const u = xy[2 * i] - left,
        v = xy[2 * i + 1] - top;
      if (u >= -5 && u <= span + 5 && v >= -5 && v <= span + 5)
        dot(
          c,
          x + u * z,
          y + v * z,
          Math.max(0.7, 4.7 * z),
          palette[intensity[i]],
        );
    }
  }
  c.restore();
}
function inspection(c, w, h, frame) {
  const { f, from = f, travel = 1, progress = 0 } = frame;
  const portrait = h > w,
    margin = Math.min(42, w * 0.045);
  const lensR = Math.min(
    w * (portrait ? 0.34 : 0.18),
    h * (portrait ? 0.18 : 0.31),
  );
  const mapW = portrait ? w - 2 * margin : w * 0.66;
  const mapH = portrait ? h * 0.55 : h * 0.82;
  const scale = Math.min(mapW / raw.extent[0], mapH / raw.extent[1]);
  const ox = (portrait ? w * 0.5 : w * 0.38) - (raw.extent[0] * scale) / 2;
  const oy = (portrait ? h * 0.31 : h * 0.48) - (raw.extent[1] * scale) / 2;
  const lx = portrait ? w * 0.5 : w * 0.77,
    ly = portrait ? h * 0.665 : h * 0.5;
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  const tissueAlpha = 1 - ease(progress / 0.48);
  c.save();
  c.globalAlpha = tissueAlpha;
  c.drawImage(
    atlas,
    ox,
    oy,
    raw.extent[0] * scale,
    (atlas.height / texScale) * scale,
  );
  hit = [];
  for (const k of ["1", "2", "3", "A", "B"]) {
    const [u, v] = raw.fields[k];
    const x = ox + u * scale,
      y = oy + v * scale,
      size = side * scale;
    outline(
      c,
      x,
      y,
      size,
      size,
      k === f ? "#f8c298" : "#b3a995",
      k === f ? 1.8 : 0.9,
      k !== f && (k === "A" || k === "B") ? [2, 3] : [],
    );
    if (k === "A" || k === "B")
      hit.push({
        k,
        x: x + size / 2,
        y: y + size / 2,
        r: Math.max(size / 2 + 6, 15),
      });
  }
  const ca = center(f),
    cb = center(from),
    t = ease(travel);
  const cx = mix(cb[0], ca[0], t),
    cy = mix(cb[1], ca[1], t);
  const sx = ox + cx * scale,
    sy = oy + cy * scale;
  const angle = Math.atan2(ly - sy, lx - sx),
    sourceRadius = side * scale * 0.73;
  line(
    c,
    sx + Math.cos(angle) * sourceRadius,
    sy + Math.sin(angle) * sourceRadius,
    lx - Math.cos(angle) * lensR,
    ly - Math.sin(angle) * lensR,
    "#b2a18c",
    1,
  );
  c.beginPath();
  c.arc(sx, sy, sourceRadius, 0, Math.PI * 2);
  c.strokeStyle = "#f8c298";
  c.stroke();
  c.save();
  c.beginPath();
  c.arc(lx, ly, lensR, 0, Math.PI * 2);
  c.clip();
  const span = 840 + Math.sin(Math.PI * t) * 650;
  crop(c, lx - lensR, ly - lensR, lensR * 2, cx, cy, span);
  const selectedSize = (side * lensR * 2) / span;
  outline(
    c,
    lx - selectedSize / 2,
    ly - selectedSize / 2,
    selectedSize,
    selectedSize,
    "#d4ad8c",
    1,
  );
  c.restore();
  c.beginPath();
  c.arc(lx, ly, lensR, 0, Math.PI * 2);
  c.strokeStyle = "#b6a58e";
  c.lineWidth = 1;
  c.stroke();
  c.restore();

  if (progress === 0) return;
  hit = [];
  const plan = plans[f],
    rows = portrait ? 35 : 21,
    cols = Math.ceil(plan.n / rows);
  const pitch = Math.min(
    (w - 2 * margin) / (cols + 1),
    (h * 0.63) / (rows + 1),
    24,
  );
  const x0 = (w - (cols - 1) * pitch) / 2,
    y0 = h * 0.46 - ((rows - 1) * pitch) / 2;
  const move = ease(progress),
    fade = ease(progress / 0.26);
  c.save();
  c.globalAlpha = fade;
  plan.data.forEach(({ i }, n) => {
    const x = mix(
      ox + xy[i * 2] * scale,
      x0 + Math.floor(n / rows) * pitch,
      move,
    );
    const y = mix(oy + xy[i * 2 + 1] * scale, y0 + (n % rows) * pitch, move);
    dot(
      c,
      x,
      y,
      mix(1.7, pitch * 0.3, move),
      enterocyte(i) ? copper : "#898e80",
    );
  });
  if (progress > 0.75) {
    c.globalAlpha = ease((progress - 0.75) / 0.25);
    const x =
      x0 - pitch / 2 + (raw.refCount / raw.total) * (plan.n / rows) * pitch;
    line(c, x, y0 - pitch, x, y0 + rows * pitch, "#f1e7d2", 1.3, [4, 4]);
  }
  c.restore();
}

function paint(frame) {
  lastFrame = frame;
  const { width: w, height: h } = canvas.getBoundingClientRect(),
    d = Math.min(devicePixelRatio || 1, 2);
  if (
    canvas.width !== Math.round(w * d) ||
    canvas.height !== Math.round(h * d)
  ) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  inspection(ctx, w, h, frame);
}
function labels() {
  const p = plans[active],
    share = percent(p.e, p.n);
  $("a").setAttribute("aria-pressed", active === "A");
  $("b").setAttribute("aria-pressed", active === "B");
  $("toggle").setAttribute("aria-pressed", counted);
  const action = counted ? "Back to tissue" : "Count the cells";
  $("toggle").setAttribute("aria-label", action);
  $("toggle").title = action;
  document.querySelector(".meta").classList.toggle("show", counted);
  $("heading").textContent = counted
    ? "All four fields · one dot per cell"
    : "Fourth field · 512 × 512 pixels";
  $("headline").textContent = counted
    ? share + "% enterocytes in the four fields"
    : "Field " + active + " · " + raw.fields[active][2] + " cells";
  $("reading").textContent = counted
    ? p.e +
      " of " +
      p.n +
      " selected cells. The whole section contains " +
      whole +
      "% enterocytes."
    : "The other three fields stay fixed. Together the four contain " +
      p.n +
      " cells.";
  $("legend").innerHTML = counted
    ? '<span class="key"></span>Enterocyte &nbsp; · &nbsp; Gray = other cell types<br><span class="bench"></span> Whole-section share'
    : 'Cytokeratin intensity<br>−1 <span class="scale"></span> +3 z';
  $("canvasDesc").textContent = counted
    ? "The overview locates three fixed fields and field " +
      active +
      ". Each selected cell moves into a tally. " +
      $("reading").textContent
    : "A measured section of 56,310 cells beside a magnified view of field " +
      active +
      ". The shared color scale shows cytokeratin intensity.";
  $("status").textContent =
    $("headline").textContent + ". " + $("reading").textContent;
}
function animate(create, duration) {
  const id = ++seq,
    t0 = performance.now();
  function next(now) {
    if (id !== seq) return;
    const t = reduce.matches ? 1 : clamp((now - t0) / duration);
    paint(create(t));
    if (t < 1) requestAnimationFrame(next);
  }
  next(t0);
}
function select(f) {
  if (f === active) return;
  const from = active;
  active = f;
  labels();
  if (counted) animate((t) => ({ f, progress: 0.38 + 0.62 * t }), 850);
  else animate((t) => ({ f, from, travel: t }), 1000);
}
$("a").onclick = () => select("A");
$("b").onclick = () => select("B");
$("toggle").onclick = () => {
  const start = lastFrame?.progress || 0;
  counted = !counted;
  labels();
  animate(
    (t) => ({ f: active, progress: mix(start, counted ? 1 : 0, t) }),
    1400,
  );
};
canvas.addEventListener("pointerup", (e) => {
  const box = canvas.getBoundingClientRect();
  const x = e.clientX - box.left,
    y = e.clientY - box.top;
  const target = hit.find((t) => Math.hypot(x - t.x, y - t.y) < t.r);
  if (target) select(target.k);
});
$("info").onclick = () => $("method").showModal();
$("close").onclick = () => $("method").close();
const full = $("full");
full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    full.hidden = true;
  }
};
document.addEventListener("fullscreenchange", () => {
  full.title = document.fullscreenElement
    ? "Exit fullscreen"
    : "Enter fullscreen";
  full.setAttribute("aria-label", full.title);
});
new ResizeObserver(() => paint(lastFrame || { f: active })).observe(canvas);
labels();
paint({ f: active });
