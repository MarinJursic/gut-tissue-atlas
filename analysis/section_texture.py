"""Bake display-only section relief from the checksum-verified Space-map centroids."""
from pathlib import Path
import numpy as np
import pandas as pd
from PIL import Image
from scipy.ndimage import gaussian_filter
from fetch import fetch

OUT = Path(__file__).resolve().parents[1] / "public" / "data" / "sections.webp"
# Each tile spans [3072, 18432) × [3072, 23040) registration pixels.
ORIGIN, BIN, WIDTH, HEIGHT = 3072, 24, 640, 832


def build():
    frame = pd.read_csv(fetch(), usecols=["x", "y", "layer"])
    atlas = Image.new("LA", (WIDTH * 4, HEIGHT * 4))
    total = 0
    for i in range(16):
        xy = frame.loc[frame.layer == f"S{i + 1}", ["x", "y"]].to_numpy()
        x, y = np.floor((xy - ORIGIN) / BIN).astype(int).T
        assert x.min() >= 0 and y.min() >= 0 and x.max() < WIDTH and y.max() < HEIGHT
        counts = np.bincount(y * WIDTH + x, minlength=HEIGHT * WIDTH).reshape(HEIGHT, WIDTH)
        total += counts.sum()
        fine = gaussian_filter(counts.astype(float), 0.8)
        surface = gaussian_filter(fine, 2.4)
        dy, dx = np.gradient(surface)
        # Oblique light emphasizes measured density gradients. Neither relief nor tint is a marker.
        light = 0.65 + 0.18 * np.tanh((dx + dy) * 2.0) - 0.17 * np.tanh((fine - 1.4) / 2)
        light += 0.14 * np.tanh((counts - fine) / 2)
        coverage = 1 - np.exp(-3.1 * (0.78 * fine + 0.22 * surface))
        tile = np.stack((light, coverage), axis=-1)
        tile = (np.rint(np.clip(tile, 0, 1) * 31) * (255 / 31)).round().astype("uint8")
        tile[tile[:, :, 1] == 0] = 0
        atlas.paste(Image.fromarray(tile), ((i % 4) * WIDTH, (i // 4) * HEIGHT))
    assert total == len(frame) == 3141469
    atlas.save(OUT, lossless=True, method=5)
    print(f"{total:,} profiles in 16 sections → {OUT.name}")


if __name__ == "__main__":
    build()
