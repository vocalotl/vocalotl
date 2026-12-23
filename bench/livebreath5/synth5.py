"""Made-up trace files with the names, fields and sizes of the study's: python3 -I bench/livebreath5/synth5.py OUT_DIR [SPEAKERS]
For rehearsing the judge without a real speaker: 16 files; nothing in them comes from a recording. Levels: a talker 20 to 28 dB under full
scale with a pause every 4 s, in noise at the level the stream's name says; readings and dots are random."""

import json, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import schema5 as C  # noqa: E402

FILES, UPDATE_S = 16, 0.2
ROOMS = ["ARTE_LIBRARY", "ARTE_OFFICE", "ARTE_CHURCH1", "ARTE_LIVING", "ARTE_BALCONY"]
VOICES = sorted(C.PLACES - set(ROOMS))


def under(name, t):
    """dB of the noise under the voice's loud level at `t` s (the voice is about 6 dB louder than its power)."""
    last = name.split()[-1]
    if name in ("clean", "long"):
        return 60.0
    if name in C.STEADY or name == "rarely 30":
        return int(last) + 6.0
    if name.startswith("change"):
        return 21.0 if 60 <= t < 120 else 36.0
    if name.startswith("spells"):
        return 21.0 if t > 30 and t % 28 < 14 else 36.0
    return 46.0


def cond(name, i, rng, pool, secs):
    n = round(secs / UPDATE_S)
    a = rng.randrange(len(pool) - 10 * n - 10)
    more = rng.randrange(11) if name.startswith("breath") else 0
    lv = []
    for j, r in enumerate(pool[a : a + 10 * n + more]):
        t = j * 0.02
        noise = -2100 - round(100 * under(name, t)) + r // 8
        lv.append(max(-2000 - r, noise) if t % 4 < 3.2 else noise)
    kind = next((k for k in C.KINDS if k in name.split()), "room")
    rec = "" if name in ("clean", "long") or kind in ("hum", "tone") else (VOICES if kind == "babble" else ROOMS)  # fmt: skip
    c = {"name": name, "rec": rec and rec[i % len(rec)], "truth": round(under(name, 0), 3), "mismatch": 0}  # fmt: skip
    c["speech"] = "".join("1" if j > 5 else "0" for j in range(n))
    c["value"] = [None if j < 30 else 1500 + pool[a + j] // 10 for j in range(n)]
    c["local"] = [None if j < 30 else round(100 * under(name, j * UPDATE_S)) for j in range(n)]  # fmt: skip
    c["lv"] = lv
    if name in C.WITH_DOTS:
        c["dots"] = [[100 * j + 20, 100 * j + 32, 100 * j + 80, pool[a + j] // 4 - 100] for j in range(int(secs) - 1)]  # fmt: skip
    return c


def main(out, speakers=240):
    rng = random.Random(5)
    pool = [rng.randrange(800) for _ in range(50000)]
    os.makedirs(out, exist_ok=True)
    files = [open(os.path.join(out, f"trace_{k}.jsonl"), "w", encoding="utf-8") for k in range(FILES)]  # fmt: skip
    for i in range(speakers):
        # clips joined: 60 to 100 s; every other stream three minutes, or two
        short = rng.uniform(60, 100)
        secs = lambda n: short if n == "clean" or n in C.STEADY else 120 if n.startswith("breath") else 180  # fmt: skip
        u = {"id": f"made-up {i}", "sex": "FM"[i % 2], "conds": [cond(n, i, rng, pool, secs(n)) for n in C.CONDS]}  # fmt: skip
        files[i % FILES].write(json.dumps(u, separators=(",", ":")) + "\n")
    for f in files:
        f.close()


if __name__ == "__main__":
    main(sys.argv[1], *map(int, sys.argv[2:]))
