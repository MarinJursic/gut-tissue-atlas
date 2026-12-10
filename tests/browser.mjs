import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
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
  await page.locator("#guideOrgan[data-rendered]").waitFor();
  const guideNext = page.locator("#guideNext"),
    sampleMap = page.locator("#guideMap");
  await expect(guideNext).toHaveAccessibleName("Look at a tissue slice");
  assert.equal(
    await page.locator("#guide").evaluate((guide) =>
      [...guide.children]
        .filter(
          (child) =>
            !child.hidden && !child.classList.contains("visually-hidden"),
        )
        .map((child) => child.innerText.trim())
        .join(""),
    ),
    "",
  );
  if (capture && [1440, 390].includes(w))
    await page.screenshot({
      path: output + (mobile ? "/guide-mobile.jpg" : "/guide-cover.jpg"),
      quality: 90,
      scale: "css",
    });
  if (w === 1440 || mobile) {
    const bend = await page.locator("#guideOrgan").evaluate((canvas) => {
      const { width, height } = canvas;
      const { x, y, width: w, height: h } = canvas.getBoundingClientRect();
      const pixels = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height).data;
      for (let py = Math.floor(height * 0.18); py < height / 2; py++)
        for (let px = Math.floor(width * 0.2); px < width * 0.8; px++) {
          const i = (py * width + px) * 4;
          if (pixels[i + 3] && pixels[i] - pixels[i + 1] > 45)
            return {
              x: x + ((px + 0.5) * w) / width,
              y: y + ((py + 0.5) * h) / height,
            };
        }
    });
    assert.ok(bend);
    if (mobile) await page.touchscreen.tap(bend.x, bend.y);
    else await page.locator("#guideOrgan").press("Enter");
    await expect(page.locator("#guide")).toHaveAttribute(
      "data-chapter",
      "section",
    );
    await sampleMap.press("Enter");
    await expect(page.locator("#guideStatus")).toContainText(
      "5 of 8 neighbors are nutrient-absorbing cells.",
    );
    const source = JSON.parse(
      await readFile("public/data/field-lens.json", "utf8"),
    );
    const points = Buffer.from(source.xy, "base64"),
      flags = Buffer.from(source.typeBits, "base64");
    async function checkNeighbors() {
      const row = Number(await sampleMap.getAttribute("data-cell"));
      const x = points.readUInt16LE(4 * row),
        y = points.readUInt16LE(4 * row + 2);
      const ranked = Array.from({ length: source.total }, (_, i) => [
        i,
        (x - points.readUInt16LE(4 * i)) ** 2 +
          (y - points.readUInt16LE(4 * i + 2)) ** 2,
      ])
        .filter(([i]) => i !== row)
        .sort((a, b) => a[1] - b[1] || a[0] - b[0])
        .slice(0, 8)
        .map(([i]) => i);
      assert.equal(
        await sampleMap.getAttribute("data-neighbors"),
        ranked.join(","),
      );
      const number = ranked.reduce(
        (n, i) => n + ((flags[i >> 3] >> (i % 8)) & 1),
        0,
      );
      await expect(page.locator("#guideStatus")).toContainText(
        number + " of 8 neighbors",
      );
      return row;
    }
    const first = await checkNeighbors();
    if (capture && w === 1440) {
      await sampleMap.blur();
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: output + "/guide-neighbors.jpg",
        quality: 90,
        scale: "css",
      });
    }
    if (mobile) {
      const neighbors = (await sampleMap.getAttribute("data-neighbors"))
        .split(",")
        .map(Number);
      const k = neighbors[0],
        rect = await sampleMap.boundingBox(),
        scale = (Math.min(rect.width, rect.height) * 0.82) / 300;
      await page.touchscreen.tap(
        rect.x +
          rect.width / 2 +
          (points.readUInt16LE(4 * k) - points.readUInt16LE(4 * first)) * scale,
        rect.y +
          rect.height / 2 +
          (points.readUInt16LE(4 * k + 2) -
            points.readUInt16LE(4 * first + 2)) *
            scale,
      );
    } else await sampleMap.press("ArrowRight");
    assert.notEqual(await checkNeighbors(), first);
    await guideNext.click();
    await expect(page.locator("#guideShare")).toHaveText("27.5%");
    await page.locator("#sampleB").click();
    await expect(page.locator("#guideShare")).toHaveText("41.4%");
    await expect(page.locator("#guideStatus")).toContainText("318 of 768");
    await expect(page.locator("#guideWhole")).toContainText("29.5%");
    await expect(page.locator("#sampleB")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.goBack();
    await expect(page.locator("#guide")).toHaveAttribute(
      "data-chapter",
      "neighbors",
    );
  }
  await page.getByRole("link", { name: "Explore 3D tissue" }).click();
  const surface = page.locator('#cloud[data-surface="relief"]');
  await surface.waitFor();
  assert.deepEqual(await surface.boundingBox(), {
    x: 0,
    y: 0,
    width: w,
    height: h,
  });
  await expect(page.locator("body > header")).toBeHidden();
  await expect(page.locator("body > footer")).toBeHidden();
  if (capture && (w === 1440 || w === 390)) {
    await page.screenshot({
      path: output + (mobile ? "/specimen-mobile.jpg" : "/specimen-cover.jpg"),
      quality: 90,
    });
  }
  if (w === 1440) {
    await page.locator("#stageFull").click();
    await expect(page.locator("#stageFull")).toHaveAttribute(
      "aria-label",
      "Exit fullscreen",
    );
    await page.locator("#stageFull").click();
    await expect(page.locator("#stageFull")).toHaveAttribute(
      "aria-label",
      "Enter fullscreen",
    );
    await page.locator("#studyIndex").click();
    await page.getByRole("link", { name: "Inspect the fourth field" }).click();
    const lens = page.frameLocator("#lensFrame");
    await lens.locator("canvas").waitFor();
    if (capture) {
      await page.mouse.move(0, 0);
      await frame(page);
      await page.screenshot({
        path: output + "/fourth-field.jpg",
        quality: 90,
        scale: "css",
      });
    }
    await lens.getByRole("button", { name: "Count the cells" }).click();
    await expect(lens.locator("#reading")).toContainText("212 of 770");
    await lens.getByRole("button", { name: "Field B" }).click();
    await expect(lens.locator("#reading")).toContainText("318 of 768");
    await lens.getByRole("link", { name: "Return to the 3D specimen" }).click();
    await expect(surface).toBeVisible();
    const layer = page.locator("#layer");
    await layer.press("ArrowLeft");
    await expect(layer).toHaveAttribute(
      "aria-valuetext",
      "Section 15, relative depth 70 micrometers",
    );
    await layer.press("End");
  }
  await page.locator("#studyIndex").click();
  await page.getByRole("link", { name: "Plan microscope fields" }).click();
  await page.locator("#planCanvas").waitFor();
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await frame(page);
  assert.ok(
    await page.locator("#planCanvas").evaluate((c) => {
      const p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let occupied = 0;
      for (let i = 3; i < p.length; i += 4) if (p[i]) occupied++;
      return occupied > 2000;
    }),
    "The field plan contains measured density at width " + w,
  );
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
    /(B\d+) \/ Cell (\d+)/,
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
    await page.locator("#mMae").textContent(),
    fold.mae[model].toFixed(3),
  );
}

