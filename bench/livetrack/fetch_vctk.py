"""VCTK 0.92 (CC BY 4.0) readings for the live passage tracking research, from the Hugging Face parquet copy
(sanchit-gandhi/vctk: wav48_silence_trimmed, mic1 and mic2 rows; same audio as the CSTR zip). Only the needed column chunks
are read with HTTP ranges. usage: python3 -I fetch_vctk.py SPEAKERS.json SET WORK   (SET: explore | confirm | p225,p226,...)
Writes WORK/wav/<spk>_<nnn>.wav (16 kHz mono 16-bit, mic1, utterances 001-018) and WORK/texts.json. No audio leaves WORK."""

import io, json, os, struct, subprocess, sys, time, urllib.request
import pyarrow.parquet as pq

REPO = "https://huggingface.co/datasets/sanchit-gandhi/vctk"
UTTS = range(1, 19)  # stella 001-005, rainbow_app 006-011, rainbow_rest 012-018


def get(url, hdr=None, tries=6):
    for k in range(tries):
        try:
            return urllib.request.urlopen(
                urllib.request.Request(url, headers=hdr or {}), timeout=120
            ).read()
        except Exception as e:  # noqa: BLE001
            if k == tries - 1:
                raise
            print("retry", url[-60:], e, flush=True)
            time.sleep(2 + 3 * k)


class RangeFile(io.RawIOBase):
    def __init__(self, url, size):
        self.url, self.size, self.pos = url, size, 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        self.pos = (
            off if whence == 0 else (self.pos + off if whence == 1 else self.size + off)
        )
        return self.pos

    def read(self, n=-1):
        if n < 0:
            n = self.size - self.pos
        n = min(n, self.size - self.pos)
        if n <= 0:
            return b""
        b = get(self.url, {"Range": f"bytes={self.pos}-{self.pos + n - 1}"})
        self.pos += len(b)
        return b

    def readinto(self, buf):
        b = self.read(len(buf))
        buf[: len(b)] = b
        return len(b)


def main():
    lst = json.load(open(sys.argv[1]))
    sel = sys.argv[2]
    want = set(lst[sel]) if sel in ("explore", "confirm") else set(sel.split(","))
    work = sys.argv[3]
    os.makedirs(f"{work}/wav", exist_ok=True)
    files = json.loads(
        get("https://huggingface.co/api/datasets/sanchit-gandhi/vctk/tree/main/data")
    )
    texts = {}
    need = {(s, n) for s in want for n in UTTS}
    for fi in sorted(files, key=lambda x: x["path"]):
        url = f"{REPO}/resolve/main/{fi['path']}"
        pf = pq.ParquetFile(RangeFile(url, fi["size"]))
        md = pf.metadata
        names = [md.schema.column(i).path for i in range(md.num_columns)]
        ci_s, ci_t = names.index("speaker_id"), names.index("text_id")
        for g in range(md.num_row_groups):
            rg = md.row_group(g)
            smin, smax = rg.column(ci_s).statistics.min, rg.column(ci_s).statistics.max
            tmin, tmax = rg.column(ci_t).statistics.min, rg.column(ci_t).statistics.max
            if not any(smin <= s <= smax for s in want) or tmin > "018":
                continue
            ids = pf.read_row_group(
                g, columns=["speaker_id", "text_id", "file"]
            ).to_pydict()
            rows = [
                i
                for i, (s, t, p) in enumerate(
                    zip(ids["speaker_id"], ids["text_id"], ids["file"])
                )
                if (s, int(t) if t.isdigit() else -1) in need
                and p.endswith("_mic1.flac")
            ]
            if not rows:
                continue
            tb = pf.read_row_group(
                g, columns=["speaker_id", "text_id", "text", "audio"]
            ).to_pydict()
            for i in rows:
                s, n = tb["speaker_id"][i], int(tb["text_id"][i])
                out = f"{work}/wav/{s}_{n:03d}.wav"
                subprocess.run(
                    [
                        "ffmpeg",
                        "-v",
                        "error",
                        "-y",
                        "-i",
                        "pipe:0",
                        "-ac",
                        "1",
                        "-ar",
                        "16000",
                        "-c:a",
                        "pcm_s16le",
                        out,
                    ],
                    input=tb["audio"][i]["bytes"],
                    check=True,
                )
                texts[f"{s}_{n:03d}"] = tb["text"][i]
                need.discard((s, n))
            print(fi["path"][-40:], g, len(rows), "left", len(need), flush=True)
        if not need:
            break
    json.dump(texts, open(f"{work}/texts.json", "w"), indent=0, sort_keys=True)
    print("done", len(texts), "missing", sorted(need))


if __name__ == "__main__":
    main()
