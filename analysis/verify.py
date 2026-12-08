"""Check holdout isolation and all displayed source rows against the pinned source."""
import json
import numpy as np
import pandas as pd
from rebuild import OUT, N, TRAIN, DISPLAY, experiment
from fetch import fetch

s = json.loads((OUT/"study.json").read_text())
counts = np.fromfile(OUT/"counts.bin", dtype="<u2").reshape(16,N,N)
expected = np.fromfile(OUT/"predictions.bin", dtype="<f4").reshape(4,N,N)
perturbed = counts.copy()
perturbed[TRAIN:] = 0  # Test intervention only. Never exported.
mask, result, _ = experiment(perturbed)
np.testing.assert_array_equal(result, expected)
np.testing.assert_array_equal(mask, np.fromfile(OUT/"mask.bin", dtype="u1").reshape(N,N))
pts = np.fromfile(OUT/"profiles.bin", dtype="<u4").reshape(-1,3)
frame = pd.read_csv(fetch()).iloc[pts[:,2]-1]
np.testing.assert_array_equal(pts[:,:2], np.floor(frame[["x","y"]].to_numpy()*16))
np.testing.assert_array_equal(frame.layer, np.repeat([f"S{i}" for i in range(1,17)], DISPLAY))
print(f"Verified {len(pts):,} source rows and invariance to changing all held-out counts.")
