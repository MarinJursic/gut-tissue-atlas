// Field A and B share three source-pixel squares. Annotation bits are evaluation labels.
export function fieldData(raw) {
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const xy = new Uint16Array(bytes(raw.xy).buffer),
    intensity = bytes(raw.intensity);
  const bits = bytes(raw.typeBits);
  const enterocyte = (i) => (bits[i >> 3] >> (i % 8)) & 1;
  const side = 512,
    fieldIds = {},
    plans = {};
  for (const [k, [x, y, n, e]] of Object.entries(raw.fields)) {
    const ids = [];
    for (let i = 0; i < raw.total; i++) {
      const dx = xy[2 * i] - x,
        dy = xy[2 * i + 1] - y;
      if (dx >= 0 && dx < side && dy >= 0 && dy < side) ids.push(i);
    }
    if (ids.length !== n || ids.filter(enterocyte).length !== e)
      throw new Error("Field counts disagree");
    fieldIds[k] = ids;
  }
  for (const f of ["A", "B"]) {
    const data = ["1", "2", "3", f].flatMap((k, q) =>
      fieldIds[k].map((i) => ({ i, q, k })),
    );
    data.sort((a, b) => enterocyte(b.i) - enterocyte(a.i) || a.i - b.i);
    plans[f] = {
      data,
      n: data.length,
      e: data.reduce((a, d) => a + enterocyte(d.i), 0),
    };
  }
  return { xy, intensity, enterocyte, side, fieldIds, plans };
}
