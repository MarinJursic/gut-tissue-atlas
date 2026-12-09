import { chromium } from "@playwright/test";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const ffmpeg = process.env.FFMPEG || "ffmpeg",
  fps = 24,
  frames = 592;
const tmp = await mkdtemp(resolve("outputs/.field-film-"));
const movie = join(tmp, "field-planner.mp4"),
  webp = join(tmp, "field-planner.webp");
function run(args, stdio = "inherit") {
  const child = spawn(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    { stdio },
  );
  const done = once(child, "close").then(([code]) => {
    if (code !== 0) throw Error("FFmpeg exited " + code);
  });
  return { child, done };
}
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
let encoder;
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 540 },
    deviceScaleFactor: 1,
  });
  await page.addInitScript(() => {
    const write = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (this.canvas.id !== "planCanvas") return write.apply(this, args);
    };
  });
  await page.goto(pathToFileURL(resolve("outputs/atlas.html")).href + "#plan");
  await page.locator("#planDonor").selectOption("B006");
  await page.locator("#planBudget").selectOption("4");
  const download = page.waitForEvent("download");
  await page.locator("#exportPlan").click();
  const geo = JSON.parse(await readFile(await (await download).path(), "utf8"));
  assert.deepEqual(
    geo,
    JSON.parse(await readFile("outputs/example-field-plan.geojson", "utf8")),
  );
  await page.locator("#planBudget").selectOption("1");
  await page.evaluate(async (features) => {
    const ref = new Image();
    ref.src = "B006-scout.png";
    await ref.decode();
    const c = document.createElement("canvas");
    c.width = 960;
    c.height = 540;
    c.id = "recorded-fields";
    c.style =
      "position:fixed;inset:0;z-index:99;width:960px;height:540px;pointer-events:none";
    document.body.append(c);
    const ctx = c.getContext("2d"),
      live = document.getElementById("planCanvas");
    function ease(t) {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    }
    window.drawFilm = (t) => {
      ctx.fillStyle = "#f6f5f1";
      ctx.fillRect(0, 0, 960, 540);
      const alpha = ease((t - 11.65) / 0.55) * (1 - ease((t - 20.4) / 0.7));
      const zoom = 1 + 0.09 * ease(t / 7);
      const size = Math.min(900 / live.width, 500 / live.height) * zoom;
      ctx.globalAlpha = 1 - alpha;
      ctx.drawImage(
        live,
        (960 - live.width * size) / 2,
        (540 - live.height * size) / 2,
        live.width * size,
        live.height * size,
      );
      ctx.globalAlpha = alpha;
      const len = 214,
        gap = 12,
        x0 = (960 - 2 * len - gap) / 2,
        y0 = (540 - 2 * len - gap) / 2;
      for (const [i, f] of features.entries()) {
        const [[x, y], [x1], [, y1]] = f.geometry.coordinates[0];
        const left = x0 + (i % 2) * (len + gap),
          top = y0 + Math.floor(i / 2) * (len + gap);
        ctx.drawImage(ref, x, y, x1 - x, y1 - y, left, top, len, len);
        ctx.strokeStyle = "#934127";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(left, top, len, len);
      }
      ctx.globalAlpha = 1;
    };
  }, geo.features);
  encoder = run(
    [
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-i",
      "scripts/media/field-plan.flac",
      "-map",
      "0:v",
      "-map",
      "1:a",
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
      movie,
    ],
    ["pipe", "inherit", "inherit"],
  );
  let pixels;
  for (let i = 0; i < frames; i++) {
    const t = i / fps;
    if (i === 168) await page.locator("#planBudget").selectOption("4");
    if (i === 194 || i === 218 || i === 242)
      await page.locator("#planCanvas").press("ArrowRight");
    if (
      !pixels ||
      t <= 7.1 ||
      [194, 218, 242].includes(i) ||
      (t > 11.6 && t < 12.3) ||
      (t > 20.35 && t < 21.2)
    ) {
      await page.evaluate((t) => window.drawFilm(t), t);
      pixels = await page.screenshot();
    }
    if (!encoder.child.stdin.write(pixels))
      await once(encoder.child.stdin, "drain");
  }
  encoder.child.stdin.end();
  await encoder.done;
  await run([
    "-i",
    movie,
    "-vf",
    "fps=8,scale=640:-2",
    "-c:v",
    "libwebp_anim",
    "-loop",
    "0",
    "-quality",
    "67",
    "-an",
    webp,
  ]).done;
  await rename(movie, "outputs/field-planner.mp4");
  await rename(webp, "outputs/field-planner.webp");
  console.log("Recorded four exported regions at their actual coordinates.");
} finally {
  if (encoder && encoder.child.exitCode === null) encoder.child.kill();
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
