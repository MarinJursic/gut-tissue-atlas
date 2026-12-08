import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { binOf } from "../src/geometry.js";
const at = (name) =>
  readFileSync(new URL("../public/data/" + name, import.meta.url));
const s = JSON.parse(at("study.json")),
  size = s.grid ** 2;
function decode(name, Type) {
  const b = at(name);
  return new Type(
    b.buffer,
    b.byteOffset,
    b.byteLength / Type.BYTES_PER_ELEMENT,
  );
}
const counts = decode("counts.bin", Uint16Array),
  pred = decode("predictions.bin", Float32Array);
const pts = decode("profiles.bin", Uint32Array),
  mask = at("mask.bin");

test("packaged data hashes, section identities and coordinate links", () => {
  for (const [name, sha] of Object.entries(s.hashes))
    assert.equal(createHash("sha256").update(at(name)).digest("hex"), sha);
  assert.equal(pts.length, s.sections.length * s.displayPerSection * 3);
  assert.equal(counts.length, s.sections.length * size);
  assert.equal(pred.length, s.scores.length * size);
  assert.equal(mask.length, size);
  const seen = new Set();
  for (let k = 0; k < s.sections.length; k++) {
    const section = s.sections[k];
    assert.equal(section.section, k + 1);
    assert.equal(section.z, k * 5);
    assert.equal(
      counts.subarray(k * size, (k + 1) * size).reduce((a, b) => a + b, 0),
      section.profiles,
    );
    for (
      let i = k * s.displayPerSection;
      i < (k + 1) * s.displayPerSection;
      i++
    ) {
      const row = pts[3 * i + 2];
      assert.ok(row >= 1 && row <= s.total && !seen.has(row));
      seen.add(row);
      assert.ok(
        counts[k * size + binOf(pts[3 * i] / 16, pts[3 * i + 1] / 16, s)] > 0,
      );
    }
  }
  assert.equal(
    s.sections.reduce((a, b) => a + b.profiles, 0),
    s.total,
  );
});

test("each displayed MAE agrees with its measured and inferred grid", () => {
  let modelSum = 0,
    baseSum = 0,
    n = 0;
  for (let k = 0; k < 4; k++) {
    const score = s.scores[k];
    assert.equal(score.section, s.trainEnd + k + 1);
    let model = 0,
      base = 0,
      bins = 0;
    for (let i = 0; i < size; i++) {
      let total = 0;
      for (let t = 0; t < s.trainEnd; t++) total += counts[t * size + i];
      assert.equal(mask[i], Number(total >= s.trainEnd));
      if (!mask[i]) continue;
      const truth = counts[(s.trainEnd + k) * size + i];
      model += Math.abs(pred[k * size + i] - truth);
      base += Math.abs(counts[(s.trainEnd - 1) * size + i] - truth);
      bins++;
    }
    assert.equal(bins, s.maskBins);
    assert.ok(Math.abs(model / bins - score.model) < 1e-8);
    assert.ok(Math.abs(base / bins - score.baseline) < 1e-8);
    modelSum += model;
    baseSum += base;
    n += bins;
  }
  assert.equal(n, s.testBins);
  assert.ok(Math.abs(modelSum / n - s.model) < 1e-8);
  assert.ok(Math.abs(baseSum / n - s.baseline) < 1e-8);
  assert.ok(Math.abs((1 - modelSum / baseSum) * 100 - s.changePercent) < 1e-8);
});