const sourceRows = gunzipSync(
  await readFile("public/data/marker-patches.csv.gz"),
)
  .toString()
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [donor, id, x, y, core] = line.split(",", 5);
    return { donor, id: +id, x: +x, y: +y, core: +core };
  });
async function checkNeighbors(p, donor, model) {
  const id = Number((await p.locator("#mId").textContent()).split(" ").at(-1));
  const rows = sourceRows.filter((r) => r.donor === donor);
  const cell = rows.find((r) => r.id === id);
  const k = marker.folds.find((f) => f.donor === donor).tuning[model]?.k || 0;
  const ids = rows
    .filter((r) => r.id !== id)
    .sort((a, b) => {
      const d = (r) => (r.x - cell.x) ** 2 + (r.y - cell.y) ** 2;
      return d(a) - d(b) || a.id - b.id;
    })
    .slice(0, k)
    .map((r) => r.id);
  assert.equal(
    await p.locator("#markerField").getAttribute("data-neighbors"),
    ids.join(","),
  );
}
async function settings(p, name) {
  await p.locator('[data-dialog="' + name + '"]').click();
}
async function closeDialog(p) {
  await p.keyboard.press("Escape");
}

async function checkGuideMotion() {
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  try {
    await page.goto(src + "#organ");
    const organ = page.locator("#guideOrgan[data-rendered]");
    await organ.waitFor();
    await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
    await page.clock.pauseAt(new Date("2026-01-01T10:00:01Z"));
    const opacity = () => organ.evaluate((el) => Number(el.style.opacity));
    const go = async (chapter) => {
      await page.evaluate((id) => {
        location.hash = id;
      }, chapter);
      await expect(page.locator("#guide")).toHaveAttribute(
        "data-chapter",
        chapter,
      );
    };
    await go("section");
    await page.clock.runFor(385);
    assert.ok((await opacity()) > 0 && (await opacity()) < 1);
    await go("organ");
    await page.clock.runFor(1300);
    assert.equal(await opacity(), 1);
    await go("section");
    await page.clock.runFor(1250);
    assert.equal(await opacity(), 0);
    const pixels = () =>
      page.locator("#guideMap").evaluate((el) => el.toDataURL());
    const overview = await pixels();
    await go("neighbors");
    await page.clock.runFor(460);
    const intermediate = await pixels();
    await page.clock.runFor(700);
    assert.notEqual(intermediate, overview);
    assert.notEqual(intermediate, await pixels());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await go("organ");
    assert.equal(await opacity(), 1);
    await go("section");
    assert.equal(await opacity(), 0);
    assert.equal(await pixels(), overview);
    await page.goto(src + "#sample");
    await expect(page.locator("#guideShare")).toHaveText("27.5%");
  } finally {
    await page.close();
  }
}

