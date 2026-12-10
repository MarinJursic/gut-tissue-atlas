import { palette, binOf } from "./geometry.js";

import { sectionRelief } from "./relief.js";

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
  let opening = null;
  let opened = false;
  let sliceBlend = 0,
    modeChange = null;
  function setMode(mode) {
    settle();
    const target = mode === "slice" ? 1 : 0;
    state.mode = mode;
    if (reduce.matches || state.encoding !== "relief") {
      sliceBlend = target;
      modeChange = null;
    } else {
      modeChange = { from: sliceBlend, target, time: performance.now() };
    }
    draw();
  }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function settle() {
    opened = true;
    opening = null;
  }
  const relief = sectionRelief(draw, () => {
    document.getElementById("loadError").hidden = false;
    document.getElementById("loadError").textContent =
      "Section texture unavailable. Showing measured profiles.";
  });
  function reset() {
    state.yaw = 1.38;
    state.tilt = 1.39;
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
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = overlay.width = w;
      canvas.height = overlay.height = h;
      image = undefined;
      zBuffer = undefined;
    }
    if (modeChange) {
      const t = reduce.matches
        ? 1
        : Math.min(1, (performance.now() - modeChange.time) / 860);
      sliceBlend =
        modeChange.from +
        (modeChange.target - modeChange.from) * t * t * (3 - 2 * t);
      if (t === 1) {
        sliceBlend = modeChange.target;
        modeChange = null;
      }
    }
    const flat = sliceBlend === 1;
    const orbitWeight = 1 - sliceBlend;
    if (
      !opened &&
      !flat &&
      state.encoding === "relief" &&
      canvas.dataset.surface === "relief"
    ) {
      if (reduce.matches) settle();
      else opening ??= performance.now();
    }
    const progress =
      opening === null ? 1 : Math.min(1, (performance.now() - opening) / 1400);
    const unfolded =
      opening === null && !opened && !reduce.matches
        ? 0
        : 1 - (1 - progress) ** 3;
    if (opening !== null && (progress >= 1 || reduce.matches)) settle();
    const yaw = orbitWeight * (state.yaw - 0.14 * (1 - unfolded)),
      tilt = orbitWeight * state.tilt;
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      ct = Math.cos(tilt),
      st = Math.sin(tilt);
    const plated = state.encoding === "relief";
    const gap = state.spacing === "spread" ? (plated ? 142 : 385) : 62;
    // Separate the upper three sheets progressively for inspection.
    const spacing = (section) => {
      const lifted = Math.max(0, section - Math.max(1, state.layer - 3));
      const extra =
        plated && state.spacing === "spread"
          ? (660 * unfolded * lifted * (lifted + 1)) / 2
          : 0;
      return (section - 1) * gap + extra;
    };
    const middle = spacing(state.layer) / 2;
    const zAt = (section) => orbitWeight * (spacing(section) - middle);
    let scale = 1;
    const centerX = 10900,
      centerY = 11400;
    const roll = orbitWeight * (width < height ? -1.14 : -0.4),
      cr = Math.cos(roll),
      sr = Math.sin(roll);
    let cx = width * 0.5,
      pyCenter = height * 0.485;
    function project(x, y, section) {
      const vx = x - centerX,
        vy = y - centerY,
        vz = zAt(section);
      const rx = vx * cy - vy * sy,
        ry = vx * sy + vy * cy;
      const dy = ry * ct - vz * st;
      return [
        cx + (rx * cr - dy * sr) * scale,
        pyCenter + (rx * sr + dy * cr) * scale,
        ry * st + vz * ct,
      ];
    }
    projector = project;
    start = flat ? (state.layer - 1) * per : 0;
    end = state.layer * per;
    // Fit the field in its current orientation before applying the user's zoom.
    // The sample spans every displayed plane, including each end of the stack.
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (let i = start; i < end; i += 13) {
      const [x, y] = project(
        profiles[3 * i] / 16,
        profiles[3 * i + 1] / 16,
        1 + Math.floor(i / per),
      );
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    if (sliceBlend > 0 && !flat) {
      // As lower planes disappear, frame the same exposed sheet continuously.
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity;
      for (let i = end - per; i < end; i += 13) {
        const [x, y] = project(
          profiles[3 * i] / 16,
          profiles[3 * i + 1] / 16,
          state.layer,
        );
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
      minX += (left - minX) * sliceBlend;
      minY += (top - minY) * sliceBlend;
      maxX += (right - maxX) * sliceBlend;
      maxY += (bottom - maxY) * sliceBlend;
    }
    const fit =
      Math.min(
        (width * (width < height ? 0.92 : 0.82)) / Math.max(1, maxX - minX),
        ((height - 110) * 0.88) / Math.max(1, maxY - minY),
      ) * state.zoom;
    cx += (cx - (minX + maxX) / 2) * fit;
    pyCenter += (pyCenter - (minY + maxY) / 2) * fit;
    scale *= fit;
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
    ctx.clearRect(0, 0, w, h);
    const textured =
      plated && relief(ctx, project, state.layer, tilt, dpr, flat, orbitWeight);
    let pixels;
    if (!textured) {
      image ??= ctx.createImageData(w, h);
      zBuffer ??= new Float32Array(w * h);
      pixels = image.data;
      pixels.fill(0);
      zBuffer.fill(-Infinity);
    }
    canvas.dataset.surface = textured ? "relief" : "points";
    for (let i = start; i < end; i++) {
      const section = Math.floor(i / per) + 1,
        x = profiles[i * 3] / 16 - centerX,
        y = profiles[i * 3 + 1] / 16 - centerY;
      const rz = zAt(section),
        ry = x * sy + y * cy;
      const rx = x * cy - y * sy,
        dyScreen = ry * ct - rz * st;
      const sx = cx + (rx * cr - dyScreen * sr) * scale,
        py = pyCenter + (rx * sr + dyScreen * cr) * scale;
      const depth = ry * st + rz * ct;
      screenX[i] = sx;
      screenY[i] = py;
      depths[i] = depth;
      if (textured) continue;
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
    if (!flat && !textured) {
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
    if (!textured) ctx.putImageData(image, 0, 0);
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.font = "10px ui-monospace, monospace";
    pen.lineWidth = 1;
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
    if (modeChange || opening !== null || (!opened && textured && !flat))
      draw();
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
    // Inspect the highlighted section in relief mode. Point mode exposes the entire cloud.
    const first = state.encoding === "relief" ? end - per : start;
    for (let i = first; i < end; i++) {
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
  const touches = new Map();
  let pinch = 0;
  const separation = () => {
    const [a, b] = touches.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    settle();
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch") {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size > 1) {
        pinch = separation();
        pointer = null;
        return;
      }
    }
    pointer = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      drag: false,
    };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size > 1) {
        const distance = separation();
        if (pinch && distance) zoom(distance / pinch);
        pinch = distance;
        return;
      }
    }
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
    touches.delete(e.pointerId);
    if (!pointer || pointer.id !== e.pointerId) return;
    if (!pointer.drag) {
      const r = canvas.getBoundingClientRect();
      pickAt(e.clientX - r.left, e.clientY - r.top);
    }
    pointer = null;
  });
  canvas.addEventListener("pointercancel", (e) => {
    touches.delete(e.pointerId);
    if (pointer?.id === e.pointerId) pointer = null;
  });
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
      const first = state.encoding === "relief" ? end - per : start;
      select(first + ((state.selected - first + 1) % (end - first)));
    } else pickAt(width * 0.5, height * 0.5, Math.max(width, height));
  }
  canvas.addEventListener("keydown", (e) => {
    settle();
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
  return { draw, reset, zoom, pickCenter, setMode };
}
