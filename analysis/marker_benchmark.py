"""Nested leave-one-donor-out prediction of one masked CODEX protein measurement."""

from collections import defaultdict
import json

import numpy as np
import pandas as pd
from scipy.linalg.blas import dgemm, dgemv
from scipy.optimize import minimize
from scipy.spatial import cKDTree
from threadpoolctl import threadpool_limits

from marker_source import CORE, DATA, DONORS, MARKERS, MAX_K, TARGET, file_hash

PENALTIES = (0.001, 0.01, 0.1)
MODELS = {
    "linearCell": ("linear", "cell"),
    "linearSpatial": ("linear", "spatial"),
    "cell": ("additive", "cell"),
    "spatial": ("additive", "spatial"),
    "shuffled": ("additive", "shuffled"),
}
PREDICTORS = [
    "median",
    *MODELS,
    "matchedCell",
    "matchedSpatial",
    "robustCell",
    "robustSpatial",
]
COLUMNS = ["source_id", "x", "y", "measured", *PREDICTORS]


def neighbors(xy, ids, core, k):
    """Include every radius tie before breaking ties by source ID and excluding self."""
    tree = cKDTree(xy)
    radius = tree.query(xy[core], k=k + 1)[0][:, -1]
    nearby = tree.query_ball_point(xy[core], np.nextafter(radius, np.inf))
    out = []
    for i, candidates in zip(core, nearby):
        js = np.asarray(candidates)
        js = js[js != i]
        order = np.lexsort((ids[js], np.square(xy[js] - xy[i]).sum(axis=1)))
        out.append(js[order[:k]])
    return np.stack(out)


def prepare(table):
    designs = defaultdict(list)
    metadata, targets = [], []
    for donor in DONORS:
        frame = table[table.donor == donor].sort_values("source_id")
        core = np.flatnonzero(frame.core.to_numpy())
        if len(core) != CORE:
            raise ValueError(f"Incorrect patch size for {donor}")
        xy = frame[["x", "y"]].to_numpy()
        ids = frame.source_id.to_numpy()
        x = frame[MARKERS].to_numpy(dtype=float)
        indices = neighbors(xy, ids, core, MAX_K)
        targets.append(frame[TARGET].to_numpy()[core])
        metadata.append(np.column_stack((ids[core], xy[core])))
        designs["cell", 0].append(x[core])
        shuffle = np.random.default_rng(20261208 + int(donor[1:])).permutation(CORE)
        for k in (8, MAX_K):
            context = x[indices[:, :k]].mean(axis=1)
            designs["spatial", k].append(np.column_stack((x[core], context)))
            designs["shuffled", k].append(np.column_stack((x[core], context[shuffle])))
    return designs, targets, metadata


def basis(x, knots):
    if knots is None:
        return x
    return np.concatenate([x, *(np.maximum(x - knot, 0) for knot in knots)], axis=1)


class RidgePath:
    """One eigendecomposition gives the entire penalty path in a centered basis."""

    def __init__(self, x, y, kind):
        self.knots = np.quantile(x, [0.5, 0.9], axis=0) if kind == "additive" else None
        phi = basis(x, self.knots)
        self.mean = phi.mean(axis=0)
        self.scale = phi.std(axis=0)
        self.scale[self.scale < 1e-12] = 1.0
        z = (phi - self.mean) / self.scale
        gram = dgemm(1 / len(y), z, z, trans_a=True)
        self.intercept = float(np.mean(y))
        rhs = dgemv(1 / len(y), z, y - self.intercept, trans=True)
        self.eigen, vectors = np.linalg.eigh(gram)
        self.weights = dgemm(
            1,
            vectors,
            dgemv(1, vectors, rhs, trans=True)[:, None]
            / (self.eigen[:, None] + PENALTIES),
        )
        # First-order optimality independently checks the spectral solution.
        if not np.allclose(
            dgemm(1, gram, self.weights) + self.weights * PENALTIES,
            rhs[:, None],
            atol=1e-9,
            rtol=1e-8,
        ):
            raise ArithmeticError("Ridge stationarity condition failed")

    def predict(self, x):
        z = (basis(x, self.knots) - self.mean) / self.scale
        return dgemm(1, z, self.weights) + self.intercept

    def effective_df(self, penalty):
        return 1 + np.sum(self.eigen / (self.eigen + penalty))


def smooth_loss(params, z, y, delta=0.05, penalty=0.01):
    weights = params[1:]
    residual = dgemv(1, z, weights) + params[0] - y
    length = np.hypot(residual, delta)
    value = np.mean(length - delta) + penalty * np.dot(weights, weights) / 2
    influence = residual / length
    grad = np.r_[
        influence.mean(),
        dgemv(1 / len(y), z, influence, trans=True) + penalty * weights,
    ]
    return value, grad


def robust_prediction(x, y, test):
    knots = np.quantile(x, [0.5, 0.9], axis=0)
    phi = basis(x, knots)
    center, scale = phi.mean(axis=0), phi.std(axis=0)
    scale[scale < 1e-12] = 1
    z = np.asfortranarray((phi - center) / scale)
    initial = np.r_[np.median(y), np.zeros(z.shape[1])]
    opt = minimize(
        smooth_loss,
        initial,
        args=(z, y),
        jac=True,
        method="L-BFGS-B",
        options=dict(maxiter=1200, ftol=1e-13, gtol=1e-7),
    )
    if not opt.success or np.max(np.abs(opt.jac)) > 1e-5:
        raise ArithmeticError("Robust ridge failed its convergence check")
    return dgemv(1, (basis(test, knots) - center) / scale, opt.x[1:]) + opt.x[0]


