#!/usr/bin/env python3
"""Every file a frozen study pins by sha256 or git id is still that file (docs/architecture.md). Pins that had moved on before this
check existed are listed in MOVED_ON. Standard library and git only: python3 -I bench/test_pins.py"""

import glob
import hashlib
import json
import os
import re
import subprocess
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FROZEN = ("bench/**/*frozen*.json", "bench/**/FROZEN.json", "eval_human/FROZEN.json")
# pins of files that are not in the repository (run artifacts, private tables, a run's commit, a text's canonical form)
NOT_A_FILE = {
    "manifest_canonical_sha256",
    "exploreCommit",
    "explore_commit",
    "explore_readings_sha256",
    "model_sha256",
    "stage_b_explore_sha256",
    "inputs_sha256",
    "emb_sha256",
    "metadata_sha256",
    "speakers",
}
M3_FILES = {
    "config_sha256": "config.json",
    "params_sha256": "frozen_params.json",
    "params_vq_sha256": "frozen_params_vq.json",
    "params_challenger_sha256": "frozen_params_challenger.json",
    "model_sha256": "frozen_params.json",
}
# pins that did not match when this check was written, by frozen file: (why, pinned paths or labels)
MOVED_ON = {
    "bench/livebreath/check3_frozen.json": (
        "a finished live study: the measuring crates and the study's helpers changed after its run",
        [
            "crates/dsp",
            "crates/pipeline",
            "crates/align",
            "bench/livevq",
        ],
    ),
    "bench/livebreath/frozen.json": (
        "a finished live study: the measuring crates and the study's helpers changed after its run",
        [
            "crates/dsp",
            "crates/pipeline",
            "crates/align",
            "bench/livevq",
        ],
    ),
    "bench/livebreath4/frozen4.json": (
        "a finished live study: the measuring crates changed after its run",
        [
            "crates/dsp",
            "crates/pipeline",
            "crates/align",
        ],
    ),
    "bench/livebreath5/frozen5.json": (
        "a finished live study: the measuring crates changed after its run",
        [
            "crates/dsp",
            "crates/pipeline",
            "crates/align",
        ],
    ),
    "bench/livepitch/frozen2.json": (
        "a finished live pitch round: the app's live code and the dsp crate changed after its run",
        [
            "bench/livepitch/eval2.ts",
            "app/src/lib/livepitch.ts",
            "app/src/lib/dsp.ts",
            "dspTree",
        ],
    ),
    "bench/livepitch/frozen3.json": (
        "a finished live pitch round: the app's live code and the dsp crate changed after its run",
        [
            "bench/livepitch/eval2.ts",
            "app/src/lib/livepitch.ts",
            "app/src/lib/dsp.ts",
            "dspTree",
        ],
    ),
    "bench/livepitch/frozen4.json": (
        "a finished live pitch round: the app's live code and the dsp crate changed after its run",
        [
            "app/src/lib/livepitch.ts",
            "app/src/lib/dsp.ts",
            "dspTree",
        ],
    ),
    "bench/livepitch/frozen6.json": (
        "a finished live pitch round: the app's live code and the dsp crate changed after its run",
        [
            "app/src/lib/dsp.ts",
            "dspTree",
        ],
    ),
    "bench/livevowel/pf_frozen.json": (
        "a finished live resonance study: its code changed after its run",
        [
            "crates/dsp/src/livereso.rs",
            "crates/dsp/src/live.rs",
            "crates/dsp/src/f0.rs",
            "crates/align/src/livevowel.rs",
            "crates/align/src/cnn.rs",
            "crates/align/src/features.rs",
            "crates/pipeline/src/bin/livevowel.rs",
            "bench/livevowel/pf_prep.py",
            ".github/workflows/live-reso-gate.yml",
        ],
    ),
    "bench/livevowel/rt_frozen.json": (
        "a finished live resonance study: its code changed after its run",
        [
            "crates/dsp",
            "crates/pipeline",
            "crates/align/src",
        ],
    ),
    "bench/livevowel/w3_frozen.json": (
        "a finished live resonance study: its code changed after its run",
        [
            "crates/align/models",
            "crates/dsp/src",
            "bench/livevowel/w3_groups.py",
            ".github/workflows/live-vowel3.yml",
        ],
    ),
    "eval_human/FROZEN.json": (
        "the aligner model was retrained after the human-label evaluation",
        [
            "crates/align/models/align.bin",
        ],
    ),
}
HEX = re.compile(r"[0-9a-f]{40}|[0-9a-f]{64}")


