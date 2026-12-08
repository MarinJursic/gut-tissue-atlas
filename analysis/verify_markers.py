"""Audit paper-to-package joins, outer-fold isolation and numerical estimators."""

import json
import numpy as np
import pandas as pd
from scipy.optimize import check_grad
from scipy.linalg import lstsq
from scipy.linalg.blas import dgemv
from threadpoolctl import threadpool_limits

from marker_benchmark import (
    COLUMNS,
    DATA,
    DONORS,
    MARKERS,
    PREDICTORS,
    TARGET,
    PENALTIES,
    RidgePath,
    basis,
    neighbors,
    prepare,
    smooth_loss,
    summarize,
    tune_and_fit,
)
from marker_source import file_hash


def check_math():
    # Deterministic numerical fixture, used only to compare solvers and derivatives.
    rng = np.random.default_rng(42)
    x, y = rng.normal(size=(90, 4)), rng.normal(size=90)
    for kind in ("linear", "additive"):
        fit = RidgePath(x, y, kind)
        z = (basis(x, fit.knots) - fit.mean) / fit.scale
        for i, penalty in enumerate(PENALTIES):
            augmented = np.vstack([z, np.sqrt(len(y) * penalty) * np.eye(z.shape[1])])
            rhs = np.r_[y - y.mean(), np.zeros(z.shape[1])]
            coef = lstsq(augmented, rhs, lapack_driver="gelsd")[0]
            np.testing.assert_allclose(
                fit.predict(x)[:, i], dgemv(1, z, coef) + y.mean(), atol=1e-10
            )
    p = rng.normal(size=x.shape[1] + 1)
    error = check_grad(
        lambda u: smooth_loss(u, x, y)[0], lambda u: smooth_loss(u, x, y)[1], p
    )
    assert error < 1e-6, error
    xy = np.array([[0, 0], [0, 0], [-1, 0], [1, 0], [0, 1]], dtype=float)
    ids = np.array([4, 3, 7, 5, 6])
    np.testing.assert_array_equal(neighbors(xy, ids, [0], 3), [[1, 3, 4]])


def audit():
    check_math()
    s = json.loads((DATA / "marker-study.json").read_text())
    source = DATA / "marker-patches.csv.gz"
    packed = DATA / "marker-predictions.bin"
    assert s["sourceSha256"] == file_hash(source) and s[
        "predictionSha256"
    ] == file_hash(packed)
    frame = pd.read_csv(source)
    assert frame.source_id.is_unique and len(frame) == s["supportRows"]
    assert s["markers"] == MARKERS and TARGET not in MARKERS
    grid, y, meta = prepare(frame)
    scored = np.fromfile(packed, dtype="<f4").reshape(len(DONORS), -1, len(COLUMNS))
    # Alter every target in the table: covariates and graph summaries must be identical.
    corrupted = frame.copy()
    corrupted[TARGET] = np.arange(len(frame)) + 9999
    other_grid, _, _ = prepare(corrupted)
    for key in grid:
        np.testing.assert_array_equal(grid[key], other_grid[key])
    for i, fold in enumerate(s["folds"]):
        donor = fold["donor"]
        assert donor == DONORS[i]
        block = scored[i]
        np.testing.assert_array_equal(block[:, :3], meta[i])
        np.testing.assert_array_equal(block[:, 3], y[i].astype("<f4"))
        # Outer-label intervention checks tuning, transforms, thresholds and every prediction.
        changed = list(y)
        changed[i] = -9999 * np.ones_like(y[i])
        out, tune, cutoff, limits = tune_and_fit(grid, changed, i)
        np.testing.assert_allclose(
            [cutoff, *limits],
            [fold["highThreshold"], *fold["displayLimits"]],
            atol=1e-7,
        )
        for key in PREDICTORS:
            np.testing.assert_allclose(
                out[key], block[:, COLUMNS.index(key)], atol=2e-5, rtol=2e-5
            )
        for key in tune:
            assert tune[key]["k"] == fold["tuning"][key]["k"]
            assert tune[key]["penalty"] == fold["tuning"][key]["penalty"]
            np.testing.assert_allclose(
                tune[key]["effectiveDf"], fold["tuning"][key]["effectiveDf"], atol=1e-3
            )
            np.testing.assert_allclose(
                [v["mae"] for v in tune[key]["innerMae"]],
                [v["mae"] for v in fold["tuning"][key]["innerMae"]],
                atol=2e-6,
            )
        maes, strata = summarize(block, cutoff)
        for key, value in maes.items():
            np.testing.assert_allclose(value, fold["mae"][key], atol=1e-7)
        for group, values in strata.items():
            for key, value in values.items():
                np.testing.assert_allclose(
                    value, fold["subgroups"][group][key], atol=1e-7
                )
    print(
        f"Verified all {len(frame):,} source-subset rows, {scored.shape[0] * scored.shape[1]:,} scored cells, "
        "outer-target interventions, all ten model outputs and independent numerical checks."
    )


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        audit()
