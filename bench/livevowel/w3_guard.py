"""Scored-once guard of docs/research/prereg-live-vowels-3.md, one confirm run per arm. Standard library only; run in the checkout root of the commit
to be scored.
   python3 -I w3_guard.py check ARM MODEL.bin RUN_ATTEMPT     exit 1 when the arm may not be scored, or when anything cannot be read
   python3 -I w3_guard.py selftest ARM MODEL.bin              reads the same state, then puts in each reason to refuse: every one must be refused
   python3 -I w3_guard.py freeze MODEL.bin NOTE               writes w3_frozen.json: labeller, git objects of HEAD, sha256 of the confirm streams
The workflow takes this file from main, and what it compares with (w3_frozen.json, the registration, the results doc) is read from main through the
API. It runs first in the scoring job and again just before the marker. Refuses: a second attempt; a started or finished confirm run of the arm
(Actions artifact; a marker in the private release, written once before anything is judged); a results doc that records it; a w3_frozen.json that is
not the one the registration names last; another labeller; a frozen path or a confirm stream that differs. GH_TOKEN reads this repository,
DATA_TOKEN the private one; GITHUB_REPOSITORY, DATA_REPO and REL name them."""

import copy, hashlib, json, os, re, subprocess, sys

FROZEN = "bench/livevowel/w3_frozen.json"
PREREG = "docs/research/prereg-live-vowels-3.md"
RESULTS = "docs/research/live-vowels-3-results.md"
NAMED = re.compile(r"^`w3_frozen\.json` sha256: `([0-9a-f]{64})`$", re.M)
TREES = [
    "crates/align/src",
    "crates/align/models",
    "crates/align/Cargo.toml",
    "crates/align/train/classes.json",
    "crates/dsp/src",
    "crates/dsp/Cargo.toml",
    "crates/pipeline/src",
    "crates/pipeline/Cargo.toml",
    "bench/livevowel/whole",
    "bench/livevowel/w3_eval.py",
    "bench/livevowel/w3_criteria.py",
    "bench/livevowel/w3_groups.py",
    "bench/livevowel/w3_data.py",
    "bench/livevowel/w3_guard.py",
    "bench/livevowel/w3_speakers.json",
    ".github/workflows/live-vowel3.yml",
]
ARMS = ("phone", "clean", "free", "held")


def started(arm):
    return f"w3_confirm_started_{arm}.txt"


def refusals(s):
    arm, out = s["arm"], []
    if arm not in ARMS:
        return [f"no confirm arm {arm}"]
    frozen = json.loads(s["frozen"] or b"{}")
    if s["attempt"] != 1:
        out.append("a second attempt of a run")
    if s["artifacts"]:
        out.append(f"a confirm score of the {arm} arm exists (artifact)")
    if started(arm) in s["assets"]:
        out.append(f"scoring the {arm} arm has started (marker)")
    if re.search(rf"^{arm} arm confirm run \(scored once\):", s["results"], re.M):
        out.append(f"the results doc records the {arm} arm's confirm run")
    named = NAMED.findall(s["prereg"])
    if not named or hashlib.sha256(s["frozen"]).hexdigest() != named[-1]:
        out.append("w3_frozen.json is not the one the registration names")
    if s["model"] != frozen.get("model_sha256"):
        out.append("another labeller than the frozen one")
    if not frozen.get("trees"):
        out.append("nothing is frozen")
    out += [
        f"{p} differs from the frozen one"
        for p, o in sorted(frozen.get("trees", {}).items())
        if s["now"].get(p) != o
    ]
    mine = lambda d: {k: v for k, v in d.items() if stream_of(k) == arm}
    want = mine(frozen.get("streams", {}))
    if not want or want != mine(s["assets"]):
        out.append(f"the {arm} streams are not the frozen ones")
    return out


def stream_of(name):
    m = re.match(r"streams_confirm_([a-z]+)[_.].*tar$", name)
    return m and m.group(1)


