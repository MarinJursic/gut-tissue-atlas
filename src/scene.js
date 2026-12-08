import { palette, binOf } from "./geometry.js";

export function pointScene(canvas, overlay, data, state, select) {
  const ctx = canvas.getContext("2d"),
    pen = overlay.getContext("2d");
  const { study, profiles, counts } = data,
    n = profiles.length / 3,
    per = study.displayPerSection;
  const screenX = new Float32Array(n),
    screenY = new Float32Array(n),
    depths = new Float32Array(n);
  const fields = new Float32Array(n),
    colors = Array.from({ length: 256 }, (_, i) => palette(i / 255));
  const grid = study.grid ** 2;
  for (let i = 0; i < n; i++) {
    const x = profiles[i * 3] / 16,
      y = profiles[i * 3 + 1] / 16;
    fields[i] = Math.min(
      1,
      counts[Math.floor(i / per) * grid + binOf(x, y, study)] / study.scaleMax,
    );
  }
  let frame = 0,
    start = 0,
    end = n,
    projector,
    width = 0,
    height = 0,
    dpr = 1;
  let image, zBuffer;
  function reset() {
    state.yaw = -0.91;
    state.tilt = 1.36;
    state.zoom = 1;
    draw();
  }
  function draw() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function render() {
    frame = 0;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 1.8);
    const w = Math.round(width * dpr),
      h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h || !image) {
      canvas.width = overlay.width = w;
      canvas.height = overlay.height = h;
      image = ctx.createImageData(w, h);
      zBuffer = new Float32Array(w * h);
    }
    const pixels = image.data;
    pixels.fill(0);
    zBuffer.fill(-Infinity);
    const flat = state.mode === "slice";
    const yaw = flat ? 0 : state.yaw,
      tilt = flat ? 0 : state.tilt;
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      ct = Math.cos(tilt),
      st = Math.sin(tilt);
    const gap = state.spacing === "spread" ? 385 : 62;
    const scale =
      (flat
        ? Math.min(width / 15800, height / 18100)
        : Math.min(width / 17100, height / 11600)) * state.zoom;
    const centerX = 10900,
      centerY = 11400;
    const roll = flat ? 0 : -0.26,
      cr = Math.cos(roll),
      sr = Math.sin(roll);
    function project(x, y, section) {
      const vx = x - centerX,
        vy = y - centerY,
        vz = flat ? 0 : (section - (state.layer + 1) / 2) * gap;
      const rx = vx * cy - vy * sy,
        ry = vx * sy + vy * cy;
      const dy = ry * ct - vz * st;
      return [
        width * 0.5 + (rx * cr - dy * sr) * scale,
        height * 0.5 + (rx * sr + dy * cr) * scale,
        ry * st + vz * ct,
      ];
    }
    projector = project;
    start = flat ? (state.layer - 1) * per : 0;
    end = state.layer * per;
    const radius = Math.max(
      1.0,
      Math.min(
        3.55,
        (flat ? 1.12 : 1.04) *
          Math.pow(state.zoom, 0.6) *
          dpr *
          Math.min(1.3, Math.max(0.83, width / 850)),
      ),
    );
    for (let i = start; i < end; i++) {
      const section = Math.floor(i / per) + 1,
        x = profiles[i * 3] / 16 - centerX,
        y = profiles[i * 3 + 1] / 16 - centerY;
      const rz = flat ? 0 : (section - (state.layer + 1) / 2) * gap,
        ry = x * sy + y * cy;
      const rx = x * cy - y * sy,
        dyScreen = ry * ct - rz * st;
      const sx = width * 0.5 + (rx * cr - dyScreen * sr) * scale,
        py = height * 0.5 + (rx * sr + dyScreen * cr) * scale;
      const depth = ry * st + rz * ct;
      screenX[i] = sx;
      screenY[i] = py;
      depths[i] = depth;
      const px = sx * dpr,
        pyD = py * dpr;
      if (px < 0 || px >= w || pyD < 0 || pyD >= h) continue;
      const t = state.encoding === "depth" ? (section - 1) / 15 : fields[i];
      const color = colors[Math.round(t * 255)];
      const light = flat
        ? 1
        : Math.min(
            1.18,
            Math.max(0.54, 0.91 + depth / 30000 + (section - 1) * 0.009),
          );
      const rr = Math.min(255, color[0] * light),
        gg = Math.min(255, color[1] * light),
        bb = Math.min(255, color[2] * light);
      for (
        let iy = Math.max(0, Math.floor(pyD - radius));
        iy <= Math.min(h - 1, Math.floor(pyD + radius));
        iy++
      ) {
        for (
          let ix = Math.max(0, Math.floor(px - radius));
          ix <= Math.min(w - 1, Math.floor(px + radius));
          ix++
        ) {
          const dx = ix + 0.5 - px,
            dy = iy + 0.5 - pyD,
            dist = dx * dx + dy * dy;
          if (dist >= radius * radius) continue;
          const j = iy * w + ix;
          if (depth < zBuffer[j]) continue;
          zBuffer[j] = depth;
          const alpha = Math.min(1, (radius - Math.sqrt(dist)) * 1.6);
          pixels[j * 4] = rr;
          pixels[j * 4 + 1] = gg;
          pixels[j * 4 + 2] = bb;
          pixels[j * 4 + 3] = Math.round(115 + 140 * alpha);
        }
      }
    }
    // Screen-space depth differences shade overlapping surfaces of the point cloud.
    if (!flat) {
      const offset = Math.max(2, Math.round(3 * dpr));
      for (let y = offset; y < h - offset; y++) {
        for (let x = offset; x < w - offset; x++) {
          const j = y * w + x,
            depth = zBuffer[j];
          if (depth === -Infinity) continue;
          const closer = Math.max(
            0,
            zBuffer[j - offset] - depth,
            zBuffer[j - offset * w] - depth,
          );
          const shade = 1 - Math.min(0.48, closer / 5800);
          pixels[j * 4] *= shade;
          pixels[j * 4 + 1] *= shade;
          pixels[j * 4 + 2] *= shade;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.font = "10px ui-monospace, monospace";
    pen.lineWidth = 1;
    if (!flat) {
      // Label observed endpoints at the right silhouette of their respective slices.
      if (width > 550 && state.layer > 1) {
        for (const sec of [1, state.layer]) {
          const first = (sec - 1) * per;
          let edge = first;
          for (let j = first + 1; j < first + per; j++)
            if (screenX[j] > screenX[edge]) edge = j;
          const x = screenX[edge],
            y = screenY[edge],
            tx = Math.min(width - 34, x + 35);
          if (x < width - 48 && y > 15 && y < height - 15) {
            pen.strokeStyle = "#898977";
            pen.beginPath();
            pen.moveTo(x + 3, y);
            pen.lineTo(tx - 3, y);
            pen.stroke();
            pen.fillStyle = "#5a5e54";
            pen.fillText("S" + String(sec).padStart(2, "0"), tx, y + 3);
          }
        }
      }
      const base = project(centerX, centerY, 1);
      const axes = [
        [1800, 0, 0, "X"],
        [0, 1800, 0, "Y"],
        [0, 0, 1800 / gap, "Z"],
      ];
      const factor = 20 / (1800 * scale);
      for (const [x, y, z, letter] of axes) {
        const p = project(centerX + x, centerY + y, 1 + z);
        const dx = (p[0] - base[0]) * factor,
          dy = (p[1] - base[1]) * factor;
        const ax = 34,
          ay = height - 30;
        pen.beginPath();
        pen.moveTo(ax, ay);
        pen.lineTo(ax + dx, ay + dy);
        pen.strokeStyle = "#909383";
        pen.stroke();
        pen.fillStyle = "#60665c";
        pen.fillText(letter, ax + dx * 1.35 - 3, ay + dy * 1.35 + 3);
      }
    } else {
      const px = 1000 * scale;
      pen.strokeStyle = "#939787";
      pen.beginPath();
      pen.moveTo(15, height - 14);
      pen.lineTo(15 + px, height - 14);
      pen.stroke();
      pen.fillStyle = "#60665c";
      pen.fillText("1,000 reg. px", 15, height - 20);
    }
    const p = state.selected;
    if (p !== null && p >= start && p < end) {
      const x = screenX[p],
        y = screenY[p];
      pen.beginPath();
      pen.arc(x, y, 8, 0, Math.PI * 2);
      pen.strokeStyle = "#54261d";
      pen.lineWidth = 1.5;
      pen.stroke();
      pen.beginPath();
      pen.moveTo(x + 7, y - 5);
      pen.lineTo(x + 17, y - 15);
      pen.lineTo(x + 30, y - 15);
      pen.stroke();
    }
    canvas.dataset.rendered = String(
      (Number(canvas.dataset.rendered) || 0) + 1,
    );
  }
  function syncProjection() {
    if (frame) {
      cancelAnimationFrame(frame);
      render();
    }
  }
  function pickAt(x, y, maxDistance = 18) {
    syncProjection();
    let best = null,
      nearest = maxDistance ** 2,
      front = -Infinity;
    for (let i = start; i < end; i++) {
      const dist = (x - screenX[i]) ** 2 + (y - screenY[i]) ** 2;
      if (
        dist < nearest - 0.3 ||
        (Math.abs(dist - nearest) <= 0.3 && depths[i] > front)
      ) {
        nearest = dist;
        front = depths[i];
        best = i;
      }
    }
    if (best !== null) select(best);
  }
  let pointer = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pointer = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      drag: false,
    };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 4)
      pointer.drag = true;
    if (pointer.drag && state.mode === "volume") {
      state.yaw += (e.clientX - pointer.lastX) * 0.009;
      state.tilt += (e.clientY - pointer.lastY) * 0.008;
      draw();
    }
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!pointer || pointer.id !== e.pointerId) return;
    if (!pointer.drag) {
      const r = canvas.getBoundingClientRect();
      pickAt(e.clientX - r.left, e.clientY - r.top);
    }
    pointer = null;
  });
  canvas.addEventListener("pointercancel", () => (pointer = null));
  function zoom(factor) {
    state.zoom = Math.max(0.65, Math.min(3, state.zoom * factor));
    draw();
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
      }
    },
    { passive: false },
  );
  function pickCenter() {
    syncProjection();
    if (!projector) return;
    if (
      state.selected !== null &&
      state.selected >= start &&
      state.selected < end
    ) {
      select(start + ((state.selected - start + 1) % (end - start)));
    } else pickAt(width * 0.5, height * 0.5, Math.max(width, height));
  }
  canvas.addEventListener("keydown", (e) => {
    const deltas = {
      ArrowLeft: [-0.12, 0],
      ArrowRight: [0.12, 0],
      ArrowUp: [0, -0.12],
      ArrowDown: [0, 0.12],
    };
    if (deltas[e.key]) {
      e.preventDefault();
      syncProjection();
      if (state.mode === "volume") {
        state.yaw += deltas[e.key][0];
        state.tilt += deltas[e.key][1];
        draw();
      } else {
        const step = ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1;
        select(
          start + (((state.selected ?? start) - start + step + per) % per),
        );
      }
    }
    if (e.key === "Enter") {
      e.preventDefault();
      pickCenter();
    }
    if (e.key === "+" || e.key === "=") zoom(1.2);
    if (e.key === "-") zoom(1 / 1.2);
  });
  new ResizeObserver(draw).observe(canvas);
  return { draw, reset, zoom, pickCenter };
}
