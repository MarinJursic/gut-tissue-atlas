import packed from "../public/data/reference-intestine.bin";

// Orthographic projection and diffuse lighting of the HRA surface. The same
// renderer works offline and on devices with hardware acceleration disabled.
export function referenceOrgan(canvas, openSlice) {
  const view = new DataView(
    packed.buffer,
    packed.byteOffset,
    packed.byteLength,
  );
  const n = view.getUint32(0, true),
    indexCount = view.getUint32(4, true);
  const faces = new Uint16Array(
    packed.buffer,
    packed.byteOffset + 8 + n * 12,
    indexCount,
  );
  const pos = new Float32Array(3 * n),
    normals = new Float32Array(3 * n);
  const ao = new Float32Array(n),
    accent = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const off = 8 + i * 12;
    for (let k = 0; k < 3; k++) {
      pos[3 * i + k] = view.getInt16(off + 2 * k, true) / 30000;
      normals[3 * i + k] = view.getInt8(off + 6 + k) / 127;
    }
    ao[i] = view.getUint8(off + 9) / 255;
    accent[i] = view.getUint8(off + 10);
  }
  const screen = new Float32Array(n * 3),
    shade = new Float32Array(n);
  const ctx = canvas.getContext("2d");
  let yaw = -0.45,
    pitch = -0.03,
    frame = 0,
    image,
    depth,
    drag = null;
  let previous = "",
    travel = 0;
  function render() {
    frame = 0;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(
      devicePixelRatio || 1,
      drag || (travel > 0 && travel < 1) ? 1 : 1.65,
      1350 / Math.max(canvas.clientWidth, canvas.clientHeight),
    );
    const w = Math.round(canvas.clientWidth * dpr),
      h = Math.round(canvas.clientHeight * dpr);
    const key = [w, h, yaw, pitch, travel].join("/");
    if (key === previous) return;
    previous = key;
    if (canvas.width !== w || canvas.height !== h || !image) {
      canvas.width = w;
      canvas.height = h;
      image = ctx.createImageData(w, h);
      depth = new Float32Array(w * h);
    }
    image.data.fill(0);
    depth.fill(-Infinity);
    const cs = Math.cos(yaw - 0.32 * travel),
      sn = Math.sin(yaw - 0.32 * travel),
      ct = Math.cos(pitch + 0.12 * travel),
      st = Math.sin(pitch + 0.12 * travel);
    const size = Math.min(w * 0.61, h * 0.46);
    for (let i = 0; i < n; i++) {
      const o = 3 * i,
        x = pos[o],
        y = pos[o + 1],
        z = pos[o + 2],
        rz = z * cs - x * sn;
      screen[o] = w * 0.5 + (x * cs + z * sn) * size;
      screen[o + 1] = h * 0.5 - (y * ct - rz * st) * size;
      screen[o + 2] = rz * ct + y * st;
      const nx = normals[o] * cs + normals[o + 2] * sn,
        nz = normals[o + 2] * cs - normals[o] * sn;
      const ny = normals[o + 1] * ct - nz * st,
        front = nz * ct + normals[o + 1] * st;
      const diff = Math.max(0, -0.52 * nx + 0.61 * ny + 0.6 * front);
      shade[i] = Math.min(
        1,
        0.17 + 0.36 * ao[i] + 0.37 * diff + 0.13 * Math.max(0, front) * ao[i],
      );
    }
    const pixels = image.data;
    const palette = [
      [73, 63, 53, 184, 184, 179],
      [96, 36, 19, 149, 136, 105],
    ];
    for (let t = 0; t < indexCount; t += 3) {
      const a = faces[t],
        b = faces[t + 1],
        c = faces[t + 2],
        ia = a * 3,
        ib = b * 3,
        ic = c * 3;
      const x = screen[ia],
        y = screen[ia + 1],
        bx = screen[ib] - x,
        by = screen[ib + 1] - y,
        cx = screen[ic] - x,
        cy = screen[ic + 1] - y;
      const det = bx * cy - cx * by;
      if (Math.abs(det) < 0.01) continue;
      const left = Math.max(0, Math.floor(Math.min(x, x + bx, x + cx))),
        right = Math.min(w - 1, Math.ceil(Math.max(x, x + bx, x + cx)));
      const top = Math.max(0, Math.floor(Math.min(y, y + by, y + cy))),
        bottom = Math.min(h - 1, Math.ceil(Math.max(y, y + by, y + cy)));
      const col = palette[accent[a]],
        z = screen[ia + 2],
        dz1 = screen[ib + 2] - z,
        dz2 = screen[ic + 2] - z;
      const v = shade[a],
        dv1 = shade[b] - v,
        dv2 = shade[c] - v;
      for (let py = top; py <= bottom; py++) {
        const dy = py + 0.5 - y;
        for (let px = left; px <= right; px++) {
          const dx = px + 0.5 - x,
            u = (dx * cy - dy * cx) / det,
            q = (dy * bx - dx * by) / det;
          if (u < 0 || q < 0 || u + q > 1) continue;
          const i = py * w + px,
            d = z + u * dz1 + q * dz2;
          if (d < depth[i]) continue;
          depth[i] = d;
          const brightness = v + u * dv1 + q * dv2;
          pixels[i * 4] = col[0] + col[3] * brightness;
          pixels[i * 4 + 1] = col[1] + col[4] * brightness;
          pixels[i * 4 + 2] = col[2] + col[5] * brightness;
          pixels[i * 4 + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    canvas.dataset.rendered = String(
      (Number(canvas.dataset.rendered) || 0) + 1,
    );
  }
  function draw() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function isBend(e) {
    if (!image || travel !== 0) return false;
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) * image.width) / r.width);
    const y = Math.floor(((e.clientY - r.top) * image.height) / r.height);
    if (x < 0 || x >= image.width || y < 0 || y >= image.height) return false;
    const pixel = (y * image.width + x) * 4;
    // Both lighting ramps keep the copper surface at least 60 red levels above green.
    return (
      image.data[pixel + 3] !== 0 &&
      image.data[pixel] - image.data[pixel + 1] > 45
    );
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || drag || travel !== 0) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, distance: 0 };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) {
      canvas.toggleAttribute("data-bend", isBend(e));
      return;
    }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    drag.distance += Math.hypot(dx, dy);
    yaw += dx * 0.008;
    pitch = Math.max(-0.8, Math.min(0.8, pitch + dy * 0.006));
    drag.x = e.clientX;
    drag.y = e.clientY;
    draw();
  };
  function endDrag(e) {
    if (drag?.id !== e.pointerId) return;
    const selected = e.type === "pointerup" && drag.distance < 5 && isBend(e);
    drag = null;
    if (selected) openSlice();
    draw();
  }
  canvas.onpointerup = canvas.onpointercancel = endDrag;
  canvas.onpointerleave = () => canvas.removeAttribute("data-bend");
  canvas.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openSlice();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
      return;
    e.preventDefault();
    if (e.key === "ArrowLeft") yaw -= 0.14;
    if (e.key === "ArrowRight") yaw += 0.14;
    if (e.key === "ArrowUp") pitch = Math.min(0.8, pitch + 0.1);
    if (e.key === "ArrowDown") pitch = Math.max(-0.8, pitch - 0.1);
    draw();
  };
  new ResizeObserver(draw).observe(canvas);
  return (turn = 0) => {
    travel = turn;
    draw();
  };
}
