"""Scored-once guard of docs/research/prereg-live-breath5.md, run in the checkout root of the commit to be scored.
   python3 -I guard5.py check RUN_ATTEMPT            exit 1 when the confirm speakers may not be scored, or when anything cannot be read
   python3 -I guard5.py recover RUN_ATTEMPT RUN      the same for judging the stored lines of confirm run RUN once more
   python3 -I guard5.py selftest                     reads the same state, then puts in each reason to refuse: every one must be refused
The workflow takes this file from main, and what it compares with (frozen5.json, the registration, the results doc) is read from main
through the API, so a branch cannot bring its own. It runs before anything is prepared and again as the first step of the job that scores.
Refuses: a second attempt; a started or finished confirm run (Actions artifacts, and a marker in the private release that is written, once,
before anything is judged); a results doc that records the run; a frozen5.json whose sha256 is not the one the registration names last; a
frozen path that differs. The recovery rule: a run that wrote its marker but never made its figures visible (no figures artifact, no record)
may have its own stored lines judged once more, by the same frozen code; that writes a second marker, after which nothing runs.
GH_TOKEN reads this repository, DATA_TOKEN the private one; GITHUB_REPOSITORY, DATA_REPO and REL name them."""

import copy, hashlib, json, os, re, subprocess, sys

BEGUN, FIGURES = "live-breath5-confirm-started", "live-breath5-confirm"
STARTED, AGAIN = "confirm_started.txt", "confirm_recovered.txt"
RESULTS = "docs/research/live-breath5-results.md"
PREREG = "docs/research/prereg-live-breath5.md"
FROZEN = "bench/livebreath5/frozen5.json"
RECORD = re.compile(r"^Confirm run \(scored once\):", re.M)
NAMED = re.compile(r"^`frozen5\.json` sha256: `([0-9a-f]{64})`$", re.M)


def refusals(s, recover=None):
    """Why nothing may be scored; `recover`: the run whose stored lines would be judged once more."""
    out = []
    if s["attempt"] != 1:
        out.append("a second attempt of a run")
    if s["artifacts"][FIGURES]:
        out.append("a confirm run has shown its figures (artifact)")
    if AGAIN in s["assets"]:
        out.append("a confirm run has been judged once more (marker in the private release)")  # fmt: skip
    if recover is None:
        if s["artifacts"][BEGUN]:
            out.append("a confirm run has started (artifact)")
        if STARTED in s["assets"]:
            out.append("a confirm run has started (marker in the private release)")
    elif not recover.isdigit() or s["started_by"] != recover:
        out.append("the marker in the private release is not that run's")
    if RECORD.search(s["results"]):
        out.append("the results doc records the confirm run")
    named = NAMED.findall(s["prereg"])
    if not named or hashlib.sha256(s["frozen"]).hexdigest() != named[-1]:
        out.append("frozen5.json is not the one the registration names")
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
    found = {}
    for name in (BEGUN, FIGURES):
        r = need(gh(f"repos/{repo}/actions/artifacts?name={name}&per_page=100"))
        found[name] = [a["workflow_run"]["id"] for a in json.loads(r)["artifacts"]]
    url = f"repos/{os.environ['DATA_REPO']}/releases/tags/{os.environ['REL']}"
    rel = json.loads(need(gh(url, token="DATA_TOKEN")))["id"]
    url = f"repos/{os.environ['DATA_REPO']}/releases/{rel}/assets?per_page=100"
    rows = need(gh("--paginate", "--jq", '.[]|[.name,.id]|@tsv', url, token="DATA_TOKEN"))  # fmt: skip
    assets = dict(l.split("\t") for l in rows.decode().splitlines())
    started_by = None
    if STARTED in assets:
        url = f"repos/{os.environ['DATA_REPO']}/releases/assets/{assets[STARTED]}"
        r = gh("-H", "Accept: application/octet-stream", url, token="DATA_TOKEN")
        m = re.match(r"run (\d+), commit ", need(r).decode())
        started_by = m and m[1]
    if "locked.tsv" not in assets:
        raise SystemExit("refused: the private release cannot be read")
    trees = json.loads(frozen).get("trees", {})
    return dict(
        attempt=int(attempt),
        artifacts=found,
        assets=list(assets),
        started_by=started_by,
        results=on_main(RESULTS, optional=True).decode(),
        prereg=on_main(PREREG).decode(),
        frozen=frozen,
        now={p: git_id(p) for p in trees},
    )


def selftest(s):
    """[(fault, the refusals it adds)] on a copy of the state."""
    faults = {
        "second attempt": lambda x: x.update(attempt=2),
        "a started artifact": lambda x: x["artifacts"][BEGUN].append(1),
        "figures": lambda x: x["artifacts"][FIGURES].append(1),
        "the private marker": lambda x: x["assets"].append(STARTED),
        "judged once more": lambda x: x["assets"].append(AGAIN),
        "a recorded run": lambda x: x.update(
            results=x["results"] + "\nConfirm run (scored once): 1\n"
        ),
        "another frozen5.json": lambda x: x.update(frozen=x["frozen"] + b" "),
        "a changed path": lambda x: x["now"].update({next(iter(x["now"])): "0"}),
    }
    out = []
    begun = copy.deepcopy(s) | {"started_by": "7"}
    begun["assets"].append(STARTED)
    begun["artifacts"][BEGUN].append(7)
    for name, put in faults.items():
        x = copy.deepcopy(s)
        put(x)
        out.append((name, [r for r in refusals(x) if r not in refusals(s)]))
        if name not in ("a started artifact", "the private marker"):
            put(y := copy.deepcopy(begun))
            new = [r for r in refusals(y, "7") if r not in refusals(begun, "7")]
            out.append((name + ", recovery", new))
    out.append(("recovery without a started run", refusals(s, "7")))
    out.append(("recovery of another run", refusals(begun, "8")))
    return out


if __name__ == "__main__":
    if sys.argv[1] == "selftest":
        s = state(1)
        print("as it stands: " + ("; ".join(refusals(s)) or "may be scored"))
        got = selftest(s)
        for name, r in got:
            print(f"{name}: " + ("refused: " + "; ".join(r) if r else "NOT REFUSED"))
        sys.exit(0 if all(r for _, r in got) else 1)
    bad = refusals(state(sys.argv[2]), sys.argv[3] if sys.argv[1] == "recover" else None)  # fmt: skip
    print("\n".join("refused: " + b for b in bad) or "guard: may be scored")
    sys.exit(1 if bad else 0)
