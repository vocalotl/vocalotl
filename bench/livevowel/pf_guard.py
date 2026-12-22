"""Scored-once guard of the live resonance phone and free-speech check (docs/research/prereg-live-vowels-phone-free.md). Standard library only.
   python3 -I bench/livevowel/pf_guard.py ARM SPLIT RUN_ATTEMPT RUN_ID RESULTS.md ARTIFACTS.json MODEL.bin FROZEN.json
ARTIFACTS.json: the `artifacts` list of the repository's Actions artifacts named live-reso-gate-score-confirm-ARM. Refuses (exit 1) a confirm
dispatch when: this is a re-run attempt (run_attempt > 1), a confirm score artifact of this arm exists from another run, the results doc
records the line `<ARM> arm confirm run (scored once):`, or the labeller's sha256 differs from frozen.json. Explore is refused only for the
last reason."""

import hashlib, json, re, sys


def refusals(arm, split, run_attempt, run_id, doc, artifacts, model_sha, frozen_sha):
    out = []
    if model_sha != frozen_sha:
        out.append(f"labeller sha256 {model_sha[:12]} differs from frozen.json {frozen_sha[:12]}")
    if split != "confirm":
        return out
    if int(run_attempt) > 1:
        out.append(f"run_attempt {run_attempt} > 1: a re-run of a confirm run is a second scoring")
    name = f"live-reso-gate-score-confirm-{arm}"
    prior = [a["workflow_run"]["id"] for a in artifacts if a.get("name") == name and str(a["workflow_run"]["id"]) != str(run_id)]
    if prior:
        out.append(f"a confirm score artifact of the {arm} arm exists from run {prior[0]}")
    if re.search(rf"^{re.escape(arm)} arm confirm run \(scored once\):", doc, re.M):
        out.append(f"the results doc records '{arm} arm confirm run (scored once):'")
    return out


def main(argv):
    arm, split, attempt, run_id, doc_p, art_p, model_p, frozen_p = argv
    try:
        doc = open(doc_p, encoding="utf-8").read()
    except FileNotFoundError:
        doc = ""
    sha = hashlib.sha256(open(model_p, "rb").read()).hexdigest()
    r = refusals(arm, split, attempt, run_id, doc, json.load(open(art_p)), sha, json.load(open(frozen_p))["model_sha256"])
    for x in r:
        print("refused: " + x)
    return 1 if r else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
