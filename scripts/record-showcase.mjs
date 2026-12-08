import { chromium } from "@playwright/test";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ffmpeg = process.env.FFMPEG || "ffmpeg";
const width = 960,
  height = 540,
  fps = 24,
  frames = 628;
const donor = "B006",
  cellId = 582203;
const source = "public/data/";
const study = JSON.parse(await readFile(source + "marker-study.json", "utf8"));
const bytes = await readFile(source + "marker-predictions.bin");
const data = new Float32Array(
  bytes.buffer,
  bytes.byteOffset,
  bytes.byteLength / 4,
);
const start = study.donors.indexOf(donor) * study.corePerDonor;
const value = (i, key) =>
  data[(start + i) * study.columns.length + study.columns.indexOf(key)];
const indices = Array.from({ length: study.corePerDonor }, (_, i) => i);
const cell = indices.find((i) => value(i, "source_id") === cellId);
assert.notEqual(cell, undefined);

function interpolate(time, begin, end) {
  const t = Math.max(0, Math.min(1, (time - begin) / (end - begin)));
  return t * t * (3 - 2 * t);
}
function launch(args, stdio = "inherit") {
  const child = spawn(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    { stdio },
  );
  const done = once(child, "close").then(([code]) => {
    if (code !== 0) throw new Error("FFmpeg exited " + code);
  });
  return { child, done };
}
const tmp = await mkdtemp(resolve("outputs/.capture-"));
const mp4 = join(tmp, "showcase.mp4");
const preview = join(tmp, "showcase.webp");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
let encoder;
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 2,
  });
  const cdp = await page.context().newCDPSession(page);
  await page.goto(pathToFileURL(resolve("outputs/atlas.html")).href + "#muc2");
  await page.addStyleTag({
    content: `
    body{overflow:hidden} header,footer,.skip,.view>.intro,.view>.context,.view>.readout,.field-labels,.scale{display:none!important}
    main,#markers{display:block;position:fixed;inset:0;padding:0;min-height:0}
    .field-marker,#patch{position:absolute;display:block;min-height:0;max-width:none}
    .field-marker{inset:20px auto 20px 11%;width:78%;justify-self:stretch}
    #patch{inset:0} #divider,#markerField{outline:none!important}
    #walk-pointer{pointer-events:none;position:fixed;z-index:10;left:0;top:0;width:17px;height:23px}
  `,
  });
  // Headless screenshots omit the system cursor. Position this pointer at the
  // real mouse event, independently of the data canvas and the camera crop.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<svg id="walk-pointer" hidden aria-hidden="true" viewBox="0 0 17 23"><path fill="#292b26" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" d="M1 1l14 11-7 1-3.5 7z"/></svg>',
    );
    document.addEventListener(
      "pointermove",
      (e) => {
        document.getElementById("walk-pointer").style.transform =
          "translate(" + e.clientX + "px," + e.clientY + "px)";
      },
      true,
    );
  });
  async function setModel(model) {
    await page
      .locator('[data-dialog="markerSettings"]')
      .evaluate((b) => b.click());
    await page.locator("#mModel").selectOption(model);
    await page.keyboard.press("Escape");
  }
  assert.equal(await page.locator("#mDonor").inputValue(), donor);
  await setModel("cell");
  const divider = page.locator("#divider");
  await divider.press("End");
  await divider.press("ArrowLeft");
  await divider.press("ArrowLeft");
  const patch = await page.locator("#markerField").boundingBox();
  const xs = indices.map((i) => value(i, "x")),
    ys = indices.map((i) => value(i, "y"));
  const dx = Math.max(...xs) - Math.min(...xs),
    dy = Math.max(...ys) - Math.min(...ys);
  const scale = Math.min((patch.width - 18) / dx, (patch.height - 18) / dy);
  const target = {
    x:
      patch.x +
      (patch.width - dx * scale) / 2 +
      (value(cell, "x") - Math.min(...xs)) * scale,
    y:
      patch.y +
      (patch.height - dy * scale) / 2 +
      (value(cell, "y") - Math.min(...ys)) * scale,
  };
  const expected = (model) =>
    "Measured " +
    value(cell, "measured").toFixed(3) +
    " / Predicted " +
    value(cell, model).toFixed(3) +
    " z";
  const right = patch.x + patch.width * 0.96,
    middle = target.x + 95,
    left = target.x - 105;
  const handleY = patch.y + patch.height / 2;
  const move = (x, y) => page.mouse.move(x, y);
  const pointer = (visible) =>
    page
      .locator("#walk-pointer")
      .evaluate((el, on) => el.toggleAttribute("hidden", !on), visible);
  // Crop the browser's real pixels without scaling the application or changing
  // its coordinate system. The first shot includes the entire measured patch.
  async function capture(zoom) {
    const w = width / zoom,
      h = height / zoom;
    const x = ((width - w) * target.x) / width,
      y = ((height - h) * target.y) / height;
    const { data } = await cdp.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      clip: { x, y, width: w, height: h, scale: zoom },
    });
    const frame = Buffer.from(data, "base64");
    assert.equal(frame.readUInt32BE(16), width);
    assert.equal(frame.readUInt32BE(20), height);
    return frame;
  }
  encoder = launch(
    [
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-i",
      "scripts/media/walkthrough.flac",
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-af",
      "loudnorm=I=-18:LRA=7:TP=-1.5",
      "-ar",
      "48000",
      "-b:a",
      "96k",
      "-movflags",
      "+faststart",
      mp4,
    ],
    ["pipe", "inherit", "inherit"],
  );
  let previous, previousZoom;
  for (let i = 0; i < frames; i++) {
    const t = i / fps;
    const zoom =
      1 +
      0.26 * interpolate(t, 0.2, 5.6) +
      1.53 * interpolate(t, 6.1, 10.6) -
      1.79 * interpolate(t, 22, 25.9);
    let changed = false;
    // Stage the divider near the cell before the tighter comparison.
    if (i === 130) {
      await move(right, handleY);
      await page.mouse.down();
    }
    if (i >= 130 && i <= 170) {
      const u = interpolate(i, 130, 170);
      await move(right + (middle - right) * u, handleY);
      changed = true;
    }
    if (i === 170) await page.mouse.up();
    if (i === 177) await pointer(true);
    if (i >= 177 && i <= 217) {
      const u = interpolate(i, 177, 217);
      await move(
        middle + (target.x - middle) * u,
        handleY + (target.y - handleY) * u,
      );
      changed = true;
    }
    if (i === 218) {
      await page.mouse.click(target.x, target.y);
      assert.equal(
        await page.locator("#mId").textContent(),
        donor + " / Cell " + cellId,
      );
      assert.equal(
        await page.locator("#mValue").textContent(),
        expected("cell"),
      );
      assert.equal(
        await page.locator("#markerField").getAttribute("data-neighbors"),
        "",
      );
      changed = true;
    }
    if (i >= 231 && i <= 271) {
      const u = interpolate(i, 231, 271);
      await move(
        target.x + (middle - target.x) * u,
        target.y + (handleY - target.y) * u,
      );
      changed = true;
    }
    if (i === 272) await page.mouse.down();
    if (i >= 272 && i <= 355) {
      const u = interpolate(i, 272, 355);
      await move(middle + (left - middle) * u, handleY);
      changed = true;
    }
    if (i === 355) {
      await page.mouse.up();
      await pointer(false);
      assert.ok(
        Number(await divider.getAttribute("aria-valuenow")) <
          (100 * (target.x - patch.x)) / patch.width,
      );
    }
    if (i === 411) {
      await setModel("spatial");
      assert.equal(
        await page.locator("#mValue").textContent(),
        expected("spatial"),
      );
      assert.equal(
        (
          await page.locator("#markerField").getAttribute("data-neighbors")
        ).split(",").length,
        8,
      );
      changed = true;
    }
    if (!previous || changed || zoom !== previousZoom)
      previous = await capture(zoom);
    previousZoom = zoom;
    if (!encoder.child.stdin.write(previous))
      await once(encoder.child.stdin, "drain");
  }
  encoder.child.stdin.end();
  await encoder.done;
  await launch([
    "-i",
    mp4,
    "-vf",
    "fps=8,scale=640:-2",
    "-c:v",
    "libwebp_anim",
    "-loop",
    "0",
    "-quality",
    "67",
    "-compression_level",
    "5",
    "-an",
    preview,
  ]).done;
  await rename(mp4, "outputs/showcase.mp4");
  await rename(preview, "outputs/showcase.webp");
  console.log(
    "Recorded " +
      frames +
      " frames. " +
      donor +
      " cell " +
      cellId +
      " and both predictions match the scored rows.",
  );
} finally {
  if (encoder && encoder.child.exitCode === null) encoder.child.kill();
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
