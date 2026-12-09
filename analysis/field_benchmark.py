"""Rebuild donor-held-out field plans and score them against withheld author labels."""

import argparse
import base64
import gzip
import json

import numpy as np
import pandas as pd
from PIL import Image, ImageDraw
from scipy.spatial.distance import cdist
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from field_planner import (
    BUDGETS,
    DATA,
    METHODS,
    MIN_CELLS,
    ROOT,
    SCOUT,
    SIDE,
    SUB,
    distribution_error,
    field_table,
    select_fields,
)
from marker_source import DONORS, RANGE_SHA, source_file

SEED, TRIALS = 1709, 2000
STUDY = DATA / "field-study.json"
REPLAY = DATA / "field-replay.json.gz"


def encoded(obj):
    return json.dumps(obj, separators=(",", ":"), allow_nan=False).encode()


def fit(parts):
    x = np.concatenate(parts)
    scaler = StandardScaler().fit(x)
    z = scaler.transform(x)
    model = KMeans(n_clusters=8, random_state=SEED, n_init=8).fit(z)
    # Check the BLAS fit against independently accumulated Euclidean distances.
    squared = cdist(z, model.cluster_centers_, "sqeuclidean")
    if not np.isfinite(squared).all() or not np.isclose(
        squared.min(axis=1).sum(), model.inertia_
    ):
        raise ValueError("Nonfinite or inconsistent scout clustering fit")

    return {
        "scoutMarkers": SCOUT,
        "median": np.median(x, axis=0).tolist(),
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
        "centers": model.cluster_centers_.tolist(),
    }


