#!/usr/bin/env python3
"""Private copy of one large Mozilla Data Collective archive, resumable across jobs, and its check. Standard library and `gh` only.

  cv_store.py store SLUG WORKDIR [--budget-min 320]    env: MDC_API_KEY, GH_TOKEN (both never printed)
  cv_store.py verify SLUG WORKDIR                      env: GH_TOKEN

Same layout as crates/pipeline/tools/mdc_fetch.py (release SLUG of the private repo, parts of PART_BYTES, SHA256SUMS last), whose stream and
constants it uses; that file is pinned with crates/pipeline by frozen studies, so it is left alone. What this adds for an 89 GB archive:
  - SHA256SUMS.partial is uploaded after each part, and a later run continues from the parts already stored (HTTP Range) instead of byte 0;
  - the repository must be private before every upload; uploads are retried and compared with the digest GitHub reports;
  - the sha256 of the whole archive must equal the checksum the Data Collective publishes;
  - it stops cleanly after --budget-min minutes, before the job limit.
A complete release costs no Data Collective download. Each run that has to fetch bytes costs exactly one."""

import argparse, hashlib, json, os, subprocess, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../../crates/pipeline/tools"))
import mdc_fetch as M  # noqa: E402

UA = {"User-Agent": "vocalotl-extract"}
GH_TIMEOUT = 400  # a 2 GB part takes 60 to 140 s; stalled uploads took 8 to 19 minutes
SUMS, PARTIAL = "SHA256SUMS", "SHA256SUMS.partial"


class RangeStream(M.ResumableStream):
    """ResumableStream from byte `start`, always asking for a Range: a server that ignores it would silently restart the archive."""

    def __init__(self, url, size, start=0):
        super().__init__(url, size)
        self.pos, self.told = start, False

    def _open(self):
        req = urllib.request.Request(
            self.url, headers={**UA, "Range": f"bytes={self.pos}-"}
        )
        r = urllib.request.urlopen(req, timeout=300)
        if r.status != 206 and self.pos:
            raise SystemExit("the server ignored the Range header; stopping")
        if not self.told:
            print(f"archive request: HTTP {r.status} (206 = Range supported)")
            self.told = True
        self.r = r


def metadata(slug):
    req = urllib.request.Request(f"{M.API}/datasets/{slug}", headers=UA)
    return json.load(urllib.request.urlopen(req, timeout=120))


def request_url(dataset_id):
    """ONE Data Collective download: the signed archive URL, masked in the log before anything else can print it."""
    req = urllib.request.Request(
        f"{M.API}/datasets/{dataset_id}/download",
        method="POST",
        headers={**UA, "Authorization": f"Bearer {os.environ['MDC_API_KEY']}"},
    )
    print("Data Collective download request: 1", flush=True)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            status, headers, doc = r.status, dict(r.headers.items()), json.load(r)
    except urllib.error.HTTPError as e:
        try:
            msg = str(json.load(e).get("error", ""))[:200]
        except Exception:
            msg = ""
        raise SystemExit(f"download request refused: HTTP {e.code} {msg}") from None
    except Exception as e:
        raise SystemExit(f"download request failed: {type(e).__name__}") from None
    url = doc["downloadUrl"]
    if os.environ.get("GITHUB_ACTIONS"):
        print(f"::add-mask::{url}", flush=True)
    lim = {k: v for k, v in headers.items() if "ratelimit" in k.lower()}
    print(f"download request accepted: HTTP {status} {lim or ''}", flush=True)
    return url


class Release:
    """The release `tag` of the private data repo."""

    def __init__(self, tag, repo=M.REPO):
        self.tag, self.repo = tag, repo

    def gh(self, *a, tries=6):
        for k in range(tries):
            try:
                r = subprocess.run(["gh", *a], capture_output=True, timeout=GH_TIMEOUT)
            except subprocess.TimeoutExpired:
                print(f"gh {a[0]} {a[1]}: no end after {GH_TIMEOUT} s, trying again")
                err = "timed out"
                continue
            if not r.returncode:
                return r.stdout
            err = r.stderr.decode()[:200]
            if k + 1 < tries:
                time.sleep(5 * 2**k)
        raise SystemExit(f"gh {a[0]} {a[1]} failed: {err}")

    def require_private(self):
        d = json.loads(self.gh("api", f"repos/{self.repo}"))
        if d.get("private") is not True or d.get("visibility") != "private":
            raise SystemExit("the data repository is not private: nothing uploaded")

    def exists(self):
        r = subprocess.run(
            ["gh", "api", f"repos/{self.repo}/releases/tags/{self.tag}"],
            capture_output=True,
        )
        if r.returncode and b"404" not in r.stderr:
            raise SystemExit("could not look up the release")
        return not r.returncode

    def create(self):
        notes = f"Mozilla Data Collective archive of {self.tag}, split in parts (concatenate in order). Private, own use only; do not redistribute."
        self.gh(
            *("release", "create", self.tag, "-R", self.repo),
            *("--title", self.tag, "--notes", notes),
        )

    def assets(self):
        """{name: (size, sha256 or '')} of the fully uploaded assets."""
        d = json.loads(self.gh("api", f"repos/{self.repo}/releases/tags/{self.tag}"))
        return {
            a["name"]: (a["size"], (a.get("digest") or "").removeprefix("sha256:"))
            for a in d["assets"]
            if a["state"] == "uploaded"
        }

    def upload(self, path):
        self.require_private()
        self.gh("release", "upload", self.tag, path, "-R", self.repo, "--clobber")

    def download(self, name, folder):
        self.gh(
            *("release", "download", self.tag, "-R", self.repo),
            *("-p", name, "-D", folder, "--clobber"),
        )
        return os.path.join(folder, name)

    def text(self, name, folder):
        p = self.download(name, folder)
        with open(p, encoding="utf-8") as f:
            t = f.read()
        os.remove(p)
        return t

    def delete(self, name):
        self.gh("release", "delete-asset", self.tag, name, "-R", self.repo, "--yes")


