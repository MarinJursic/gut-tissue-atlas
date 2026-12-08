"""Fixed-ridge ablation on the original packed section grids."""

import json
import numpy as np
from scipy.linalg.blas import dgemv
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from rebuild import N, TRAIN, OUT, inputs, model_dataset


def main():
    counts = np.fromfile(OUT / "counts.bin", dtype="<u2").reshape(-1, N, N)
    mask = counts[:TRAIN].mean(axis=0) >= 1
    test = inputs(counts, TRAIN - 1)[mask][:, [0, 2]]
    rows = []
    for h in range(1, 5):
        x, y = model_dataset(counts, h)
        model = make_pipeline(StandardScaler(), Ridge(alpha=1)).fit(x[:, [0, 2]], y)
        scaler, fit = model.steps[0][1], model.steps[1][1]
        forecast = dgemv(1, scaler.transform(test), fit.coef_) + fit.intercept_
        pred = np.round(np.maximum(0, forecast), 2).astype("<f4")
        rows.append(
            float(np.abs(pred.astype(float) - counts[TRAIN + h - 1][mask]).mean())
        )
    with_context = json.loads((OUT / "study.json").read_text())["model"]
    report = {
        "sameBinMaeByHorizon": rows,
        "sameBinMae": float(np.mean(rows)),
        "spatialMae": with_context,
        "reductionPercent": float(100 * (1 - with_context / np.mean(rows))),
    }
    print(json.dumps(report, indent=2))
    (OUT / "packing-ablation.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
