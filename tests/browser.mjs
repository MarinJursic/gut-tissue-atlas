import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const study = JSON.parse(await readFile("public/data/study.json", "utf8"));
const decode = async (name, Type) => {
  const b = await readFile("public/data/" + name);
  return new Type(
    b.buffer,
    b.byteOffset,
    b.byteLength / Type.BYTES_PER_ELEMENT,
  );
};
const counts = await decode("counts.bin", Uint16Array),
  pred = await decode("predictions.bin", Float32Array),
  profiles = await decode("profiles.bin", Uint32Array);
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL ?? "chrome",
  headless: true,
});
const errors = [],
  src =
    process.env.ATLAS_URL ?? pathToFileURL(resolve("outputs/atlas.html")).href;
const capture = process.argv.includes("--capture");
const output = resolve("outputs");
function digest(b) {
  return createHash("sha256").update(b).digest("hex");
}
const frame = (page) =>
  page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
async function open(w, h, mobile = false) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1.5,
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: "reduce",
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("requestfailed", (r) => errors.push(r.url()));
  await page.goto(src);
  await page.locator("#cloud[data-rendered]").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await frame(page);
  const drawn = await page.locator("#cloud").evaluate((c) => {
    const pixels = c
      .getContext("2d")
      .getImageData(0, 0, c.width, c.height).data;
    let occupied = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) occupied++;
    return occupied;
  });
  assert.ok(drawn > 2000, "Visible specimen pixels at width " + w);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  return page;
}
async function inspectProfile(page) {
  const label = await page.locator("#profileText").innerText();
  const match = label.match(/S(\d+) \/ ROW ([\d,]+)/);
  assert.ok(match, label);
  const row = Number(match[2].replaceAll(",", "")),
    sec = Number(match[1]);
  let idx = (sec - 1) * study.displayPerSection;
  while (idx < sec * study.displayPerSection && profiles[idx * 3 + 2] !== row)
    idx++;
  assert.ok(idx < sec * study.displayPerSection);
  const x = profiles[idx * 3] / 16,
    y = profiles[idx * 3 + 1] / 16,
    i = Math.floor(y / study.bin) * study.grid + Math.floor(x / study.bin);
  assert.ok(
    label.includes(counts[(sec - 1) * study.grid ** 2 + i] + " profiles / bin"),
  );
}
async function mapValues(page, section, field) {
  const c = await page.locator("#binCoord").innerText(),
    [, x, y] = c.match(/BIN \((\d+), (\d+)\)/);
  const i = +y * study.grid + +x,
    size = study.grid ** 2,
    t = counts[(section - 1) * size + i],
    v = pred[(section - 13) * size + i];
  const right =
    field === "baseline"
      ? "Repeat S12 " + counts[11 * size + i]
      : field === "error"
        ? "Absolute error " + Math.abs(t - v).toFixed(2)
        : "Predicted " + v.toFixed(2);
  assert.equal(
    (await page.locator("#binValues").innerText()).replace(/\s+/g, " "),
    "Measured " + t + " / " + right,
  );
}
const marker = JSON.parse(
  await readFile("public/data/marker-study.json", "utf8"),
);
const markerRows = await decode("marker-predictions.bin", Float32Array);
async function inspectMarker(page, donor, model) {
  const match = (await page.locator("#mId").innerText()).match(
    /(B\d+) \/ CELL (\d+)/,
  );
  assert.equal(match[1], donor);
  const width = marker.columns.length;
  const start = marker.donors.indexOf(donor) * marker.corePerDonor * width;
  let index = start;
  while (
    index < start + marker.corePerDonor * width &&
    markerRows[index] !== Number(match[2])
  )
    index += width;
  assert.ok(index < start + marker.corePerDonor * width);
  const cell = (key) =>
    markerRows[index + marker.columns.indexOf(key)].toFixed(3);
  assert.equal(
    await page.locator("#mValue").innerText(),
    `Measured ${cell("measured")} / Predicted ${cell(model)} z`,
  );
  const fold = marker.folds.find((f) => f.donor === donor);
  assert.equal(
    await page.locator("#mMae").innerText(),
    fold.mae[model].toFixed(3),
  );
}