def part_name(slug, k):
    return f"{slug}.tar.gz.part-{k:03d}"


def stored_prefix(slug, partial, assets, size, part=M.PART_BYTES):
    """Hashes of the leading parts that are stored whole: listed in `partial`, present, of the right size, with the same digest."""
    sums = {
        r[1]: r[0] for r in (l.split() for l in partial.splitlines()) if len(r) == 2
    }
    out = []
    while len(out) * part < size:
        name = part_name(slug, len(out))
        n, digest = assets.get(name, (-1, ""))
        want = min(part, size - len(out) * part)
        if name not in sums or n != want or digest not in ("", sums[name]):
            break
        out.append(sums[name])
    return out


def hash_file(path, *hashes):
    with open(path, "rb") as f:
        while b := f.read(1 << 22):
            for h in hashes:
                h.update(b)


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    return path


def store(rel, meta, work, open_stream, budget_s, part=M.PART_BYTES, clock=time.time):
    """Stores the archive; returns "complete", "stored" or "stopped" (budget used up, run again to continue)."""
    slug, size = rel.tag, int(meta["sizeBytes"])
    t0 = clock()
    rel.require_private()
    if not rel.exists():
        rel.create()
    assets = rel.assets()
    if SUMS in assets and M.sums_complete(rel.text(SUMS, work), set(assets), size):
        print("release already complete, no Data Collective download")
        return "complete"
    partial = rel.text(PARTIAL, work) if PARTIAL in assets else ""
    done = stored_prefix(slug, partial, assets, size, part)
    allh = hashlib.sha256()
    for k, want in enumerate(done):  # rebuild the whole-archive hash from the private copy
        p, h = rel.download(part_name(slug, k), work), hashlib.sha256()
        hash_file(p, h, allh)
        os.remove(p)
        if h.hexdigest() != want:
            raise SystemExit(f"stored part {k} does not match its checksum")
    pos = min(size, len(done) * part)
    print(f"parts already stored: {len(done)}; continuing at byte {pos} of {size}")
    stream = open_stream(pos) if pos < size else None
    while pos < size:
        if clock() - t0 > budget_s:
            print(f"time budget used: {len(done)} parts stored; run again to continue")
            return "stopped"
        k, want = len(done), min(part, size - pos)
        path, h, n = os.path.join(work, part_name(slug, k)), hashlib.sha256(), 0
        with open(path, "wb") as f:
            while n < want:
                b = stream.read(min(1 << 22, want - n))
                f.write(b)
                h.update(b)
                allh.update(b)
                n += len(b)
        rel.upload(path)
        os.remove(path)
        got = rel.assets().get(part_name(slug, k), (-1, ""))
        if got[0] != want or got[1] not in ("", h.hexdigest()):
            raise SystemExit(f"part {k} was not stored correctly")
        done.append(h.hexdigest())
        pos += want
        rows = "".join(f"{d}  {part_name(slug, i)}\n" for i, d in enumerate(done))
        rel.upload(write(os.path.join(work, PARTIAL), rows))
        print(
            f"part {k} stored, {pos} of {size} bytes, {clock() - t0:.0f} s", flush=True
        )
    if allh.hexdigest() != meta["checksum"]:
        raise SystemExit("the archive does not match the published checksum")
    rows = "".join(f"{d}  {part_name(slug, i)}\n" for i, d in enumerate(done))
    rel.upload(
        write(os.path.join(work, SUMS), f"{rows}{allh.hexdigest()}  ALL {size}\n")
    )
    if PARTIAL in rel.assets():
        rel.delete(PARTIAL)
    print(f"stored: {len(done)} parts, {size} bytes, equal to the published checksum")
    return "stored"


def verify(rel, meta, work):
    """Reads every stored part back and checks each part and the whole archive."""
    rel.require_private()
    rows = [l.split() for l in rel.text(SUMS, work).splitlines()]
    allh, total, t0 = hashlib.sha256(), 0, time.time()
    parts = [r for r in rows if r[1] != "ALL"]
    for want, name in parts:
        p, h = rel.download(name, work), hashlib.sha256()
        hash_file(p, h, allh)
        total += os.path.getsize(p)
        os.remove(p)
        if h.hexdigest() != want:
            raise SystemExit(f"checksum mismatch in {name}")
    if total != int(meta["sizeBytes"]) or allh.hexdigest() != meta["checksum"]:
        raise SystemExit("the stored archive differs from the published one")
    print(f"verified: {len(parts)} parts, {total} bytes, {time.time() - t0:.0f} s")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=("store", "verify"))
    ap.add_argument("slug")
    ap.add_argument("work")
    ap.add_argument("--budget-min", type=float, default=320)
    a = ap.parse_args(argv)
    os.makedirs(a.work, exist_ok=True)
    meta, rel = metadata(a.slug), Release(a.slug)
    if a.mode == "verify":
        verify(rel, meta, a.work)
        return
    size = int(meta["sizeBytes"])
    r = store(
        rel,
        meta,
        a.work,
        lambda pos: RangeStream(request_url(meta["id"]), size, pos),
        a.budget_min * 60,
    )
    if r == "stopped":
        raise SystemExit(75)


if __name__ == "__main__":
    main()
