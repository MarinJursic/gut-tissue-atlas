"""Predict local profile counts in held-out serial sections of a single duodenum."""
import json
from hashlib import sha256
from pathlib import Path
import numpy as np
import pandas as pd
from scipy.ndimage import convolve
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from fetch import fetch, DIGEST

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data"
N, BIN, TRAIN, DISPLAY = 128, 192, 12, 6000
KERNEL = np.ones((3, 3)) / 8
KERNEL[1, 1] = 0


def inputs(grids, anchor):
    # anchor is a zero-based observed section. No target grid participates.
    last = grids[anchor].astype(float)
    ring = convolve(last, KERNEL, mode="constant")
    older = grids[anchor-1].astype(float)
    return np.stack([last, ring, older, convolve(older, KERNEL, mode="constant")], axis=-1)


def model_dataset(grids, horizon):
    xs, ys = [], []
    for anchor in range(1, TRAIN-horizon):
        mask = grids[:anchor+1].mean(axis=0) >= 1
        xs.append(inputs(grids, anchor)[mask])
        ys.append(grids[anchor+horizon][mask])
    return np.concatenate(xs), np.concatenate(ys)


def experiment(grids):
    # Restrict scoring to tissue supported by training, including holes in test tissue.
    mask = grids[:TRAIN].mean(axis=0) >= 1
    baseline = grids[TRAIN-1].astype(float)
    test_x = inputs(grids, TRAIN-1)
    predictions, rows = [], []
    for horizon in range(1, 5):
        x, y = model_dataset(grids, horizon)
        model = make_pipeline(StandardScaler(), Ridge(alpha=1.0))
        model.fit(x, y)
        standardizer, regression = model.steps[0][1], model.steps[1][1]
        normalized = standardizer.transform(test_x.reshape(-1, 4))
        fitted = (normalized * regression.coef_).sum(axis=1) + regression.intercept_
        if not np.isfinite(fitted).all():
            raise ValueError("Non-finite model prediction")
        pred = np.maximum(0, fitted).reshape(N, N)
        # The published compact grid is the exact prediction used in reported metrics.
        pred = np.round(pred, 2).astype('<f4')
        truth = grids[TRAIN+horizon-1].astype(float)
        rows.append(dict(section=TRAIN+horizon, horizon=horizon, trainingExamples=len(y),
                         baseline=float(np.abs(baseline-truth)[mask].mean()),
                         model=float(np.abs(pred-truth)[mask].mean())))
        predictions.append(pred)
    return mask, np.array(predictions), rows


def build():
    source = fetch()
    frame = pd.read_csv(source)
    if list(frame.columns) != ["raw_x", "raw_y", "x", "y", "layer"] or frame.isna().any().any():
        raise ValueError("Unexpected coordinate schema")
    grids, sections, samples = [], [], []
    record = np.dtype([('x', '<u4'), ('y', '<u4'), ('row', '<u4')])
    for section in range(1, 17):
        part = frame.loc[frame.layer == f"S{section}"]
        xy = part[["x", "y"]].to_numpy()
        if not ((xy >= 0) & (xy < N * BIN)).all():
            raise ValueError("Source coordinate outside the declared field")
        ij = (xy / BIN).astype(int)
        counts = np.bincount(ij[:, 1]*N+ij[:, 0], minlength=N*N).reshape(N, N)
        assert counts.max() < 65535
        grids.append(counts.astype('<u2'))
        selected = np.sort(np.random.default_rng(20261208+section).choice(len(part), DISPLAY, replace=False))
        points = np.empty(DISPLAY, dtype=record)
        # Quantize downward to 1/16 registration pixel, preserving every bin assignment.
        points['x'], points['y'] = np.floor(xy[selected].T * 16).astype(np.uint32)
        points['row'] = part.index.to_numpy()[selected]+1  # 1-based data row, excluding header
        samples.append(points)
        sections.append(dict(section=section, z=(section-1)*5, profiles=len(part)))
    grids = np.stack(grids)
    assert int(grids.sum()) == len(frame)
    mask, pred, scores = experiment(grids)
    base_mae, model_mae = [float(np.mean([r[key] for r in scores])) for key in ('baseline', 'model')]
    OUT.mkdir(parents=True, exist_ok=True)
    data = {"profiles.bin": np.concatenate(samples), "counts.bin": grids,
            "predictions.bin": pred, "mask.bin": mask.astype('u1')}
    hashes = {}
    for filename, values in data.items():
        raw = values.tobytes()
        (OUT/filename).write_bytes(raw)
        hashes[filename] = sha256(raw).hexdigest()
    stats = dict(sourceSha256=DIGEST, specimen="B014-H-a1", donors=1, specimens=1,
                 total=len(frame), displayPerSection=DISPLAY, grid=N, bin=BIN,
                 spacingUm=5, sections=sections, trainEnd=TRAIN, maskBins=int(mask.sum()),
                 testBins=int(mask.sum())*4, baseline=base_mae, model=model_mae,
                 changePercent=(1-model_mae/base_mae)*100, scores=scores,
                 scaleMax=int(np.ceil(np.quantile(grids[:TRAIN, mask], .99))),
                 hashes=hashes)
    (OUT/"study.json").write_text(json.dumps(stats, indent=2)+"\n")
    print(json.dumps({k:stats[k] for k in ('total','maskBins','baseline','model','changePercent','scores')}, indent=2))

if __name__ == "__main__":
    build()
