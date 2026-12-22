"""Scored-once guard of docs/research/prereg-live-breath4.md: python3 -I bench/livebreath4/guard4.py RUN_ATTEMPT RUN_ID ARTIFACTS.json
Run in the checkout root. ARTIFACTS.json is the `artifacts` list of the Actions artifacts named live-breath4-confirm (made only once the
confirm speakers are scored). Refuses (exit 1) a confirm run on a second attempt, when such an artifact of another run exists, when the
results doc records it, and when a frozen path (frozen4.json, git ids) differs."""

import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ART, DOC = "live-breath4-confirm", "docs/research/live-breath4-results.md"
RECORD = re.compile(r"^Confirm run \(scored once\):", re.M)


def refusals(attempt, run_id, doc, artifacts, frozen, now):
    out = []
    if int(attempt) > 1:
        out.append("a second attempt of a confirm run")
    if any(
        a.get("name") == ART and str(a["workflow_run"]["id"]) != str(run_id)
        for a in artifacts
    ):
        out.append("a confirm artifact exists")
    if RECORD.search(doc):
        out.append("the results doc records the confirm run")
    if not frozen:
        out.append("nothing is frozen")
    return out + [
        f"{p} differs from the frozen one" for p, t in frozen.items() if now(p) != t
    ]


def git_id(path):
    r = subprocess.run(
        ["git", "rev-parse", "HEAD:" + path], capture_output=True, text=True
    )
    return r.stdout.strip() if r.returncode == 0 else None


def read(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return f.read()


if __name__ == "__main__":
    attempt, run_id, arts = sys.argv[1:]
    frozen = json.loads(read(os.path.join(HERE, "frozen4.json"), "{}")).get("trees", {})
    bad = refusals(
        attempt, run_id, read(DOC, ""), json.loads(read(arts, "[]")), frozen, git_id
    )
    print("\n".join("refused: " + b for b in bad) or "guard: may be scored")
    sys.exit(1 if bad else 0)
