import { chromium } from "@playwright/test";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { fieldData } from "../src/field-lens/data.js";

const root = resolve("outputs"),
  tmp = await mkdtemp(join(root, ".guide-recording-"));
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
let ffmpeg;
try {
  const data = JSON.parse(
    await readFile("public/data/field-lens.json", "utf8"),
  );
  const { xy, side } = fieldData(data);
  const p = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  await p.goto(pathToFileURL(join(root, "atlas.html")).href);
  await p.locator("#guideOrgan[data-rendered]").waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => {
    const pointer = document.createElement("div");
    pointer.style.cssText =
      "position:fixed;top:0;left:0;z-index:5;width:13px;height:13px;border:1px solid #fff9ee;box-shadow:0 0 0 1px #443225;border-radius:50%;pointer-events:none;opacity:0";
    document.body.append(pointer);
    addEventListener("pointermove", (e) => {
      pointer.style.translate = e.clientX - 6 + "px " + (e.clientY - 6) + "px";
      pointer.style.opacity = "1";
    });
    addEventListener("pointerdown", () => {
      pointer.style.scale = "1.5";
    });
    addEventListener("pointerup", () => {
      pointer.style.scale = "1";
    });
  });
  await p.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await p.clock.pauseAt(new Date("2026-01-01T10:00:01Z"));
  const file = join(tmp, "gut-to-cells.mp4");
  ffmpeg = spawn(
    process.env.FFMPEG || "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      "25",
      "-vcodec",
      "mjpeg",
      "-i",
      "pipe:0",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "19",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "-metadata",
      "title=From the gut to its cells",
      "-metadata",
      "comment=Reference anatomy: Browne and Schlehlein, HRA, CC BY 4.0, doi:10.48539/HBM789.XTDK.794. Measured section: Hickey et al., CC0, doi:10.5061/dryad.pk0p2ngrf. Source image coordinates in pixels.",
      file,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(ffmpeg, "close");
  const organ = p.locator("#guideOrgan"),
    map = p.locator("#guideMap"),
    head = await organ.boundingBox(),
    x = head.x + head.width / 2,
    y = head.y + head.height / 2;
  async function bendPoint() {
    return organ.evaluate((canvas) => {
      const { width, height } = canvas;
      const r = canvas.getBoundingClientRect();
      const pixels = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height).data;
      const copper = (x, y) => {
        const i = (y * width + x) * 4;
        return pixels[i + 3] !== 0 && pixels[i] - pixels[i + 1] > 45;
      };
      for (let y = 8; y < height - 8; y += 3)
        for (let x = 8; x < width - 8; x += 3)
          if (
            copper(x, y) &&
            copper(x - 7, y) &&
            copper(x + 7, y) &&
            copper(x, y - 7) &&
            copper(x, y + 7)
          )
            return {
              x: r.x + (r.width * x) / width,
              y: r.y + (r.height * y) / height,
            };
      throw Error("Copper duodenum is outside the camera");
    });
  }
  async function fieldPoint(key) {
    const { x, y, width, height } = await map.boundingBox();
    const [left, top] = data.fields[key];
    const scale = Math.min(
      (width * 0.9) / data.extent[0],
      (height * 0.88) / data.extent[1],
    );
    const dx = (left + side / 2 - data.extent[0] / 2) * scale;
    const dy = (top + side / 2 - data.extent[1] / 2) * scale * Math.cos(0.16);
    const roll = -0.045;
    return {
      x: x + width / 2 + dx * Math.cos(roll) - dy * Math.sin(roll),
      y: y + height / 2 + dx * Math.sin(roll) + dy * Math.cos(roll),
    };
  }
  async function cellPoint() {
    const i = Number(await map.getAttribute("data-cell"));
    const k = Number((await map.getAttribute("data-neighbors")).split(",")[0]);
    const { x, y, width, height } = await map.boundingBox();
    const scale = (Math.min(width, height) * 0.82) / 300;
    return {
      x: x + width / 2 + scale * (xy[k * 2] - xy[i * 2]),
      y: y + height / 2 + scale * (xy[k * 2 + 1] - xy[i * 2 + 1]),
    };
  }
  let aim;
  for (let i = 0; i < 580; i++) {
    if (i === 18) {
      await p.mouse.move(x, y);
      await p.mouse.down();
    }
    if (i >= 19 && i <= 62)
      await p.mouse.move(
        x + 55 * Math.sin((((i - 18) / 44) * Math.PI) / 2),
        y - (i - 18) * 0.12,
      );
    if (i === 63) await p.mouse.up();
    if (i === 84) aim = await bendPoint();
    if (i === 195) aim = await fieldPoint("A");
    if (i === 279) aim = await cellPoint();
    if (i === 330) {
      const box = await p.locator("#guideNext").boundingBox();
      aim = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }
    if (i === 425) aim = await fieldPoint("B");
    if ([84, 195, 279, 330, 425].includes(i))
      await p.mouse.move(aim.x, aim.y, { steps: 6 });
    if ([94, 205, 289, 340, 435].includes(i)) await p.mouse.down();
    if ([96, 207, 291, 342, 437].includes(i)) await p.mouse.up();
    await p.clock.runFor(40);
    const jpg = await p.screenshot({ type: "jpeg", quality: 90 });
    if (!ffmpeg.stdin.write(jpg)) await once(ffmpeg.stdin, "drain");
  }
  assert.equal(await p.locator("#guideShare").textContent(), "41.4%");
  assert.match(await p.locator("#guideStatus").textContent(), /318 of 768/);
  ffmpeg.stdin.end();
  const [code] = await done;
  if (code !== 0) throw Error("Video encoding failed");
  await rename(file, join(root, "gut-to-cells.mp4"));
  console.log("Recorded 580 live browser frames (23.2 seconds).");
} finally {
  if (ffmpeg?.exitCode === null) ffmpeg.kill();
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