def pins(frozen, data):
    """(label, path in the repository, sha256 or git id) of every file pin; stops on a hash under a key it does not know."""
    folder = os.path.dirname(frozen)
    for key, value in data.items():
        if frozen == "bench/m3/FROZEN.json" and key in M3_FILES:
            yield key, "bench/m3/" + M3_FILES[key], value
        elif frozen == "bench/m3/FROZEN.json" and key in ("code_sha256", "data_sha256"):
            for name, h in value.items():
                yield name, "bench/m3/" + name, h
        elif frozen == "bench/m3/FROZEN.json" and key == "inputs":
            for name, h in value.items():
                kind, stem = name.split("/")
                # Common Voice files are private and embeddings are run artifacts
                if "commonvoice" in stem:
                    continue
                if kind == "splits":
                    yield name, "data/splits/" + stem, h
                elif kind == "cues":
                    corpus, version = stem.split(".")
                    yield (
                        name,
                        "data/cues/%s.speakers.%s.jsonl" % (corpus, version),
                        h,
                    )
        elif key in ("trees", "code"):
            for path, h in value.items():
                yield path, path, h
        elif key == "dspTree":
            yield key, "crates/dsp", value
        elif key in NOT_A_FILE:
            continue
        elif isinstance(value, str) and HEX.fullmatch(value):
            path = os.path.join(folder, key) if frozen == "bench/FROZEN.json" else key
            if "/" not in key and "." not in key:
                raise SystemExit(
                    "%s: %s holds a hash this check does not know: add it to pins() or NOT_A_FILE"
                    % (frozen, key)
                )
            yield key, path, value
        elif isinstance(value, (dict, list)) and re.search(
            r'"[0-9a-f]{40}(?:[0-9a-f]{24})?"', json.dumps(value)
        ):
            raise SystemExit(
                "%s: %s holds hashes this check does not know: add it to pins() or NOT_A_FILE"
                % (frozen, key)
            )


def git(*args):
    return subprocess.run(
        ["git", "-C", REPO, *args], capture_output=True, text=True
    ).stdout.strip()


def matches(path, pinned):
    full = os.path.join(REPO, path)
    if len(pinned) == 40:
        return git("rev-parse", "--verify", "-q", "HEAD:" + path) == pinned and not git(
            "status", "--porcelain", "--", path
        )
    if not os.path.isfile(full):
        return False
    with open(full, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest() == pinned


def problems():
    wrong, seen, count = [], set(), 0
    files = sorted(
        {p for g in FROZEN for p in glob.glob(g, root_dir=REPO, recursive=True)}
    )
    for frozen in files:
        with open(os.path.join(REPO, frozen), encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            continue
        for label, path, pinned in pins(frozen, data):
            count += 1
            moved = label in MOVED_ON.get(frozen, ("", []))[1]
            seen.add((frozen, label))
            if matches(path, pinned) == moved:
                wrong.append(
                    "%s: %s matches its pin in %s again: take it off MOVED_ON"
                    % (path, label, frozen)
                    if moved
                    else "%s no longer matches its pin in %s: a frozen study holds it. Undo the change to the file (put new "
                    "code in a new file); never edit the pin." % (path, frozen)
                )
    wrong += [
        "MOVED_ON names no pin, take it off: %s %s" % (frozen, label)
        for frozen, (_, labels) in MOVED_ON.items()
        for label in labels
        if (frozen, label) not in seen
    ]
    if not count:
        wrong.append("no pin found: the frozen files are not where FROZEN says")
    return wrong, count


def main():
    wrong, count = problems()
    for line in wrong:
        print(line)
    print("%d pins checked, %d problems" % (count, len(wrong)))
    sys.exit(1 if wrong else 0)


if __name__ == "__main__":
    main()
