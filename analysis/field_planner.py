"""Plan representative fields from three scout proteins; export local pixel bounds."""

import argparse
import csv
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.special import expit
from scipy.spatial.distance import cdist

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data"
SCOUT = ["Cytokeratin", "CD45", "Vimentin"]
SIDE, SUB, MIN_CELLS = 512, 64, 32
METHODS = ["match", "spread", "s2", "threshold"]
BUDGETS = [1, 2, 4, 8]


def local_groups(frame, model):
    x = frame[SCOUT].to_numpy(dtype=float)
    z = (x - model["mean"]) / model["scale"]
    squared = cdist(z, model["centers"], metric="sqeuclidean")
    if not np.isfinite(squared).all():
        raise ValueError("Scout measurements exceed the supported numeric range.")
    return squared.argmin(axis=1)


def field_table(frame, model):
    if (
        frame.empty
        or not np.isfinite(frame[["x", "y", *SCOUT]].to_numpy(dtype=float)).all()
    ):
        raise ValueError("Provide finite x, y and scout intensities for each cell.")
    xy = frame[["x", "y"]].to_numpy(dtype=float)
    for name in ("section", "unique_region", "donor"):
        if name in frame and frame[name].nunique(dropna=False) > 1:
            raise ValueError("Provide cells from one section per file.")
    if xy.max() > 2**53 - SIDE:
        raise ValueError("Image coordinates exceed the supported numeric range.")
    if xy.min() < 0:
        raise ValueError("Use nonnegative tissue-local image pixel coordinates.")
    group = local_groups(frame, model)
    fine, inv = np.unique(np.floor(xy / SUB).astype(int), axis=0, return_inverse=True)
    k = len(model["centers"])
    nsub = np.bincount(inv * k + group, minlength=len(fine) * k).reshape(-1, k)
    tile, parent = np.unique(fine // (SIDE // SUB), axis=0, return_inverse=True)
    hist = np.zeros((len(tile), k), dtype=int)
    np.add.at(hist, parent, nsub)
    # Matched-complexity ablation: three above/below-median flags yield eight bins.
    flags = frame[SCOUT].to_numpy(dtype=float) > model["median"]
    code = flags[:, 0].astype(int) + 2 * flags[:, 1] + 4 * flags[:, 2]
    simple = np.bincount(parent[inv] * 8 + code, minlength=len(tile) * 8).reshape(-1, 8)
    occupancy = np.bincount(
        parent * k + nsub.argmax(axis=1), minlength=len(tile) * k
    ).reshape(-1, k)
    indices = np.flatnonzero(
        (hist.sum(axis=1) >= MIN_CELLS)
        & (((tile + 1) * SIDE <= np.floor(xy.max(axis=0)) + 1).all(axis=1))
    )
    if not len(indices):
        raise ValueError(
            "No complete 512-pixel field contains 32 cells within the supplied extent."
        )
    return {
        "xy": tile[indices] * SIDE,
        "hist": hist[indices],
        "occ": occupancy[indices],
        "whole": hist.sum(axis=0),
        "simpleHist": simple[indices],
        "simpleWhole": simple.sum(axis=0),
        "validSub": len(fine),
        "center": xy.mean(axis=0),
        "map": np.column_stack((fine, nsub.sum(axis=1))),
    }


def distribution_error(rows, target):
    return 0.5 * np.abs(
        rows / rows.sum(axis=-1, keepdims=True) - target / target.sum()
    ).sum(axis=-1)


def select_fields(table, budget, method):
    hist, xy = table["hist"], table["xy"]
    n = len(xy)
    if not 1 <= budget <= n:
        raise ValueError(f"Budget must be between 1 and {n}.")
    if method == "spread":
        distance = cdist(xy + SIDE / 2, xy + SIDE / 2, "sqeuclidean")
        selected = [
            int(cdist(xy + SIDE / 2, [table["center"]], "sqeuclidean").argmin())
        ]
        while len(selected) < budget:
            d = distance[:, selected].min(axis=1)
            d[selected] = -1
            selected.append(int(d.argmax()))
        return selected
    if method == "s2":
        occ = table["occ"]

        def score(v, size):
            valid = v.sum(axis=-1)
            balance = valid / (np.linalg.norm(v, axis=-1) * np.sqrt(v.shape[-1]))
            cover = np.sqrt(valid / (size * (SIDE // SUB) ** 2))
            return np.cbrt(balance * cover * expit(2 * valid / table["validSub"]))

        selected = []
        total = np.zeros(occ.shape[1], dtype=int)
        while len(selected) < budget:
            avail = np.setdiff1d(np.arange(n), selected)
            if budget - len(selected) == 1:
                choice = [
                    int(avail[score(total + occ[avail], len(selected) + 1).argmax()])
                ]
            else:
                i, j = np.triu_indices(len(avail), 1)
                best = score(
                    total + occ[avail[i]] + occ[avail[j]], len(selected) + 2
                ).argmax()
                choice = [int(avail[i[best]]), int(avail[j[best]])]
            selected.extend(choice)
            total += occ[choice].sum(axis=0)
        return selected
    if method not in ("match", "threshold"):
        raise ValueError("Unknown planning method")
    selected = []
    total = np.zeros(hist.shape[1], dtype=int)
    if method == "threshold":
        hist = table["simpleHist"]
    target = table["simpleWhole"] if method == "threshold" else table["whole"]
    while len(selected) < budget:
        loss = distribution_error(total + hist, target)
        loss[selected] = np.inf
        pick = int(loss.argmin())
        selected.append(pick)
        total += hist[pick]
    while True:
        best = distribution_error(total, target)
        swap = None
        for slot, old in enumerate(selected):
            loss = distribution_error(total - hist[old] + hist, target)
            loss[selected] = np.inf
            new = int(loss.argmin())
            if loss[new] < best - 1e-12:
                best = loss[new]
                swap = slot, old, new
        if swap is None:
            return selected
        slot, old, new = swap
        selected[slot] = new
        total += hist[new] - hist[old]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument(
        "--input", type=Path, help="One section, CSV with x,y,Cytokeratin,CD45,Vimentin"
    )
    source.add_argument("--donor", help="Use one of the packaged held-out sections")
    parser.add_argument("--budget", type=int, choices=BUDGETS, default=4)
    parser.add_argument("--method", choices=METHODS, default="match")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.input:
        if args.input.resolve() == args.out.resolve():
            parser.error("Choose an output path different from the input table.")
        sample = args.input.stem
        m = json.loads((DATA / "field-model.json").read_text())
        try:
            frame = pd.read_csv(
                args.input,
                usecols=lambda name: name
                in ["x", "y", *SCOUT, "section", "unique_region", "donor"],
            )
            table = field_table(frame, m)
        except (ValueError, KeyError) as error:
            parser.error(str(error))
        xy, counts = table["xy"], table["hist"].sum(axis=1)
        try:
            ids = select_fields(table, args.budget, args.method)
        except ValueError as error:
            parser.error(str(error))
        edition = "full-cohort scout model"
    else:
        study = json.loads((DATA / "field-study.json").read_text())
        if args.donor not in study["sections"]:
            parser.error("Available donors: " + ", ".join(study["sections"]))
        section = study["sections"][args.donor]
        xy = np.array(section["fields"])[:, :2]
        counts = np.array(section["fields"])[:, 2]
        ids = section["budgets"][str(args.budget)][args.method]["indices"]
        sample, edition = args.donor, "donor-held-out scout model"
    model_source = "https://doi.org/10.5061/dryad.pk0p2ngrf"
    source_name = "User-supplied scout table" if args.input else model_source
    if args.out.suffix.lower() == ".geojson":
        features = []
        for rank, idx in enumerate(ids, 1):
            x, y = map(int, xy[idx])
            ring = [[x, y], [x + SIDE, y], [x + SIDE, y + SIDE], [x, y + SIDE], [x, y]]
            features.append(
                {
                    "type": "Feature",
                    "geometry": {"type": "Polygon", "coordinates": [ring]},
                    "properties": {
                        "objectType": "annotation",
                        "name": f"Field {rank}",
                        "section": sample,
                        "method": args.method,
                        "model": edition,
                        "observed_cells": int(counts[idx]),
                        "source": source_name,
                        "model_source": model_source,
                        "units": "source image pixels",
                        "classification": {
                            "name": "Planned field",
                            "color": [151, 61, 37],
                        },
                    },
                }
            )
        args.out.write_text(
            json.dumps({"type": "FeatureCollection", "features": features}, indent=2)
            + "\n"
        )
    else:
        with args.out.open("w", newline="") as stream:
            writer = csv.writer(stream, lineterminator="\n")
            writer.writerow(
                [
                    "section",
                    "method",
                    "model",
                    "x_min_px",
                    "y_min_px",
                    "x_max_exclusive_px",
                    "y_max_exclusive_px",
                    "observed_cells",
                    "source",
                    "model_source",
                ]
            )
            for idx in ids:
                x, y = xy[idx]
                writer.writerow(
                    [
                        sample,
                        args.method,
                        edition,
                        x,
                        y,
                        x + SIDE,
                        y + SIDE,
                        counts[idx],
                        source_name,
                        model_source,
                    ]
                )
    print(f"Exported {len(ids)} nonoverlapping fields to {args.out}")


if __name__ == "__main__":
    main()