try {
  const p = await open(1440, 900);
  await expect(p.locator("#volume")).toHaveAttribute("aria-pressed", "true");
  if (capture) await p.screenshot({ path: output + "/desktop.png" });
  const canvas = p.locator("#cloud"),
    snap = async () => digest(await canvas.screenshot());
  const initial = await snap(),
    r = await canvas.boundingBox(),
    x = r.x + r.width * 0.5,
    y = r.y + r.height * 0.5;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 55, y + 22, { steps: 5 });
  await p.mouse.up();
  await frame(p);
  assert.notEqual(await snap(), initial);
  await canvas.focus();
  const beforeKeyboard = await snap();
  await p.keyboard.press("ArrowRight");
  await frame(p);
  assert.notEqual(await snap(), beforeKeyboard);
  await p.mouse.click(x, y);
  await inspectProfile(p);
  await p.locator("#spacing").selectOption("tight");
  await frame(p);
  await p.locator("#slice").click();
  await p.locator("#layer").fill("7");
  await p.locator("#encoding").selectOption("depth");
  await expect(p.locator("#legMax")).toHaveText("75 µm");
  await canvas.focus();
  await p.keyboard.press("Enter");
  await inspectProfile(p);
  await expect(p.locator("#profileText")).toContainText("S07");
  await p.locator("#zoomIn").click();
  await frame(p);
  const zoomed = await snap();
  await p.locator("#reset").click();
  await frame(p);
  assert.notEqual(await snap(), zoomed);
  await p.locator("#openExp").click();
  await expect(p.locator("#baseScore")).toHaveText(study.baseline.toFixed(2));
  await expect(p.locator("#modelScore")).toHaveText(study.model.toFixed(2));
  await p.locator('.barrow[data-section="16"]').click();
  await mapValues(p, 16, "model");
  await p.locator("#truthMap").focus();
  await p.keyboard.press("ArrowRight");
  await mapValues(p, 16, "model");
  if (capture) {
    await p.locator("#testSection").focus();
    await p.screenshot({ path: output + "/experiment.png" });
  }
  for (const field of ["baseline", "error"]) {
    await p.locator("#mapField").selectOption(field);
    await mapValues(p, 16, field);
  }
  await p.locator("#testSection").selectOption("14");
  await mapValues(p, 14, "error");
  await p.locator("#methodOpen").click();
  await expect(p.locator("dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(p.locator("dialog")).toBeHidden();
  await expect(p.locator("#methodOpen")).toBeFocused();
  await p.locator("#navMarker").click();
  await expect(p.locator("#mCell")).toHaveText(marker.macroMae.cell.toFixed(3));
  await inspectMarker(p, "B004", "spatial");
  await p.locator("#mDonor").selectOption("B006");
  await inspectMarker(p, "B006", "spatial");
  await p.locator("#mObserved").click({ position: { x: 100, y: 110 } });
  const previous = await p.locator("#mId").innerText();
  await p.keyboard.press("ArrowRight");
  assert.notEqual(await p.locator("#mId").innerText(), previous);
  await inspectMarker(p, "B006", "spatial");
  if (capture)
    await p.screenshot({ path: output + "/marker-study.png", fullPage: true });
  for (const key of Object.keys(marker.macroMae)) {
    await p.locator("#mModel").selectOption(key);
    await inspectMarker(p, "B006", key);
  }
  await p.close();
  const mobile = await open(390, 844, true);
  await expect(mobile.locator("#slice")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const box = await mobile.locator("#cloud").boundingBox();
  await mobile.touchscreen.tap(
    box.x + box.width * 0.5,
    box.y + box.height * 0.5,
  );
  await inspectProfile(mobile);
  if (capture)
    await mobile.screenshot({ path: output + "/mobile.png", fullPage: true });
  await mobile.locator("#navExp").click();
  await mapValues(mobile, 13, "model");
  assert.equal(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await mobile.locator("#navMarker").click();
  await mobile.locator("#mDonor").selectOption("B012");
  await mobile.locator("#mInferred").tap();
  await inspectMarker(mobile, "B012", "spatial");
  await mobile.close();
  for (const width of [320, 768, 1024]) {
    const p = await open(width, 800);
    await p.locator("#navExp").click();
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await p.locator("#navMarker").click();
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Verified rotation, picking, section controls, keyboard, touch, linked data, errors, focus and five viewport widths.",
  );
} finally {
  await browser.close();
}
