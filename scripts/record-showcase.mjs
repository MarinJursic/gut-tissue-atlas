import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ffmpeg = process.env.FFMPEG || "ffmpeg";
const width = 960,
  height = 540,
  fps = 24;
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const page = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: 1,
});
const smooth = (t) => t * t * (3 - 2 * t);
const paint = () =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const run = (args, stdio) => {
  const proc = spawn(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    { stdio },
  );
  const done = once(proc, "close").then(([code]) => {
    if (code !== 0) throw new Error("FFmpeg exited " + code);
  });
  return { proc, done };
};
const movie = "outputs/showcase.mp4";
try {
  await page.goto(
    pathToFileURL(resolve("outputs/atlas.html")).href + "#tissue",
  );
  // Film the same interactive canvases at a fixed framing. Hide all interface text,
  // including the specimen's separate axis-label overlay. The slider handle is SVG.
  await page.addStyleTag({
    content: `
    body{overflow:hidden}header,footer,.skip,.view>.intro,.view>.context,.view>.readout,.view>.scene-tools,
    .field-labels,.scale,#overlay{display:none!important}
    main,.view,.view:not([hidden]){position:fixed;inset:0;padding:0;min-height:0;display:block}
    #scene,.field-marker,#patch{position:absolute;inset:0;display:block;max-width:none;min-height:0}
    #scene{inset:23px 42px} .field-marker{inset:24px auto 24px 12%;width:76%;justify-self:stretch}
    #divider{outline:none!important} #divider span{width:26px;height:26px}
    #markerField,#cloud{outline:none!important}`,
  });
  await page.locator("#cloud[data-rendered]").waitFor();
  await paint();
  const encode = run(
    [
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "25",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      movie,
    ],
    ["pipe", "inherit", "inherit"],
  );
  const frame = async () => {
    await paint();
    const bytes = await page.screenshot({
      type: "png",
      animations: "disabled",
    });
    if (!encode.proc.stdin.write(bytes)) await once(encode.proc.stdin, "drain");
  };
  await page.locator("#cloud").press("-");
  await page.mouse.move(370, 230);
  await page.mouse.down();
  for (let i = 0; i < 78; i++) {
    const t = smooth(i / 77);
    await page.mouse.move(370 + 118 * t, 230 - 30 * t);
    await frame();
  }
  await page.mouse.up();
  await page.evaluate(() => (location.hash = "muc2"));
  await page.locator("#markerField").waitFor();
  const patch = await page.locator("#markerField").boundingBox();
  const divider = page.locator("#divider");
  await divider.press("End");
  const x = (t) => patch.x + patch.width * t;
  const y = patch.y + patch.height * 0.5;
  await page.mouse.move(x(1) - 1, y);
  await page.mouse.down();
  for (let i = 0; i < 90; i++) {
    const t = smooth(Math.max(0, Math.min(1, (i - 6) / 76)));
    await page.mouse.move(x(0.998 - 0.92 * t), y);
    await frame();
  }
  await page.mouse.up();
  // Choose the occupied pixel nearest the focus position, then use a real pointer
  // selection so the displayed graph is the model's measured neighborhood.
  const focus = await page.locator("#markerField").evaluate((c) => {
    const a = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const px = c.width * 0.51,
      py = c.height * 0.54;
    let best = Infinity,
      point;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        const d = (x - px) ** 2 + (y - py) ** 2;
        if (a[(y * c.width + x) * 4 + 3] > 245 && d < best) {
          best = d;
          point = [x, y];
        }
      }
    return point;
  });
  await page.mouse.click(patch.x + focus[0], patch.y + focus[1]);
  if (!(await page.locator("#markerField").getAttribute("data-neighbors")))
    throw new Error("Missing model neighborhood");
  for (let i = 0; i < 64; i++) {
    const amount = 1 + 1.15 * smooth(Math.min(1, i / 49));
    await page.locator("#patch").evaluate(
      (el, { amount, focus }) => {
        el.style.transformOrigin = focus[0] + "px " + focus[1] + "px";
        el.style.transform = "scale(" + amount + ")";
      },
      { amount, focus },
    );
    await frame();
  }
  encode.proc.stdin.end();
  await encode.done;
  await run(
    [
      "-i",
      movie,
      "-vf",
      "fps=10,scale=560:-2",
      "-c:v",
      "libwebp_anim",
      "-loop",
      "0",
      "-quality",
      "58",
      "-compression_level",
      "5",
      "-an",
      "outputs/showcase.webp",
    ],
    "inherit",
  ).done;
  console.log("Recorded 232 live canvas frames and the inline README preview.");
} finally {
  await browser.close();
}
