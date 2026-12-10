"""Build the offline B006 visual directly from the pinned Hickey source and atlas replay."""

import base64
import gzip
import json
from hashlib import sha256
from pathlib import Path

import numpy as np
import pandas as pd

atlas = Path(__file__).resolve().parents[1]
study = json.loads((atlas / "public/data/field-study.json").read_text())
raw = atlas / "work/markers/duodenum.csv"
with raw.open("rb") as stream:
    h = sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        h.update(chunk)
assert h.hexdigest() == study["sourceSha256"]
section = pd.read_csv(
    raw, usecols=["donor", "unique_region", "x", "y", "Cytokeratin", "Cell Type"]
)
section = section.loc[section.donor == "B006"]
assert section.unique_region.nunique() == 1
with gzip.open(atlas / "public/data/field-replay.json.gz") as stream:
    replay = json.load(stream)
reference = replay["donors"]["B006"]["evaluation"]
info = study["sections"]["B006"]
xy = section[["x", "y"]].to_numpy()
assert (
    np.isfinite(xy).all()
    and (xy == np.floor(xy)).all()
    and xy.min() >= 0
    and xy.max() < 65536
)
types = pd.Categorical(section["Cell Type"], categories=replay["labels"]).codes
assert min(types) >= 0 and np.array_equal(np.bincount(types), reference["whole"])
focus = types == replay["labels"].index("Enterocyte")
measure = section.Cytokeratin.to_numpy()
assert len(section) == info["totalCells"] == 56310 and np.isfinite(measure).all()


def enc(a):
    return base64.b64encode(a.tobytes()).decode("ascii")


out = {
    "xy": enc(xy.astype("<u2")),
    "intensity": enc(np.rint(np.clip((measure + 1) / 4, 0, 1) * 255).astype("uint8")),
    "typeBits": enc(np.packbits(focus, bitorder="little")),
    "total": len(section),
    "refCount": int(focus.sum()),
    "extent": (xy.max(axis=0).astype(int) + 1).tolist(),
    "fields": {},
}
primary = info["budgets"]["4"]["match"]["indices"]
assert primary == [131, 78, 39, 33]
nearest = min(
    (i for i in range(len(info["fields"])) if i not in primary),
    key=lambda i: (abs(info["fields"][i][2] - info["fields"][131][2]), i),
)
assert nearest == 56
for name, i in zip(("1", "2", "3", "A", "B"), (*primary[1:], primary[0], nearest)):
    x, y, n = info["fields"][i]
    mask = (
        (xy[:, 0] >= x) & (xy[:, 0] < x + 512) & (xy[:, 1] >= y) & (xy[:, 1] < y + 512)
    )
    assert mask.sum() == n and np.array_equal(
        np.bincount(types[mask], minlength=25), reference["counts"][i]
    )
    out["fields"][name] = [x, y, n, int(focus[mask].sum())]
for key in ("A", "B"):
    picked = [out["fields"][k] for k in ("1", "2", "3", key)]
    print(
        key,
        "enterocytes",
        sum(f[3] for f in picked),
        "cells",
        sum(f[2] for f in picked),
    )
print("whole", int(focus.sum()), len(section))
(atlas / "public/data/field-lens.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