def tune_and_fit(designs, targets, outer):
    train = tuple(i for i in range(len(targets)) if i != outer)
    truth_train = np.concatenate([targets[i] for i in train])
    predictions = {"median": np.full(CORE, np.median(truth_train))}
    tuning = {}
    for name, (kind, mode) in MODELS.items():
        candidates = []
        for k in (0,) if mode == "cell" else (8, MAX_K):
            xs = designs[mode, k]
            losses = []
            for inner in train:
                fit = [i for i in train if i != inner]
                path = RidgePath(
                    np.concatenate([xs[i] for i in fit]),
                    np.concatenate([targets[i] for i in fit]),
                    kind,
                )
                losses.append(
                    np.abs(path.predict(xs[inner]) - targets[inner][:, None]).mean(
                        axis=0
                    )
                )
            for penalty, score in zip(PENALTIES, np.mean(losses, axis=0)):
                candidates.append((float(score), k, penalty))
        _, k, penalty = min(candidates)
        xs = designs[mode, k]
        model = RidgePath(np.concatenate([xs[i] for i in train]), truth_train, kind)
        predictions[name] = model.predict(xs[outer])[:, PENALTIES.index(penalty)]
        tuning[name] = dict(
            k=k,
            penalty=penalty,
            effectiveDf=round(model.effective_df(penalty), 4),
            innerMae=[dict(k=j, penalty=p, mae=round(v, 6)) for v, j, p in candidates],
        )
    # Exploratory loss sensitivity, specified after inspecting the primary benchmark.
    for name, key in [("robustCell", ("cell", 0)), ("robustSpatial", ("spatial", 8))]:
        xs = designs[key]
        fit_x = np.concatenate([xs[i] for i in train])
        reference = RidgePath(fit_x, truth_train, "additive")
        predictions[name.replace("robust", "matched")] = reference.predict(xs[outer])[
            :, PENALTIES.index(0.01)
        ]
        predictions[name] = robust_prediction(fit_x, truth_train, xs[outer])
    return (
        predictions,
        tuning,
        float(np.quantile(truth_train, 0.9)),
        np.quantile(truth_train, [0.01, 0.99]),
    )


def summarize(rows, threshold):
    y = rows[:, COLUMNS.index("measured")].astype(float)
    maes = {
        key: float(np.mean(np.abs(rows[:, COLUMNS.index(key)] - y)))
        for key in PREDICTORS
    }
    high = y >= threshold
    strata = {}
    for name, mask in [("high", high), ("other", ~high)]:
        strata[name] = dict(
            n=int(mask.sum()),
            **{
                m: (
                    float(np.abs(rows[mask, COLUMNS.index(m)] - y[mask]).mean())
                    if mask.any()
                    else None
                )
                for m in ("cell", "spatial")
            },
        )
    return maes, strata


def rounded(obj):
    if isinstance(obj, dict):
        return {key: rounded(value) for key, value in obj.items()}
    if isinstance(obj, list):
        return [rounded(value) for value in obj]
    return round(float(obj), 7) if isinstance(obj, (float, np.floating)) else obj


def run():
    path = DATA / "marker-patches.csv.gz"
    designs, targets, metadata = prepare(pd.read_csv(path))
    folds, records = [], []
    for i, donor in enumerate(DONORS):
        preds, tune, threshold, scale = tune_and_fit(designs, targets, i)
        block = np.column_stack(
            [metadata[i], targets[i], *(preds[m] for m in PREDICTORS)]
        ).astype("<f4")
        maes, strata = summarize(block, threshold)
        folds.append(
            dict(
                donor=donor,
                n=CORE,
                mae=maes,
                subgroups=strata,
                highThreshold=threshold,
                displayLimits=scale.tolist(),
                tuning=tune,
            )
        )
        records.append(block)
        print(donor, rounded(maes), flush=True)
    scores = {m: np.mean([f["mae"][m] for f in folds]) for m in PREDICTORS}
    gains = np.array([f["mae"]["cell"] - f["mae"]["spatial"] for f in folds])
    loo = [(gains.sum() - v) / (len(gains) - 1) for v in gains]
    result = DATA / "marker-predictions.bin"
    np.concatenate(records).tofile(result)
    report = dict(
        target=TARGET,
        markers=MARKERS,
        units="published tissue-normalized fluorescence (z)",
        donors=DONORS,
        corePerDonor=CORE,
        supportRows=len(pd.read_csv(path)),
        columns=COLUMNS,
        sourceSha256=file_hash(path),
        predictionSha256=file_hash(result),
        folds=folds,
        macroMae=scores,
        pairedGain=gains.mean(),
        percentGain=100 * gains.mean() / scores["cell"],
        donorsImproved=int(sum(gains > 0)),
        leaveOneDonorScoreOutRange=[min(loo), max(loo)],
    )
    (DATA / "marker-study.json").write_text(
        json.dumps(rounded(report), indent=2, allow_nan=False) + "\n"
    )
    print("Donor means", rounded(scores))


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        run()
