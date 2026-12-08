"""Reproduce the compact duodenum marker cohort from the public Hickey archive."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest, sha256
from pathlib import Path
import tempfile
import subprocess

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "work" / "markers"
DATA = ROOT / "public" / "data"
URL = "https://zenodo.org/records/7311360/files/23_09_CODEX_HuBMAP_alldata_Dryad_merged.csv"
START, STOP = 606904462, 1026068986  # Half-open, aligned to complete CSV records.
RANGE_SHA = "b1dbdacfbbff7a0f07769f7eb443406c10734c81b61955b2e8e1964f1948e835"
HEADER_SHA = "b9fbae50c2a480fac338c67457b609a58aaedf81888518ddc89831c326098c80"
MARKERS = ["SOX9", "MUC1", "CD31", "CD49f", "CHGA", "CDX2", "CD3", "Vimentin", "CD45"]
TARGET = "MUC2"
DONORS = ["B004", "B005", "B006", "B008", "B009", "B010", "B011", "B012"]
CORE = 1800
MAX_K = 24


def download(start, stop):
    """Bound downloads even if the server ignores a Range request."""
    data = subprocess.check_output(
        [
            "curl",
            "-fsSL",
            "--retry",
            "4",
            "--max-time",
            "120",
            "--max-filesize",
            str(stop - start),
            "--range",
            f"{start}-{stop - 1}",
            URL,
        ]
    )
    if len(data) != stop - start:
        raise ValueError(f"Incomplete source range at {start}")
    return data


def file_hash(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def source_file():
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / "duodenum.csv"
    if path.exists() and file_hash(path) == RANGE_SHA:
        return path
    header = download(0, 2048).splitlines(keepends=True)[0]
    if sha256(header).hexdigest() != HEADER_SHA:
        raise ValueError("Source header changed")
    size = 4 * 1024 * 1024

    def chunk(start):
        return download(start, min(start + size, STOP))

    with tempfile.NamedTemporaryFile(dir=CACHE, delete=False) as out:
        temp = Path(out.name)
        try:
            out.write(header)
            with ThreadPoolExecutor(max_workers=4) as pool:
                for part in pool.map(chunk, range(START, STOP, size)):
                    out.write(part)
            out.flush()
            digest = file_hash(temp)
            print(
                "Source slice SHA-256",
                digest,
                "header",
                sha256(header).hexdigest(),
                flush=True,
            )
            if digest != RANGE_SHA:
                raise ValueError("Source slice changed")
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)
    return path


def select_patch(frame):
    # Choose the observed point nearest the coordinate-wise median, then a central core.
    xy = frame[["x", "y"]].to_numpy(dtype=float)
    ids = frame["source_id"].to_numpy()
    center = np.lexsort((ids, np.square(xy - np.median(xy, axis=0)).sum(axis=1)))[0]
    core = np.lexsort((ids, np.square(xy - xy[center]).sum(axis=1)))[:CORE]
    tree = cKDTree(xy)
    radius = tree.query(xy[core], k=MAX_K + 1)[0][:, -1]
    # Retain all boundary ties. Core neighbor sets remain identical to full-section sets.
    support = tree.query_ball_point(xy[core], np.nextafter(radius, np.inf))
    keep = np.unique(np.concatenate([core, *support]).astype(int))
    patch = frame.iloc[keep].copy()
    patch["core"] = np.isin(keep, core).astype(int)
    return patch.sort_values("source_id")


def main():
    frame = pd.read_csv(
        source_file(),
        usecols=[
            "Unnamed: 0",
            "Tissue_location",
            "unique_region",
            "donor",
            "x",
            "y",
            TARGET,
            *MARKERS,
        ],
    ).rename(columns={"Unnamed: 0": "source_id"})
    if set(frame.donor) != set(DONORS) or set(frame.Tissue_location) != {"Duodenum"}:
        raise ValueError("Unexpected source region or donors")
    if frame.source_id.duplicated().any() or frame.isna().any().any():
        raise ValueError("Missing or duplicate source measurements")
    patches = []
    for donor, group in frame.groupby("donor", sort=True):
        if group.unique_region.nunique() != 1:
            raise ValueError("Expected one duodenum region per donor")
        patch = select_patch(group)
        patches.append(patch)
        print(donor, "source", len(group), "retained", len(patch), flush=True)
    table = pd.concat(patches)[
        ["donor", "source_id", "x", "y", "core", TARGET, *MARKERS]
    ]
    # Quantize continuous assay values once. Both training and inspection use these numbers.
    table.to_csv(
        DATA / "marker-patches.csv.gz",
        index=False,
        float_format="%.6f",
        compression={"method": "gzip", "mtime": 0, "compresslevel": 9},
    )


if __name__ == "__main__":
    main()
