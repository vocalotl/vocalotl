"""Readers and texts of round 2 of the live passage tracking research (docs/research/prereg-live-tracking-round2.md).
usage: CMUDICT=cmudict.dict python3 -I pick_round2.py > round2.json     (reads transcripts and metadata only, never audio)

- vctk_dev: the 66 VCTK speakers of round 1 (bench/livetrack/speakers.json, explore + confirm), all already seen: tuning only.
- LibriTTS (CC BY 4.0; the LibriSpeech dev and test speakers, read from the Hugging Face parquet copy mythicinfinity/libritts):
  speakers of LibriSpeech dev-clean, dev-other, test-clean and test-other that are dev speakers of data/splits/m3_speakers.json
  (folds 0-4), in no locked list under bench/real/ (test_list.json libri_dev_clean, test_list_v2.json libri_test_other,
  test_list_v3.json librispeech, m3b_test_list_v3.json libri) and not aligner test speakers (crates/align/data/eval_utterances_m0.json).
  A text is 6 consecutive utterances of one chapter (LibriTTS id order), each 5-40 words, every word in CMUdict; one utterance is one
  sentence of the text. Per speaker up to 2 texts, from different chapters where possible: candidate windows (start every utterance,
  windows of one speaker never overlap) are ordered by sha256("20261221:livetrack2:<first utterance id>"); a window is taken if it does
  not overlap a taken one and (for the second) its chapter differs, else the next; if no second chapter has one, a second window of
  the same chapter. Per sex, speakers ordered by sha256("20261221:livetrack2:libritts:<speaker>"): the first 4 explore, the rest confirm.
- Speech Accent Archive (CC BY-NC-SA 4.0; FLAC copy osf.io/e2j5y): the adult speakers of bench/m3/saa_frozen_list.json (hashed ids).
  English L1 ("l1_english" yes), per sex ordered by sha256("20261221:livetrack2:saa:<id>"): the first 10 explore, the next 40 confirm.
  Other L1, per sex in the same order: the first 20 "confirm_l2" (confirm, reported separately, not part of the decision).
  The text is the "Please call Stella" paragraph in VCTK's five sentences."""

import hashlib, json, os, sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(HERE, "..", "..")
sys.path.insert(0, os.path.join(R, "crates/align/train"))
sys.path.insert(0, HERE)
import common  # noqa: E402
from fetch_vctk import RangeFile, get  # noqa: E402
import pyarrow.parquet as pq  # noqa: E402

LT_REPO = "https://huggingface.co/datasets/mythicinfinity/libritts"
SUBSETS = {
    "dev-clean": "dev.clean",
    "dev-other": "dev.other",
    "test-clean": "test.clean",
    "test-other": "test.other",
}
NWIN, WMIN, WMAX = 6, 5, 40
STELLA = [
    "Please call Stella.",
    "Ask her to bring these things with her from the store.",
    "Six spoons of fresh snow peas, five thick slabs of blue cheese, and maybe a snack for her brother Bob.",
    "We also need a small plastic snake and a big toy frog for the kids.",
    "She can scoop these things into three red bags, and we will go meet her Wednesday at the train station.",
]
H = lambda s: hashlib.sha256(s.encode()).hexdigest()


def libritts_files(subset):
    tree = json.loads(
        get(
            f"https://huggingface.co/api/datasets/mythicinfinity/libritts/tree/main/data/{SUBSETS[subset]}"
        )
    )
    return sorted(
        (f["path"], f["size"]) for f in tree if f["path"].endswith(".parquet")
    )


def libritts_texts(subset, want):
    """{utterance id: normalized text} of the wanted speakers (text columns only)."""
    out = {}
    for path, size in libritts_files(subset):
        pf = pq.ParquetFile(RangeFile(f"{LT_REPO}/resolve/main/{path}", size))
        t = pf.read(columns=["id", "speaker_id", "text_normalized"]).to_pydict()
        for i, s, x in zip(t["id"], t["speaker_id"], t["text_normalized"]):
            if s in want:
                out[i] = x
    return out


def windows(ids, texts, cmu):
    """Candidate windows (lists of NWIN utterance ids) of one speaker, per chapter in id order."""
    by = {}
    for i in sorted(ids):
        by.setdefault(i.split("_")[1], []).append(i)
    ok = lambda i: WMIN <= len(common.words_of(texts[i])) <= WMAX and all(
        w in cmu for w in common.words_of(texts[i])
    )
    out = []
    for ch, us in sorted(by.items()):
        for k in range(len(us) - NWIN + 1):
            w = us[k : k + NWIN]
            if all(ok(i) for i in w):
                out.append(w)
    return out


