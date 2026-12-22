"""Saarbruecken Voice Database helpers for the held-/IY/ research (docs/research/prereg-held-iy.md). Standard library only.
The database (Zenodo record 16874898, CC BY 4.0, deposited by Essen University Hospital) is read in place: members of healthy.zip are
fetched with HTTP range requests, so nothing is downloaded whole and no audio is kept in the repository. Speaker metadata: the site's
voice_data.csv (pinned by sha256 below)."""

import csv, io, struct, urllib.request, zipfile

ZIP_URL = "https://zenodo.org/api/records/16874898/files/healthy.zip/content"
ZIP_SIZE = (
    6020018616
)  # Zenodo: healthy.zip, md5 67789ec89a161ce26d562719bc8d1aaa (record revision 14, 2025-11-13)
META_URL = "https://stimmdb.coli.uni-saarland.de/data/voice_data.csv"
META_SHA256 = "1f53ea50e3217d318294940158eba09090ecb0ae560c4d705d4a7144c968aee4"
UA = {"User-Agent": "vocalotl-held"}


class RangeFile(io.RawIOBase):
    """Read-only seekable view of a remote file through HTTP range requests."""

    def __init__(self, url, size):
        self.url, self.size, self.pos = url, size, 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, o, whence=0):
        self.pos = o if whence == 0 else self.pos + o if whence == 1 else self.size + o
        return self.pos

    def readinto(self, b):
        n = min(len(b), self.size - self.pos)
        if n <= 0:
            return 0
        for attempt in range(5):
            try:
                req = urllib.request.Request(
                    self.url,
                    headers={**UA, "Range": f"bytes={self.pos}-{self.pos + n - 1}"},
                )
                d = urllib.request.urlopen(req, timeout=120).read()
                break
            except OSError:
                if attempt == 4:
                    raise
        b[: len(d)] = d
        self.pos += len(d)
        return len(d)


def open_zip():
    return zipfile.ZipFile(
        io.BufferedReader(RangeFile(ZIP_URL, ZIP_SIZE), buffer_size=1 << 18)
    )


def metadata():
    import hashlib

    raw = urllib.request.urlopen(
        urllib.request.Request(META_URL, headers=UA), timeout=120
    ).read()
    h = hashlib.sha256(raw).hexdigest()
    if h != META_SHA256:
        raise SystemExit(f"voice_data.csv changed: sha256 {h}")
    return list(csv.DictReader(io.StringIO(raw.decode("utf8"))))


def nsp(b):
    """(rate, int16 samples as bytes) of a CSL .nsp file: FORM DS16, chunks HEDR (rate at byte 20) and SDA_ (mono 16-bit)."""
    if b[:8] != b"FORMDS16":
        raise ValueError("not an NSP file")
    i, rate, data = 12, None, None
    while i + 8 <= len(b):
        cid, n = b[i : i + 4], struct.unpack("<I", b[i + 4 : i + 8])[0]
        body = b[i + 8 : i + 8 + n]
        if cid in (b"HEDR", b"HDR8"):
            rate = struct.unpack("<I", body[20:24])[0]
        elif cid == b"SDA_":
            data = body
        i += 8 + n + (n & 1)
    if rate is None or data is None:
        raise ValueError("NSP without HEDR or SDA_")
    return rate, data[: len(data) // 2 * 2]


def nsp_header_dur(head):
    """Duration (s) from the first bytes of an NSP file (HEDR holds the rate; the SDA_ chunk length gives the samples)."""
    rate = struct.unpack("<I", head[12 + 8 + 20 : 12 + 8 + 24])[0]
    i = 12
    while i + 8 <= len(head):
        cid, n = head[i : i + 4], struct.unpack("<I", head[i + 4 : i + 8])[0]
        if cid == b"SDA_":
            return n / 2 / rate
        i += 8 + n + (n & 1)
    return None
