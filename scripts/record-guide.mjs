import { chromium } from "@playwright/test";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const root = resolve("outputs"),
  tmp = await mkdtemp(join(root, ".guide-recording-"));
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
let ffmpeg;
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  await p.goto(pathToFileURL(join(root, "atlas.html")).href);
  await p.locator("#guideOrgan[data-rendered]").waitFor();
  await p.evaluate(() => document.fonts.ready);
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
  const head = await p.locator("#guideOrgan").boundingBox(),
    x = head.x + head.width / 2,
    y = head.y + head.height / 2;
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
    if ([94, 205, 340].includes(i))
      await p.locator("#guideNext").click({ force: true });
    if (i === 289) await p.locator("#guideMap").press("ArrowRight");
    if (i === 290) await p.locator("#guideMap").blur();
    if (i === 435) await p.locator("#sampleB").click({ force: true });
    await p.clock.runFor(40);
    const jpg = await p.screenshot({ type: "jpeg", quality: 90 });
    if (!ffmpeg.stdin.write(jpg)) await once(ffmpeg.stdin, "drain");
  }
  assert.equal(await p.locator("#guideShare").textContent(), "41.4%");
  assert.match(await p.locator("#guideKey").textContent(), /318 of 768/);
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