def label_counts(frame, xy, labels):
    codes = pd.Categorical(frame["Cell Type"], categories=labels).codes.astype(int)
    tiles = frame[["x", "y"]].to_numpy(dtype=int) // SIDE
    lookup = {tuple(point // SIDE): i for i, point in enumerate(xy)}
    idx = np.fromiter((lookup.get(tuple(t), -1) for t in tiles), int, count=len(tiles))
    mask = idx >= 0
    values = np.bincount(
        idx[mask] * len(labels) + codes[mask], minlength=len(xy) * len(labels)
    )
    return {
        "counts": values.reshape(-1, len(labels)).tolist(),
        "whole": np.bincount(codes, minlength=len(labels)).tolist(),
    }


def pack_density(raw):
    x, y, v = raw.T
    grid = np.zeros((y.max() + 1, x.max() + 1), dtype=np.uint8)
    if v.max() > 255:
        raise ValueError("Density exceeds the stored byte range.")
    grid[y, x] = v
    return {
        "width": grid.shape[1],
        "height": grid.shape[0],
        "pixels": base64.b64encode(grid.tobytes()).decode(),
    }


def prepare():
    frame = pd.read_csv(
        source_file(),
        usecols=[
            "Unnamed: 0",
            "donor",
            "unique_region",
            "Tissue_location",
            "x",
            "y",
            *SCOUT,
            "Cell Type",
        ],
    )
    assert set(frame.donor) == set(DONORS) and set(frame.Tissue_location) == {
        "Duodenum"
    }
    assert (
        len(frame) == 377540
        and not frame.isna().any().any()
        and not frame["Unnamed: 0"].duplicated().any()
    )
    groups = {d: g.sort_values("Unnamed: 0") for d, g in frame.groupby("donor")}
    assert all(g.unique_region.nunique() == 1 for g in groups.values())
    example = groups["B006"]
    window = example.x.between(3072, 5119) & example.y.between(3584, 5631)
    (ROOT / "examples").mkdir(exist_ok=True)
    example.loc[window, ["x", "y", *SCOUT]].to_csv(
        ROOT / "examples" / "scout.csv", index=False, float_format="%.6f"
    )
    panels = {
        d: g.sample(n=min(4096, len(g)), random_state=SEED + int(d[1:]))[
            SCOUT
        ].to_numpy()
        for d, g in groups.items()
    }
    # Full-resolution coordinate reference for opening the example polygons in QuPath.
    xx, yy = example[["x", "y"]].to_numpy(dtype=int).T
    width, height = int(xx.max() + 1), int(yy.max() + 1)
    image = Image.new("P", (width, height))
    colors = (
        np.linspace([183, 183, 165], [137, 59, 35], 255)
        .round()
        .astype(int)
        .ravel()
        .tolist()
    )
    image.putpalette([246, 245, 241, *colors])
    pen = ImageDraw.Draw(image)
    shade = (
        1 + np.rint(254 * np.clip((example.Cytokeratin.to_numpy() + 1) / 4, 0, 1))
    ).astype(int)
    for x, y, tone in zip(xx, yy, shade):
        pen.ellipse((int(x) - 6, int(y) - 6, int(x) + 6, int(y) + 6), fill=int(tone))
    image.save(ROOT / "outputs" / "B006-scout.png", optimize=True)
    labels = sorted(frame["Cell Type"].unique())
    replay = {"labels": labels, "donors": {}}
    density = {}
    for d, g in groups.items():
        model = fit([panels[other] for other in DONORS if other != d])
        table = field_table(g[["x", "y", *SCOUT]], model)
        density[d] = pack_density(table.pop("map"))
        replay["donors"][d] = {
            "planner": {
                k: v.tolist() if isinstance(v, np.ndarray) else v
                for k, v in table.items()
            },
            "evaluation": label_counts(g, table["xy"], labels),
        }
    (DATA / "field-model.json").write_bytes(encoded(fit(list(panels.values()))) + b"\n")
    REPLAY.write_bytes(gzip.compress(encoded(replay), mtime=0))
    return replay, density


def evaluate(replay, density):
    sections = {}
    for d, entry in replay["donors"].items():
        table = {k: np.asarray(v) for k, v in entry["planner"].items()}
        truth = np.array(entry["evaluation"]["counts"])
        whole = np.array(entry["evaluation"]["whole"])
        sizes = table["hist"].sum(axis=1)
        assert np.array_equal(truth.sum(axis=1), sizes)
        assert whole.sum() == table["whole"].sum()
        assert len(np.unique(table["xy"], axis=0)) == len(sizes)
        section = {
            "totalCells": int(whole.sum()),
            "fields": np.column_stack((table["xy"], sizes)).tolist(),
            "density": density[d],
            "budgets": {},
        }
        for budget in BUDGETS:
            rng = np.random.default_rng(SEED + int(d[1:]) * 100 + budget)
            keys = rng.random((TRIALS, len(sizes)))
            random = np.argpartition(keys, budget - 1, axis=1)[:, :budget]
            errors = 100 * distribution_error(truth[random].sum(axis=1), whole)
            scores = {
                "random": {
                    "mean": round(float(errors.mean()), 6),
                    "mcSE": round(float(errors.std(ddof=1) / np.sqrt(TRIALS)), 6),
                    "p10": round(float(np.quantile(errors, 0.1)), 6),
                    "p90": round(float(np.quantile(errors, 0.9)), 6),
                }
            }
            for method in METHODS:
                ids = select_fields(table, budget, method)
                assert len(set(ids)) == budget
                s = truth[ids].sum(axis=0)
                delta = s / s.sum() - whole / whole.sum()
                j = int(np.abs(delta).argmax())
                scores[method] = {
                    "indices": ids,
                    "cells": int(s.sum()),
                    "error": round(float(100 * distribution_error(s, whole)), 6),
                    "largestGap": {
                        "label": replay["labels"][j],
                        "selectedPct": round(100 * s[j] / s.sum(), 3),
                        "sectionPct": round(100 * whole[j] / whole.sum(), 3),
                    },
                }
            section["budgets"][str(budget)] = scores
        sections[d] = section
    summary = {}
    for b in BUDGETS:
        rows = [s["budgets"][str(b)] for s in sections.values()]
        avg = {m: float(np.mean([r[m]["error"] for r in rows])) for m in METHODS}
        random = np.array([r["random"]["mean"] for r in rows])
        gains = random - np.array([r["match"]["error"] for r in rows])
        loo = (gains.sum() - gains) / (len(gains) - 1)
        summary[str(b)] = {
            **{m: round(v, 5) for m, v in avg.items()},
            "random": round(float(random.mean()), 5),
            "wins": int((gains > 0).sum()),
            "gainRange": np.round([loo.min(), loo.max()], 5).tolist(),
        }
    return {
        "version": 1,
        "sourceSha256": RANGE_SHA,
        "side": SIDE,
        "densitySide": SUB,
        "minCells": MIN_CELLS,
        "trials": TRIALS,
        "labels": replay["labels"],
        "summary": summary,
        "sections": sections,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--verify",
        action="store_true",
        help="Replay every decision and score using compact field counts",
    )
    args = parser.parse_args()
    with threadpool_limits(limits=1):
        if args.verify:
            previous = json.loads(STUDY.read_text())
            replay = json.loads(gzip.decompress(REPLAY.read_bytes()))
            study = evaluate(
                replay, {d: s["density"] for d, s in previous["sections"].items()}
            )
            assert study == previous
            for s in study["sections"].values():
                grid = base64.b64decode(s["density"]["pixels"])
                assert (
                    len(grid) == s["density"]["width"] * s["density"]["height"]
                    and sum(grid) == s["totalCells"]
                )
        else:
            replay, density = prepare()
            study = evaluate(replay, density)
            STUDY.write_bytes(encoded(study) + b"\n")
    print("Donor-balanced errors:", study["summary"])
    for donor, s in study["sections"].items():
        row = s["budgets"]["4"]
        print(
            donor,
            len(s["fields"]),
            row["match"]["error"],
            row["random"]["mean"],
            row["s2"]["error"],
            row["match"]["largestGap"],
        )


if __name__ == "__main__":
    main()
