"""Guard of the whole-vowel study (docs/research/prereg-live-vowels-3.md). Standard library only; run in a checkout.
   python3 -I bench/livevowel/w3_guard.py confirm ARM RUN_ATTEMPT RUN_ID RESULTS.md ARTIFACTS.json MODEL.bin
   python3 -I bench/livevowel/w3_guard.py freeze MODEL.bin NOTE     writes w3_frozen.json (git objects of HEAD)
A confirm run is refused (exit 1) when w3_frozen.json is missing or names another labeller, a frozen file differs, this is a re-run attempt, a
confirm score of the arm exists from another run, or the results doc records `<ARM> arm confirm run (scored once):`."""

import hashlib, json, os, re, subprocess, sys

FROZEN = "bench/livevowel/w3_frozen.json"
TREES = [
    "crates/align/src",
    "crates/align/models",
    "crates/align/Cargo.toml",
    "crates/dsp/src",
    "crates/pipeline/src",
    "bench/livevowel/whole",
    "bench/livevowel/w3_eval.py",
    "bench/livevowel/w3_data.py",
    "bench/livevowel/w3_guard.py",
    "bench/livevowel/w3_speakers.json",
    ".github/workflows/live-vowel3.yml",
    "docs/research/prereg-live-vowels-3.md",
]
ARMS = ("phone", "clean", "free", "held")


def refusals(arm, attempt, run_id, doc, artifacts, model_sha, frozen, objects):
    """objects: {path: git object id at HEAD} for the frozen paths."""
    if arm not in ARMS:
        return [f"no confirm arm {arm}"]
    if not frozen:
        return [f"{FROZEN} is missing: freeze after explore, before confirm"]
    out = []
    if model_sha != frozen["model_sha256"]:
        out.append(f"labeller {model_sha[:12]}, frozen {frozen['model_sha256'][:12]}")
    out += [
        f"{p} differs from its frozen object"
        for p, o in sorted(frozen["trees"].items())
        if objects.get(p) != o
    ]
    if int(attempt) > 1:
        out.append(f"run_attempt {attempt} > 1: a second scoring")
    prior = [
        a["workflow_run"]["id"]
        for a in artifacts
        if a.get("name") == f"w3-confirm-{arm}"
        and str(a["workflow_run"]["id"]) != str(run_id)
    ]
    if prior:
        out.append(f"a confirm score of the {arm} arm exists from run {prior[0]}")
    if re.search(
        rf"^{re.escape(arm)} arm confirm run \(scored once\):", doc, re.MULTILINE
    ):
        out.append(f"the results doc records the {arm} arm's confirm run")
    return out


def objects(paths):
    git = lambda p: subprocess.run(
        ["git", "rev-parse", "HEAD:" + p], capture_output=True, text=True
    ).stdout.strip()
    return {p: git(p) for p in paths}


def sha(p):
    with open(p, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def main(a):
    if a[0] == "freeze":
        d = dict(note=a[2], model_sha256=sha(a[1]), trees=objects(TREES))
        assert all(d["trees"].values()), d["trees"]
        with open(FROZEN, "w") as f:
            f.write(json.dumps(d, indent=1) + "\n")
        return
    arm, attempt, run_id, doc_p, art_p, model_p = a[1:]

    def read(p):
        if not os.path.exists(p):
            return ""
        with open(p, encoding="utf-8") as f:
            return f.read()

    frozen = json.loads(read(FROZEN) or "null")
    r = refusals(
        arm,
        attempt,
        run_id,
        read(doc_p),
        json.loads(read(art_p)),
        sha(model_p),
        frozen,
        objects(frozen["trees"]) if frozen else {},
    )
    print("\n".join("refused: " + x for x in r) or "guard: ok")
    raise SystemExit(1 if r else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
