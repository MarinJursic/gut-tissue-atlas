"""Pack the CC BY 4.0 HRA v1.2 small intestine for the offline viewer."""

import hashlib
import json
from pathlib import Path
import struct
from urllib.request import urlopen

import numpy as np
from scipy.ndimage import maximum_filter

ROOT = Path(__file__).resolve().parents[1]
REV = "f1a3a63f110e27ff0736047d52d04dba5d3087f9"
URL = f"https://raw.githubusercontent.com/hubmapconsortium/ccf-3d-reference-object-library/{REV}/VH_Male/v1.2/VH_M_Small_Intestine.glb"
DIGEST = "e9d05a22c0132d375f8c242ad491ea68365681904cb391e648187de5247b4570"
NAMES = [
    "ileum",
    "ileum_terminal",
    "jejunum",
    "duodenum_ascending",
    "duodenum_descending",
    "duodenum_horizonal",
    "duodenum_superior",
    "duodenal_ampulla",
]


def build():
    cache = ROOT / "work/ref-intestine.glb"
    cache.parent.mkdir(exist_ok=True)
    data = cache.read_bytes() if cache.exists() else urlopen(URL, timeout=60).read()
    assert hashlib.sha256(data).hexdigest() == DIGEST
    if not cache.exists():
        cache.write_bytes(data)
    length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20 : 20 + length])
    payload = data[28 + length :]

    def values(i):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        dtype, dim = {5123: ("<u2", 1), 5126: ("<f4", 3)}[a["componentType"]]
        return np.frombuffer(
            payload,
            dtype=dtype,
            count=dim * a["count"],
            offset=v.get("byteOffset", 0) + a.get("byteOffset", 0),
        ).reshape(-1, dim)

    assert not any(
        set(n) & {"rotation", "matrix", "scale", "translation"} for n in doc["nodes"]
    )
    pos, norms, accent, faces = [], [], [], []
    offset = 0
    for name in NAMES:
        node = next(n for n in doc["nodes"] if n["name"] == "VH_M_" + name)
        p = doc["meshes"][node["mesh"]]["primitives"][0]
        pts = values(p["attributes"]["POSITION"])
        pos.append(pts)
        norms.append(values(p["attributes"]["NORMAL"]))
        accent.extend([int(name.startswith("duod"))] * len(pts))
        faces.append(values(p["indices"]).ravel().astype(int) + offset)
        offset += len(pts)
    xyz = np.concatenate(pos)
    xyz = (xyz - (xyz.max(0) + xyz.min(0)) / 2) / (np.ptp(xyz, axis=0).max() / 2)
    normals = np.concatenate(norms)
    assert np.isfinite(xyz).all() and np.isfinite(normals).all()
    # Approximate diffuse occlusion from projected depth in 48 directions.
    visibility = np.zeros(len(xyz))
    weight = np.zeros(len(xyz))
    for k in range(48):
        z = (k + 0.5) / 24 - 1
        a = k * 2.39996323
        d = np.array(
            [np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z]
        )
        u = np.cross(d, [0, 0, 1])
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        ix = np.clip(
            np.round((np.einsum("ij,j->i", xyz, u) + 1.7) * 57).astype(int), 0, 199
        )
        iy = np.clip(
            np.round((np.einsum("ij,j->i", xyz, v) + 1.7) * 57).astype(int), 0, 199
        )
        depth = np.einsum("ij,j->i", xyz, d)
        buf = np.full((200, 200), -5.0)
        np.maximum.at(buf, (iy, ix), depth)
        visible = maximum_filter(buf, size=5)[iy, ix] - depth < 0.079
        cosine = np.maximum(0, np.einsum("ij,j->i", normals, d))
        visibility += cosine * visible
        weight += cosine
    ao = visibility / np.maximum(weight, 0.001)
    vertices = np.zeros(
        len(xyz),
        dtype=[
            ("xyz", "<i2", 3),
            ("normal", "i1", 3),
            ("ao", "u1"),
            ("accent", "u1"),
            ("pad", "u1"),
        ],
    )
    vertices["xyz"] = np.rint(xyz * 30000)
    vertices["normal"] = np.rint(normals * 127)
    vertices["ao"] = np.rint(ao * 255)
    vertices["accent"] = accent
    indices = np.concatenate(faces)
    assert len(xyz) < 65536 and indices.max() < len(xyz)
    out = ROOT / "public/data/reference-intestine.bin"
    out.write_bytes(
        struct.pack("<II", len(xyz), len(indices))
        + vertices.tobytes()
        + indices.astype("<u2").tobytes()
    )
    print(
        f"{len(xyz)} vertices, {len(indices) // 3} triangles; {out.stat().st_size} bytes"
    )


if __name__ == "__main__":
    build()
