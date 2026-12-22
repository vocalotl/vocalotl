"""VCTK 0.92 (CC BY 4.0) Rainbow sentences 006-011 (the app's Rainbow text), both microphones (mic1 DPA 4035 omni, mic2
Sennheiser MKH 800), from the Hugging Face parquet copy, reading only the needed column chunks (bench/livetrack/fetch_vctk.py).
usage: python3 -I fetch_vctk.py SPEAKERS.json WORK [RATE]   (SPEAKERS.json: bench/recfx/speakers.json, vctk explore + confirm)
Writes WORK/wav/<spk>_<nnn>_<mic>.wav (mono 16-bit at RATE, default 16 kHz; 48000 keeps the corpus rate). No audio leaves WORK."""

import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "livetrack"))
from fetch_vctk import REPO, RangeFile, get  # noqa: E402
import pyarrow.parquet as pq  # noqa: E402

UTTS = range(6, 12)
MICS = ("mic1", "mic2")


def main():
    lst = json.load(open(sys.argv[1]))["vctk"]
    want = set(lst["explore"]) | set(lst["confirm"])
    work = sys.argv[2]
    rate = sys.argv[3] if len(sys.argv) > 3 else "16000"
    os.makedirs(f"{work}/wav", exist_ok=True)
    files = json.loads(
        get("https://huggingface.co/api/datasets/sanchit-gandhi/vctk/tree/main/data")
    )
    need = {(s, n, m) for s in want for n in UTTS for m in MICS}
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
            if not any(smin <= s <= smax for s in want) or tmin > "011" or tmax < "006":
                continue
            ids = pf.read_row_group(
                g, columns=["speaker_id", "text_id", "file"]
            ).to_pydict()
            rows = []
            for i, (s, t, p) in enumerate(
                zip(ids["speaker_id"], ids["text_id"], ids["file"])
            ):
                mic = (
                    "mic1"
                    if p.endswith("_mic1.flac")
                    else "mic2"
                    if p.endswith("_mic2.flac")
                    else None
                )
                if mic and (s, int(t) if t.isdigit() else -1, mic) in need:
                    rows.append((i, mic))
            if not rows:
                continue
            tb = pf.read_row_group(
                g, columns=["speaker_id", "text_id", "audio"]
            ).to_pydict()
            for i, mic in rows:
                s, n = tb["speaker_id"][i], int(tb["text_id"][i])
                out = f"{work}/wav/{s}_{n:03d}_{mic}.wav"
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
                        rate,
                        "-c:a",
                        "pcm_s16le",
                        out,
                    ],
                    input=tb["audio"][i]["bytes"],
                    check=True,
                )
                need.discard((s, n, mic))
            print(fi["path"][-40:], g, len(rows), "left", len(need), flush=True)
        if not need:
            break
    print(
        "done; missing",
        len(need),
        "sentence-microphone files of",
        len(want),
        "speakers",
    )


if __name__ == "__main__":
    main()