def gh(*args, token="GH_TOKEN"):
    env = {**os.environ}
    if token in env:
        env["GH_TOKEN"] = env[token]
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


def assets():
    """{name: digest} of the private release."""
    repo = f"repos/{os.environ['DATA_REPO']}/releases"
    rel = json.loads(need(gh(f"{repo}/tags/{os.environ['REL']}", token="DATA_TOKEN")))
    url = f"{repo}/{rel['id']}/assets?per_page=100"
    r = need(
        gh("--paginate", "--jq", ".[]|[.name,.digest]|@tsv", url, token="DATA_TOKEN")
    )
    out = dict(l.split("\t") for l in r.decode().splitlines())
    if "lv3_speakers.txt" not in out:
        raise SystemExit("refused: the private release cannot be read")
    return out


def objects(paths):
    git = lambda p: subprocess.run(
        ["git", "rev-parse", "HEAD:" + p], capture_output=True, text=True
    )
    return {
        p: r.stdout.strip() if r.returncode == 0 else None
        for p, r in ((p, git(p)) for p in paths)
    }


def sha(p):
    with open(p, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def state(arm, model, attempt):
    frozen = on_main(FROZEN)
    url = f"repos/{os.environ['GITHUB_REPOSITORY']}/actions/artifacts?name=w3-confirm-{arm}&per_page=100"
    return dict(
        arm=arm,
        attempt=int(attempt),
        artifacts=[a["id"] for a in json.loads(need(gh(url)))["artifacts"]],
        assets=assets(),
        results=on_main(RESULTS, optional=True).decode(),
        prereg=on_main(PREREG).decode(),
        frozen=frozen,
        model=sha(model),
        now=objects(json.loads(frozen).get("trees", {})),
    )


def selftest(s):
    """[(fault, the refusals it adds)] on a copy of the state."""
    arm = s["arm"]
    stream = next(k for k in s["assets"] if stream_of(k) == arm)
    faults = {
        "second attempt": lambda x: x.update(attempt=2),
        "a score's artifact": lambda x: x["artifacts"].append(1),
        "the private marker": lambda x: x["assets"].update({started(arm): "x"}),
        "a recorded run": lambda x: x.update(
            results=x["results"] + f"\n{arm} arm confirm run (scored once): 1\n"
        ),
        "another w3_frozen.json": lambda x: x.update(frozen=x["frozen"] + b" "),
        "another labeller": lambda x: x.update(model="0"),
        "a changed path": lambda x: x["now"].update({next(iter(x["now"])): "0"}),
        "a changed stream": lambda x: x["assets"].update({stream: "0"}),
        "a missing stream": lambda x: x["assets"].pop(stream),
    }
    out = []
    for name, put in faults.items():
        x = copy.deepcopy(s)
        put(x)
        out.append((name, [r for r in refusals(x) if r not in refusals(s)]))
    return out


def freeze(model, note):
    d = dict(
        note=note,
        model_sha256=sha(model),
        trees=objects(TREES),
        streams={k: v for k, v in sorted(assets().items()) if stream_of(k)},
    )
    assert all(d["trees"].values()), d["trees"]
    assert {stream_of(k) for k in d["streams"]} == set(ARMS), d["streams"]
    assert all(v.startswith("sha256:") for v in d["streams"].values())
    with open(FROZEN, "w") as f:
        f.write(json.dumps(d, indent=1) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "freeze":
        freeze(*a[1:])
    elif a[0] == "selftest":
        s = state(a[1], a[2], 1)
        print("as it stands: " + ("; ".join(refusals(s)) or "may be scored"))
        got = selftest(s)
        for name, r in got:
            print(f"{name}: " + ("refused: " + "; ".join(r) if r else "NOT REFUSED"))
        sys.exit(0 if all(r for _, r in got) and not refusals(s) else 1)
    else:
        bad = refusals(state(*a[1:]))
        print("\n".join("refused: " + b for b in bad) or "guard: may be scored")
        sys.exit(1 if bad else 0)
