"""Fetch only the compressed duodenum member of Han et al.'s supplementary ZIP."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import struct
import subprocess
import zlib

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "work" / "duodenum.csv.gz"
URL = ("https://static-content.springer.com/esm/art%3A10.1038%2Fs41592-026-03310-8/"
       "MediaObjects/41592_2026_3310_MOESM8_ESM.zip")
MEMBER = b"Datasets/codex_duodenum.csv.gz"
DIGEST = "32a1d49cb49e34c4bcd10ea5fa5aee1b5dafccc9a5a1d7a19e61eced3bd023b8"
OFFSET, LENGTH = 169086453, 49267139

def byte_range(start, stop):
    chunk = subprocess.check_output(["curl", "--fail", "--silent", "--show-error",
                                    "--location", "--max-time", "90", "--retry", "2",
                                    "--max-filesize", str(stop-start), "--range",
                                    f"{start}-{stop-1}", URL])
    if len(chunk) != stop-start:
        raise ValueError("Range response has the wrong length")
    return chunk

def fetch():
    if CACHE.exists() and sha256(CACHE.read_bytes()).hexdigest() == DIGEST:
        return CACHE
    header = byte_range(OFFSET, OFFSET + 512)
    name_size, extra_size = struct.unpack_from("<HH", header, 26)
    if header[:4] != b"PK\x03\x04" or header[30:30+name_size] != MEMBER:
        raise ValueError("The journal archive revision changed")
    start = OFFSET + 30 + name_size + extra_size
    step = 1024 * 1024
    def part(i):
        return byte_range(start+i, start+min(i+step, LENGTH))
    with ThreadPoolExecutor(max_workers=4) as pool:
        payload = zlib.decompress(b"".join(pool.map(part, range(0, LENGTH, step))), -15)
    if sha256(payload).hexdigest() != DIGEST:
        raise ValueError("Source checksum mismatch")
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    import tempfile
    with tempfile.NamedTemporaryFile(dir=CACHE.parent, delete=False) as tmp:
        tmp.write(payload)
    Path(tmp.name).replace(CACHE)
    return CACHE

if __name__ == "__main__":
    print(fetch().name, DIGEST)
