import { csvParseRows } from "d3-dsv";
import model from "../public/data/field-model.json";

const side = 512,
  sub = 64,
  k = model.centers.length;
const sum = (a) => a.reduce((n, x) => n + x, 0);
function choose(hist, goal, budget) {
  const size = hist.map(sum);
  const total = Array(k).fill(0),
    target = goal.map((n) => n / sum(goal));
  const selected = [];
  function loss(i, old) {
    const n = sum(total) + size[i] - (old === undefined ? 0 : size[old]);
    return (
      target.reduce(
        (error, p, j) =>
          error +
          Math.abs(
            (total[j] + hist[i][j] - (old === undefined ? 0 : hist[old][j])) /
              n -
              p,
          ),
        0,
      ) / 2
    );
  }
  function apply(i, sign) {
    for (let j = 0; j < k; j++) total[j] += sign * hist[i][j];
  }
  while (selected.length < budget) {
    let best = Infinity,
      idx = -1;
    for (let i = 0; i < hist.length; i++) {
      if (selected.includes(i)) continue;
      const err = loss(i);
      if (err < best) {
        best = err;
        idx = i;
      }
    }
    selected.push(idx);
    apply(idx, 1);
  }
  while (true) {
    const n = sum(total);
    let best =
      target.reduce((s, p, j) => s + Math.abs(total[j] / n - p), 0) / 2;
    let swap;
    for (const [slot, old] of selected.entries()) {
      let local = Infinity,
        idx = -1;
      for (let i = 0; i < hist.length; i++) {
        if (selected.includes(i)) continue;
        const err = loss(i, old);
        if (err < local) {
          local = err;
          idx = i;
        }
      }
      if (local < best - 1e-12) {
        best = local;
        swap = [slot, old, idx];
      }
    }
    if (!swap) return selected;
    const [slot, old, idx] = swap;
    apply(old, -1);
    apply(idx, 1);
    selected[slot] = idx;
  }
}
function plan(csv) {
  const wanted = ["x", "y", ...model.scoutMarkers],
    whole = Array(k).fill(0),
    simpleWhole = Array(k).fill(0),
    tiles = new Map(),
    density = new Map();
  let sectionColumns = [],
    identities;
  let columns,
    maxX = 0,
    maxY = 0,
    totalCells = 0;
  csvParseRows(csv.replace(/^\uFEFF/, ""), (row, line) => {
    if (!line) {
      const header = row.map((s) => s.trim());
      sectionColumns = ["section", "unique_region", "donor"]
        .map((n) => header.indexOf(n))
        .filter((i) => i >= 0);
      columns = wanted.map((n) => header.indexOf(n));
      if (
        columns.includes(-1) ||
        wanted.some((n) => header.filter((s) => s === n).length !== 1)
      )
        throw Error(
          "Expected one column each for x, y, Cytokeratin, CD45 and Vimentin.",
        );
      return;
    }
    if (row.length === 1 && !row[0].trim()) return;
    const ids = sectionColumns.map((i) => row[i]?.trim() || "");
    if (identities && ids.some((id, i) => id !== identities[i]))
      throw Error("Provide cells from one section per file.");
    identities = ids;
    const values = columns.map((i) => (row[i]?.trim() ? Number(row[i]) : NaN));
    const [x, y, ...signals] = values;
    if (
      !values.every(Number.isFinite) ||
      x < 0 ||
      y < 0 ||
      x > Number.MAX_SAFE_INTEGER - side ||
      y > Number.MAX_SAFE_INTEGER - side
    )
      throw Error(
        "Check the coordinates and measurements on CSV row " + (line + 1) + ".",
      );
    const z = signals.map((v, j) => (v - model.mean[j]) / model.scale[j]);
    let group = 0,
      dist = Infinity;
    for (let i = 0; i < k; i++) {
      const d = model.centers[i].reduce((s, c, j) => s + (z[j] - c) ** 2, 0);
      if (d < dist) {
        group = i;
        dist = d;
      }
    }
    if (!Number.isFinite(dist))
      throw Error(
        "Marker intensity exceeds the numeric range on row " + (line + 1) + ".",
      );
    const simpleGroup = signals.reduce(
      (bits, value, j) => bits + (value > model.median[j] ? 2 ** j : 0),
      0,
    );
    whole[group]++;
    simpleWhole[simpleGroup]++;
    totalCells++;
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    const tx = Math.floor(x / side),
      ty = Math.floor(y / side),
      key = tx + "," + ty;
    if (!tiles.has(key))
      tiles.set(key, {
        x: tx * side,
        y: ty * side,
        h: Array(k).fill(0),
        simple: Array(k).fill(0),
      });
    tiles.get(key).h[group]++;
    tiles.get(key).simple[simpleGroup]++;
    const sx = Math.floor(x / sub),
      sy = Math.floor(y / sub),
      pixel = sx + "," + sy;
    if (!density.has(pixel)) density.set(pixel, [sx, sy, 0]);
    density.get(pixel)[2]++;
    return undefined;
  });
  const eligible = [...tiles.values()]
    .filter(
      (f) =>
        sum(f.h) >= 32 &&
        f.x + side <= Math.floor(maxX) + 1 &&
        f.y + side <= Math.floor(maxY) + 1,
    )
    .sort((a, b) => a.x - b.x || a.y - b.y);
  if (!eligible.length)
    throw Error(
      "No complete 512-pixel field contains 32 cells within this section.",
    );
  const strategies = {
    match: [eligible.map((f) => f.h), whole],
    threshold: [eligible.map((f) => f.simple), simpleWhole],
  };
  const section = {
    totalCells,
    fields: eligible.map((f) => [f.x, f.y, sum(f.h)]),
    sparse: [...density.values()],
    budgets: {},
  };
  for (const budget of [1, 2, 4, 8].filter((n) => n <= eligible.length)) {
    section.budgets[budget] = {};
    for (const [method, [hist, target]] of Object.entries(strategies)) {
      const indices = choose(hist, target, budget);
      section.budgets[budget][method] = {
        indices,
        cells: indices.reduce((s, i) => s + section.fields[i][2], 0),
      };
    }
  }
  return section;
}
self.onmessage = async ({ data: file }) => {
  try {
    self.postMessage({ section: plan(await file.text()) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
