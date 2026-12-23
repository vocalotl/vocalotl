"""Scored-once guard of docs/research/prereg-live-breath4.md, run in the checkout root of the commit to be scored.
   python3 -I guard4.py check RUN_ATTEMPT     exit 1 when the confirm speakers may not be scored, or when anything cannot be read
   python3 -I guard4.py selftest              reads the same state, then puts in each reason to refuse: every one must be refused
The workflow takes this file from main, and what it compares with (frozen4.json, the registration, the results doc) is read from main
through the API, so a branch cannot bring its own. It runs before anything is prepared and again as the first step of the job that scores.
Refuses: a second attempt; a started or finished confirm run (Actions artifacts, and a marker in the private release that is written, once,
before anything is judged); a results doc that records the run; a frozen4.json whose sha256 is not the one the registration names last; a
frozen path that differs. GH_TOKEN reads this repository, DATA_TOKEN the private one; GITHUB_REPOSITORY, DATA_REPO and REL name them."""

import copy, hashlib, json, os, re, subprocess, sys

MARKERS = ("live-breath4-confirm-started", "live-breath4-confirm")
STARTED = "confirm_started.txt"
RESULTS = "docs/research/live-breath4-results.md"
PREREG = "docs/research/prereg-live-breath4.md"
FROZEN = "bench/livebreath4/frozen4.json"
RECORD = re.compile(r"^Confirm run \(scored once\):", re.M)
NAMED = re.compile(r"^`frozen4\.json` sha256: `([0-9a-f]{64})`$", re.M)


def refusals(s):
    out = []
    if s["attempt"] != 1:
        out.append("a second attempt of a run")
    if s["artifacts"]:
        out.append("a confirm run has started or finished (artifact)")
    if STARTED in s["assets"]:
        out.append("a confirm run has started (marker in the private release)")
    if RECORD.search(s["results"]):
        out.append("the results doc records the confirm run")
    named = NAMED.findall(s["prereg"])
    if not named or hashlib.sha256(s["frozen"]).hexdigest() != named[-1]:
        out.append("frozen4.json is not the one the registration names")
    trees = json.loads(s["frozen"] or b"{}").get("trees", {})
    if not trees:
        out.append("nothing is frozen")
    return out + [
        f"{p} differs from the frozen one"
        for p, t in trees.items()
        if s["now"].get(p) != t
    ]


def gh(*args, token="GH_TOKEN"):
    env = {**os.environ, "GH_TOKEN": os.environ[token]}
    return subprocess.run(["gh", "api", *args], capture_output=True, env=env)


def need(r):
    if r.returncode:
        raise SystemExit("refused: the state cannot be read")
    return r.stdout


def on_main(path, optional=False):
    url = f"repos/{os.environ['GITHUB_REPOSITORY']}/contents/{path}?ref=main"
    r = gh("-H", "Accept: application/vnd.github.raw", url)
    if optional and r.returncode and b"HTTP 404" in r.stderr:
        return b""
    return need(r)


def git_id(path):
    r = subprocess.run(
        ["git", "rev-parse", "HEAD:" + path], capture_output=True, text=True
    )
    return r.stdout.strip() if r.returncode == 0 else None


def state(attempt):
    repo, frozen = os.environ["GITHUB_REPOSITORY"], on_main(FROZEN)
    found = []
    for name in MARKERS:
        r = need(gh(f"repos/{repo}/actions/artifacts?name={name}&per_page=100"))
        found += [a["workflow_run"]["id"] for a in json.loads(r)["artifacts"]]
    url = f"repos/{os.environ['DATA_REPO']}/releases/tags/{os.environ['REL']}"
    rel = json.loads(need(gh(url, token="DATA_TOKEN")))["id"]
    url = f"repos/{os.environ['DATA_REPO']}/releases/{rel}/assets?per_page=100"
    assets = (
        need(gh("--paginate", "--jq", ".[].name", url, token="DATA_TOKEN"))
        .decode()
        .split()
    )
    if "locked.tsv" not in assets:
        raise SystemExit("refused: the private release cannot be read")
    trees = json.loads(frozen).get("trees", {})
    return dict(
        attempt=int(attempt),
        artifacts=found,
        assets=assets,
        results=on_main(RESULTS, optional=True).decode(),
        prereg=on_main(PREREG).decode(),
        frozen=frozen,
        now={p: git_id(p) for p in trees},
    )


def selftest(s):
    """[(fault, the refusals it adds)] on a copy of the state."""
    faults = {
        "second attempt": lambda x: x.update(attempt=2),
        "a started artifact": lambda x: x["artifacts"].append(1),
        "the private marker": lambda x: x["assets"].append(STARTED),
        "a recorded run": lambda x: x.update(
            results=x["results"] + "\nConfirm run (scored once): 1\n"
        ),
        "another frozen4.json": lambda x: x.update(frozen=x["frozen"] + b" "),
        "a changed path": lambda x: x["now"].update({next(iter(x["now"])): "0"}),
    }
    out = []
    for name, put in faults.items():
        x = copy.deepcopy(s)
        put(x)
        out.append((name, [r for r in refusals(x) if r not in refusals(s)]))
    return out


if __name__ == "__main__":
    if sys.argv[1] == "selftest":
        s = state(1)
        print("as it stands: " + ("; ".join(refusals(s)) or "may be scored"))
        got = selftest(s)
        for name, r in got:
            print(f"{name}: " + ("refused: " + "; ".join(r) if r else "NOT REFUSED"))
        sys.exit(0 if all(r for _, r in got) else 1)
    bad = refusals(state(sys.argv[2]))
    print("\n".join("refused: " + b for b in bad) or "guard: may be scored")
    sys.exit(1 if bad else 0)
