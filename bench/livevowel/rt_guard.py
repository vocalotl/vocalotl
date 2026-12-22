"""Guard of the live resonance retraining study (docs/research/prereg-live-vowels-2.md). Standard library only; run in a checkout.
   python3 -I bench/livevowel/rt_guard.py SPLIT ARM RUN_ATTEMPT RUN_ID RESULTS.md ARTIFACTS.json MODEL.bin FROZEN.json
ARTIFACTS.json: the repository's Actions artifacts named live-reso2-score-confirm-ARM. A confirm run is refused (exit 1) when: the arm is free
(no confirm speakers in this study); FROZEN.json is missing, names no window or another labeller; a file differs from its frozen git
object; this is a re-run attempt; a confirm score of the arm exists from another run; the results doc records
`<ARM> arm confirm run (scored once):`. Explore needs only the frozen file to be absent (nothing is explored after the freeze)."""

import hashlib, json, os, re, subprocess, sys


def refusals(split, arm, attempt, run_id, doc, artifacts, model_sha, frozen, objects):
    """objects: {path: git object id at HEAD} for the frozen paths."""
    if split == "explore":
        return ["explore after the freeze"] if frozen else []
    if split != "confirm" or arm not in ("phone", "clean"):
        return [f"no confirm run for split {split}, arm {arm}"]
    if not frozen:
        return ["rt_frozen.json is missing: freeze after explore, before confirm"]
    out = []
    if not frozen["windows_s"].get("read"):
        out.append("no window passed on explore")
    if model_sha != frozen["model_sha256"]:
        out.append(f"labeller sha256 {model_sha[:12]} differs from the frozen {frozen['model_sha256'][:12]}")
    out += [f"{p} differs from its frozen object" for p, o in sorted(frozen["trees"].items()) if objects.get(p) != o]
    if int(attempt) > 1:
        out.append(f"run_attempt {attempt} > 1: a re-run of a confirm run is a second scoring")
    prior = [a["workflow_run"]["id"] for a in artifacts
             if a.get("name") == f"live-reso2-score-confirm-{arm}" and str(a["workflow_run"]["id"]) != str(run_id)]
    if prior:
        out.append(f"a confirm score of the {arm} arm exists from run {prior[0]}")
    if re.search(rf"^{re.escape(arm)} arm confirm run \(scored once\):", doc, re.M):
        out.append(f"the results doc records '{arm} arm confirm run (scored once):'")
    return out


def main(argv):
    split, arm, attempt, run_id, doc_p, art_p, model_p, frozen_p = argv
    read = lambda p: open(p, encoding="utf-8").read() if os.path.exists(p) else ""
    frozen = json.loads(read(frozen_p) or "null")
    git = lambda p: subprocess.run(["git", "rev-parse", "HEAD:" + p], capture_output=True, text=True).stdout.strip()
    r = refusals(split, arm, attempt, run_id, read(doc_p), json.loads(read(art_p) or "[]"), hashlib.sha256(open(model_p, "rb").read()).hexdigest(),
                 frozen, {p: git(p) for p in (frozen or {}).get("trees", {})})
    for x in r:
        print("refused: " + x)
    return 1 if r else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
