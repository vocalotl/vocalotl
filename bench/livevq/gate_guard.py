"""Scored-once guard of the live speech-gate study's confirm split (docs/research/prereg-live-vq-gate.md). Standard library only.
   python3 -I bench/livevq/gate_guard.py SPLIT RUN_ATTEMPT RUN_ID RESULTS.md ARTIFACTS.json
ARTIFACTS.json is the `artifacts` list of the repository's Actions artifacts named live-vq-gate-score-confirm (an artifact exists only
after a score job finished). Refuses (exit 1) a confirm dispatch when: this is a re-run attempt (run_attempt > 1), an artifact of
another run exists, or the results doc records the line `Confirm runs (scored once):`. Explore is never refused."""

import json, re, sys

RECORD = re.compile(r"^Confirm runs \(scored once\):", re.M)


def refusals(split, run_attempt, run_id, doc, artifacts):
    if split != "confirm":
        return []
    out = []
    if int(run_attempt) > 1:
        out.append(
            f"run_attempt {run_attempt} > 1: a re-run of a confirm run is a second scoring"
        )
    prior = [
        a["workflow_run"]["id"]
        for a in artifacts
        if a.get("name") == "live-vq-gate-score-confirm"
        and str(a["workflow_run"]["id"]) != str(run_id)
    ]
    if prior:
        out.append(f"a confirm score artifact exists from run {prior[0]}")
    if RECORD.search(doc):
        out.append("the results doc records 'Confirm runs (scored once):'")
    return out


def main(argv):
    split, attempt, run_id, doc_p, art_p = argv
    r = refusals(
        split,
        attempt,
        run_id,
        open(doc_p, encoding="utf-8").read(),
        json.load(open(art_p)),
    )
    for x in r:
        print("refused: " + x)
    return 1 if r else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
