"""Clips of the locked speakers of one split as WAV and a manifest: python3 bench/livebreath4/prep28.py SPLIT.tar locked.tsv SPLIT OUT K/N
Shard K of N by the speaker's place in the locked list. OUT/manifest.tsv in the vocalotl-cues order (corpus, speaker, clip, file, text,
meta) and OUT/wav/ (mono 16 bit at the clip's own rate). Prints counts only."""

import collections, os, subprocess, sys, tarfile


def mine(locked, split, shard):
    k, n = map(int, shard.split("/"))
    ids = [r[0] for r in locked if r[2] == split]
    return {s for i, s in enumerate(sorted(ids)) if i % n == k}


def to_wav(mp3, path):
    cmd = f"ffmpeg -v error -y -f mp3 -i pipe:0 -ac 1 -c:a pcm_s16le {path}"
    return not subprocess.run(cmd.split(), input=mp3, capture_output=True).returncode


def main(tar, locked, split, out, shard):
    with open(locked, encoding="utf-8") as f:
        want = mine([l.rstrip("\n").split("\t") for l in f], split, shard)
    os.makedirs(os.path.join(out, "wav"), exist_ok=True)
    rows, counts = [], collections.Counter(speakers=len(want))
    with tarfile.open(tar) as tf:
        index = tf.extractfile("index.tsv").read().decode("utf-8")
        for l in index.splitlines():
            sid, sex, name, sentence = l.split("\t")
            if sid not in want:
                continue
            j = os.path.basename(name)[:-4]
            rel = f"wav/{sid}_{j}.wav"
            if not to_wav(tf.extractfile(name).read(), os.path.join(out, rel)):
                counts["clips not decoded"] += 1
                continue
            counts["clips"] += 1
            rows.append(("commonvoice", sid, j, rel, sentence, f"sex={sex}"))
    with open(os.path.join(out, "manifest.tsv"), "w", encoding="utf-8") as f:
        f.write("".join("\t".join(r) + "\n" for r in sorted(rows)))
    print(dict(counts))


if __name__ == "__main__":
    main(*sys.argv[1:])
