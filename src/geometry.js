export const tones = [
  [205, 207, 196],
  [214, 154, 114],
  [171, 78, 48],
  [86, 40, 33],
];
export function palette(t) {
  const pos = Math.min(1, Math.max(0, t)) * 3;
  const i = Math.min(2, Math.floor(pos));
  return tones[i].map((v, k) =>
    Math.round(v + (tones[i + 1][k] - v) * (pos - i)),
  );
}
export const binOf = (x, y, study) =>
  Math.floor(y / study.bin) * study.grid + Math.floor(x / study.bin);
export const sid = (n) => "S" + String(n).padStart(2, "0");
export const fmt = (n) => n.toLocaleString("en-US");
