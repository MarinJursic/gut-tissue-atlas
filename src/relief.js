import atlasURL from "../public/data/sections.webp";

// The baked atlas contains measured density coverage and a grayscale relief tone.
const tileWidth = 640,
  tileHeight = 832,
  bin = 24,
  origin = 3072;
export function sectionRelief(redraw, onError) {
  const atlas = new Image();
  const tiles = new Map();
  let ready = false;
  atlas.onload = () => {
    ready = true;
    redraw();
  };
  atlas.onerror = onError;
  atlas.src = atlasURL;

  function tile(section, active) {
    const key = section * 2 + Number(active);
    if (tiles.has(key)) return tiles.get(key);
    const sheet = document.createElement("canvas");
    sheet.width = tileWidth;
    sheet.height = tileHeight;
    const c = sheet.getContext("2d");
    const i = section - 1;
    c.drawImage(
      atlas,
      (i % 4) * tileWidth,
      Math.floor(i / 4) * tileHeight,
      tileWidth,
      tileHeight,
      0,
      0,
      tileWidth,
      tileHeight,
    );
    const rgb = c.getImageData(0, 0, tileWidth, tileHeight);
    const p = rgb.data;
    const dark = active ? [68, 23, 16] : [45, 37, 32];
    const pale = active ? [245, 164, 112] : [238, 231, 210];
    for (let j = 0; j < p.length; j += 4) {
      if (!p[j + 3]) continue;
      const t = Math.max(0, Math.min(1, (p[j] / 255 - 0.38) * 2.45));
      for (let k = 0; k < 3; k++) p[j + k] = dark[k] + t * (pale[k] - dark[k]);
    }
    c.putImageData(rgb, 0, 0);
    tiles.set(key, sheet);
    return sheet;
  }

  return function paint(ctx, project, layer, tilt, dpr, flat, stackOpacity) {
    if (!ready) return false;
    const front = Math.cos(tilt) >= 0;
    ctx.save();
    for (let j = 0; j < (flat ? 1 : layer); j++) {
      const section = flat ? layer : front ? j + 1 : layer - j;
      const o = project(origin, origin, section);
      const x = project(origin + bin, origin, section);
      const y = project(origin, origin + bin, section);
      ctx.setTransform(
        dpr * (x[0] - o[0]),
        dpr * (x[1] - o[1]),
        dpr * (y[0] - o[0]),
        dpr * (y[1] - o[1]),
        dpr * o[0],
        dpr * o[1],
      );
      ctx.globalAlpha = section === layer ? 1 : stackOpacity;
      ctx.drawImage(tile(section, section === layer), 0, 0);
    }
    ctx.restore();
    return true;
  };
}