try {
  await checkGuideMotion();
  const p = await open(1440, 900);
  await expect(p.locator("#navPlan")).toHaveAttribute("aria-pressed", "true");
  if (capture) await p.screenshot({ path: output + "/field-planner.png" });
  const fieldStudy = JSON.parse(
    await readFile("public/data/field-study.json", "utf8"),
  );
  for (const [donor, budget, method] of [
    ["B006", "4", "match"],
    ["B004", "4", "threshold"],
    ["B008", "8", "spread"],
    ["B011", "2", "s2"],
  ]) {
    await p.locator("#planDonor").selectOption(donor);
    await p.locator("#planBudget").selectOption(budget);
    await settings(p, "planSettings");
    await p.locator("#planMethod").selectOption(method);
    const section = fieldStudy.sections[donor],
      plan = section.budgets[budget][method];
    await expect(p.locator("#planScore")).toContainText(plan.error.toFixed(2));
    await closeDialog(p);
    await p.locator("#planCanvas").press("End");
    await expect(p.locator("#planFieldTitle")).toContainText(
      "Field " + budget + " of " + budget,
    );
    const filePromise = p.waitForEvent("download");
    await p.locator("#exportPlan").click();
    const exported = JSON.parse(
      await readFile(await (await filePromise).path(), "utf8"),
    );
    assert.equal(exported.features.length, Number(budget));
    for (const [j, feature] of exported.features.entries()) {
      const [x, y, n] = section.fields[plan.indices[j]];
      assert.deepEqual(feature.geometry.coordinates, [
        [
          [x, y],
          [x + 512, y],
          [x + 512, y + 512],
          [x, y + 512],
          [x, y],
        ],
      ]);
      assert.equal(feature.properties.observed_cells, n);
      assert.equal(
        feature.properties.source,
        "https://doi.org/10.5061/dryad.pk0p2ngrf",
      );
    }
  }
  await settings(p, "planSettings");
  await p.locator("#planFile").setInputFiles({
    name: "bad.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("x,y\n0,0\n"),
  });
  await expect(p.locator("#planMessage")).toContainText("Expected one column");
  await p.locator("#planFile").setInputFiles("examples/scout.csv");
  await expect(p.locator("#planMessage")).toContainText("Plan ready");
  await expect(p.locator('#planMethod option[value="spread"]')).toBeDisabled();
  await expect(
    p.locator('#planMethod option[value="threshold"]'),
  ).toBeEnabled();
  await p.locator("#planMethod").selectOption("match");
  await expect(p.locator("#planScore")).toContainText("requires independent");
  await p.locator("#planFormat").selectOption("csv");
  await closeDialog(p);
  await p.locator("#planBudget").selectOption("4");
  async function exportImported() {
    const importedDownload = p.waitForEvent("download");
    await p.locator("#exportPlan").click();
    const csv = await readFile(await (await importedDownload).path(), "utf8");
    assert.ok(
      csv.includes(
        "User-supplied scout table,https://doi.org/10.5061/dryad.pk0p2ngrf",
      ),
    );
    return csv
      .trim()
      .split("\n")
      .slice(1)
      .map((l) => l.split(",").slice(3, 8).map(Number));
  }
  // Expected bounds were independently obtained with the Python planner on this measured input.
  assert.deepEqual(await exportImported(), [
    [3072, 4096, 3584, 4608, 429],
    [4096, 3584, 4608, 4096, 110],
    [3584, 4096, 4096, 4608, 534],
    [3072, 4608, 3584, 5120, 406],
  ]);
  await settings(p, "planSettings");
  await p.locator("#planMethod").selectOption("threshold");
  await closeDialog(p);
  assert.deepEqual(await exportImported(), [
    [4096, 3584, 4608, 4096, 110],
    [3584, 5120, 4096, 5632, 435],
    [4096, 4096, 4608, 4608, 392],
    [3072, 4608, 3584, 5120, 406],
  ]);
  await p.locator("#navMarker").click();
  await expect(p.locator("#cellDetail")).toBeHidden();
  await expect(p.locator("#navMarker")).toHaveAttribute("aria-pressed", "true");
  if (capture) await p.screenshot({ path: output + "/desktop.png" });
  const divider = p.locator("#divider"),
    patch = p.locator("#markerField");
  const rect = await patch.boundingBox();
  const drag = async (fraction) => {
    const d = await divider.boundingBox();
    await p.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
    await p.mouse.down();
    await p.mouse.move(
      rect.x + rect.width * fraction,
      rect.y + rect.height / 2,
      { steps: 8 },
    );
    await p.mouse.up();
  };
  await drag(0.28);
  await expect(divider).toHaveAttribute("aria-valuenow", "28");
  await divider.focus();
  await p.keyboard.press("Home");
  const inferred = digest(await patch.screenshot());
  await p.keyboard.press("End");
  assert.notEqual(digest(await patch.screenshot()), inferred);
  await p.keyboard.press("ArrowLeft");
  await expect(divider).toHaveAttribute("aria-valuenow", "98");
  await drag(0.68);
  await patch.press("Enter");
  await inspectMarker(p, "B006", "spatial");
  await checkNeighbors(p, "B006", "spatial");
  if (capture) {
    await patch.evaluate((c) => c.blur());
    await p.screenshot({ path: output + "/marker-study.png" });
  }
  await settings(p, "markerSettings");
  await p.locator("#mModel").selectOption("cell");
  await closeDialog(p);
  await inspectMarker(p, "B006", "cell");
  await checkNeighbors(p, "B006", "cell");
  await p.locator("#mDonor").selectOption("B004");
  await expect(p.locator("#cellDetail")).toBeHidden();
  await patch.press("ArrowRight");
  await inspectMarker(p, "B004", "cell");
  await patch.press("Escape");
  await expect(p.locator("#cellDetail")).toBeHidden();
  await p.locator("#navSpec").click();
  const canvas = p.locator("#cloud");
  await p.locator("#cloud[data-rendered]").waitFor();
  const snap = async () => digest(await canvas.screenshot());
  const before = await snap(),
    r = await canvas.boundingBox(),
    x = r.x + r.width * 0.5,
    y = r.y + r.height * 0.5;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 55, y + 22, { steps: 5 });
  await p.mouse.up();
  await frame(p);
  assert.notEqual(await snap(), before);
  const rotated = await snap();
  await canvas.press("ArrowRight");
  await frame(p);
  assert.notEqual(await snap(), rotated);
  await canvas.press("Enter");
  await inspectProfile(p);
  await settings(p, "specSettings");
  await p.locator("#spacing").selectOption("tight");
  await closeDialog(p);
  await p.locator("#slice").click();
  await p.locator("#layer").fill("7");
  await frame(p);
  if (capture) {
    await p.locator("#layer").blur();
    await p.mouse.move(0, 0);
    await p.screenshot({ path: output + "/specimen.png", scale: "css" });
  }
  await settings(p, "specSettings");
  await p.locator("#encoding").selectOption("depth");
  await expect(p.locator("#legMax")).toHaveText("75 µm");
  await closeDialog(p);
  await canvas.press("Enter");
  await inspectProfile(p);
  await expect(p.locator("#profileText")).toContainText("S07");
  await settings(p, "specSettings");
  await p.locator("#zoomIn").click();
  await closeDialog(p);
  await frame(p);
  const zoomed = await snap();
  await settings(p, "specSettings");
  await p.locator("#reset").click();
  await closeDialog(p);
  await frame(p);
  assert.notEqual(await snap(), zoomed);
  await p.locator("#studyIndex").click();
  await p.getByRole("link", { name: "Predict tissue packing" }).click();
  await settings(p, "packingSettings");
  await expect(p.locator("#baseScore")).toHaveText(study.baseline.toFixed(2));
  await expect(p.locator("#modelScore")).toHaveText(study.model.toFixed(2));
  await p.locator('.barrow[data-section="16"]').click();
  await closeDialog(p);
  await mapValues(p, 16, "model");
  await p.locator("#truthMap").press("ArrowRight");
  await mapValues(p, 16, "model");
  if (capture) {
    await p.locator("#truthMap").evaluate((c) => c.blur());
    await p.screenshot({ path: output + "/experiment.png" });
  }
  for (const field of ["baseline", "error"]) {
    await settings(p, "packingSettings");
    await p.locator("#mapField").selectOption(field);
    await closeDialog(p);
    await mapValues(p, 16, field);
  }
  await p.locator("#testSection").selectOption("14");
  await mapValues(p, 14, "error");
  await p.locator("#methodOpen").click();
  await expect(p.locator("#methods")).toBeVisible();
  await closeDialog(p);
  await expect(p.locator("#methodOpen")).toBeFocused();
  await p.goBack();
  await expect(p.locator("#specimen")).toBeVisible();
  await p.close();
  const mobile = await open(390, 844, true);
  if (capture)
    await mobile.screenshot({
      path: output + "/field-mobile.png",
      fullPage: true,
    });
  await mobile.locator("#planBudget").selectOption("2");
  await expect(mobile.locator("#planFieldTitle")).toContainText("of 2");
  await mobile.locator("#navMarker").click();
  if (capture)
    await mobile.screenshot({ path: output + "/mobile.png", fullPage: true });
  await mobile.locator("#mDonor").selectOption("B012");
  const m = await mobile.locator("#markerField").boundingBox();
  // Tap a measured centroid from the source using the renderer's isotropic viewport transform.
  const xyz = sourceRows.filter((r) => r.donor === "B012" && r.core);
  const xx = xyz.map((p) => p.x),
    yy = xyz.map((p) => p.y);
  const dx = Math.max(...xx) - Math.min(...xx),
    dy = Math.max(...yy) - Math.min(...yy),
    scale = Math.min((m.width - 18) / dx, (m.height - 18) / dy);
  const pick = xyz.find((a) => a.x < Math.min(...xx) + 0.4 * dx);
  await mobile.touchscreen.tap(
    m.x + (m.width - dx * scale) / 2 + (pick.x - Math.min(...xx)) * scale,
    m.y + (m.height - dy * scale) / 2 + (pick.y - Math.min(...yy)) * scale,
  );
  await inspectMarker(mobile, "B012", "spatial");
  await checkNeighbors(mobile, "B012", "spatial");
  await mobile.locator("#navSpec").click();
  await mobile.locator("#slice").tap();
  await expect(mobile.locator("#slice")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await mobile.locator("#cloud[data-rendered]").waitFor();
  await mobile.locator("#cloud").press("Enter");
  await inspectProfile(mobile);
  await mobile.locator("#studyIndex").tap();
  await mobile.getByRole("link", { name: "Predict tissue packing" }).tap();
  await mapValues(mobile, 13, "model");
  await mobile.close();
  for (const width of [320, 768, 1024]) {
    const p = await open(width, 800);
    for (const id of ["navSpec", "navExp", "navMarker", "navPlan"]) {
      if (id === "navExp") {
        await p.locator("#studyIndex").click();
        await p.getByRole("link", { name: "Predict tissue packing" }).click();
      } else await p.locator("#" + id).click();
      await frame(p);
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    }
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Verified the organ-to-cell tour, reversible and reduced motion, field planning, local imports and exports, marker comparisons, specimen controls, packing errors, touch, keyboard and five widths.",
  );
} finally {
  await browser.close();
}