def choose(ws):
    ws = sorted(ws, key=lambda w: H(f"20261221:livetrack2:{w[0]}"))
    taken = []
    for second_same_chapter in (False, True):
        for w in ws:
            if len(taken) == 2:
                break
            if any(set(w) & set(t) for t in taken):
                continue
            if (
                taken
                and not second_same_chapter
                and w[0].split("_")[1] == taken[0][0].split("_")[1]
            ):
                continue
            taken.append(w)
    return taken


def main():
    cmu = common.load_cmudict(os.environ["CMUDICT"])
    out = {"rule": __doc__.split("\n", 2)[2].strip()}
    r1 = json.load(open(f"{HERE}/speakers.json"))
    out["vctk_dev"] = sorted(r1["explore"] + r1["confirm"])
    # LibriTTS
    sp = json.load(open(f"{R}/data/splits/m3_speakers.json"))["speakers"]
    lib = {
        s["speaker"]: s
        for s in sp
        if s["corpus"] == "librispeech" and s["subset"] in SUBSETS
    }
    locked = set()
    for f, k in [
        ("test_list.json", "libri_dev_clean"),
        ("test_list_v2.json", "libri_test_other"),
        ("test_list_v3.json", "librispeech"),
        ("m3b_test_list_v3.json", "libri"),
    ]:
        v = json.load(open(f"{R}/bench/real/{f}"))[k]
        locked |= {str(x) for x in (v if isinstance(v, list) else v.keys())}
    m0 = {
        u["spk"]
        for u in json.load(open(f"{R}/crates/align/data/eval_utterances_m0.json"))[
            "test"
        ]
    }
    free = {
        s: v
        for s, v in lib.items()
        if v["fold"] not in ("test", "excluded") and s not in locked and s not in m0
    }
    texts = {}
    for sub in SUBSETS:
        want = {s for s, v in free.items() if v["subset"] == sub}
        if want:
            texts.update(libritts_texts(sub, want))
    units, nwin = {}, {}
    for s in sorted(free):
        ids = [i for i in texts if i.split("_")[0] == s]
        ws = windows(ids, texts, cmu)
        nwin[s] = len(ws)
        for k, w in enumerate(choose(ws)):
            units[f"{s}-{k}"] = {
                "speaker": s,
                "subset": free[s]["subset"],
                "sex": free[s]["label"],
                "utts": w,
                "texts": [texts[i] for i in w],
            }
    lt = {
        "eligible": len(free),
        "with_text": sum(1 for s in free if nwin[s]),
        "explore": [],
        "confirm": [],
    }
    for sex in ("F", "M"):
        ss = sorted(
            (s for s in free if free[s]["label"] == sex and nwin[s]),
            key=lambda s: H(f"20261221:livetrack2:libritts:{s}"),
        )
        lt["explore"] += [
            u for s in ss[:4] for u in sorted(units) if units[u]["speaker"] == s
        ]
        lt["confirm"] += [
            u for s in ss[4:] for u in sorted(units) if units[u]["speaker"] == s
        ]
    lt["explore"].sort()
    lt["confirm"].sort()
    lt["units"] = dict(sorted(units.items()))
    out["libritts"] = lt
    # Speech Accent Archive
    saa = json.load(open(f"{R}/bench/m3/saa_frozen_list.json"))["speakers"]
    sa = {"text": STELLA, "explore": [], "confirm": [], "confirm_l2": [], "sex": {}}
    for sex in ("F", "M"):
        key = lambda i: H(f"20261221:livetrack2:saa:{i}")
        en = sorted(
            (i for i, v in saa.items() if v["sex"] == sex and v["l1_english"] == "yes"),
            key=key,
        )
        l2 = sorted(
            (i for i, v in saa.items() if v["sex"] == sex and v["l1_english"] == "no"),
            key=key,
        )
        sa["explore"] += en[:10]
        sa["confirm"] += en[10:50]
        sa["confirm_l2"] += l2[:20]
        sa["sex"].update({i: sex for i in en[:50] + l2[:20]})
    for k in ("explore", "confirm", "confirm_l2"):
        sa[k].sort()
    out["saa"] = sa
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
