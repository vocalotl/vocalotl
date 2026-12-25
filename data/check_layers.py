#!/usr/bin/env python3
"""The layers of docs/architecture.md, checked on the files of the checkout. Standard library and git only:

  python3 -I data/check_layers.py

1. Files under app/ name no raw data: of data/ only data/app/ and data/measures.json, of bench/ only the model file.
2. Raw field names of the cue tables are written in data/measures.*, crates/ and the files of PICKS only.
3. app/src types no preset, noise limit or recording-check limit a second time (very common numbers stay with review).

Every exception names one file and says why."""

import json
import os
import re
import subprocess
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODE = (".py", ".ts", ".svelte", ".mjs", ".js", ".sh", ".yml")
TEST = re.compile(r"\.test\.ts$|/testkit\.ts$|/test-setup\.ts$")

# rule 1: (file under app/, path it names): why
PATHS = {
    ("app/scripts/clips.mjs", "data/clips/selection.json"): (
        "the deploy check that the released clips are the ones chosen; no value of a voice"
    ),
    ("app/src/lib/heard.test.ts", "data/reference/heard.json"): (
        "checks the built table against the hand-run file it joins"
    ),
    ("app/src/lib/m3.test.ts", "bench/m3/FROZEN.json"): (
        "checks that the shipped model is the frozen one"
    ),
    ("app/src/lib/livepitch.test.ts", "bench/livepitch/frozen4.json"): (
        "checks the live tracker against its frozen setting"
    ),
}

# rule 2: file: why it may pick raw fields itself; a pair also names the only fields it may
PICKS = {
    "app/src/lib/dsp.ts": "the types of what dsp.wasm returns, under the crate's names",
    "app/src/lib/parseAnalysis.ts": "checks what dsp.wasm returns, field by field",
    "app/src/lib/parseAnalysis.test.ts": "removes and renames fields of a dsp.wasm result",
    "app/src/lib/analysis.ts": "the one place a dsp.wasm result becomes the app's values",
    "data/reference/build.py": (
        "hashes the inputs of Heard as, which the measurements alone do not cover",
        {"f0g_uncensored_frames", "scale_ci95"},
    ),
    "data/reference/test_build.py": "compares the built map voices with the table fields",
    "data/test_measures.py": "compares data/measures.py with the frozen feature code",
    "data/test_check_layers.py": "planted examples of each bug",
    "data/cues/public_ids.py": "names table columns in the rule for which columns may be published",
    "data/cues/test_cues.py": "made-up table rows",
    "bench/mapheard/map_heard.py": (
        "needs the resonance's range for its measurement error, which is no measurement",
        {"scale_ci95"},
    ),
    "bench/mapheard/test_map_heard.py": "made-up table rows",
    "bench/m3/features.py": "frozen model code",
    "bench/m3/test_m3.py": "tests of the frozen model on made-up rows",
    "bench/m3/test_round2.py": "tests of the frozen model on made-up rows",
    "bench/m3/test_score_locked.py": "tests of the frozen scoring on made-up rows",
    "bench/m3/tune.py": "the finished tuning of the frozen model",
    "bench/m3/resynth/make_reference.py": "finished resynthesis study",
    "bench/m3/resynth/resynth.py": "finished resynthesis study",
    "bench/cue_repeatability.py": "finished repeatability study, source of noise limits",
    "bench/test_cue_repeatability.py": "made-up sessions for that study",
    "bench/map_dimensions.py": "finished map-dimensions study, frozen",
    "bench/map_dimensions_2.py": "finished map-dimensions round 2, frozen",
    "bench/test_map_dimensions.py": "made-up sessions for that study",
    "bench/passages/score_shift.py": "finished passage study",
    "bench/pitch_sdc_dev.py": "finished pitch noise-limit study",
    "bench/pitch_sdc_load.py": "finished pitch noise-limit study",
    "bench/recfx/score.py": "finished recording-problems study, imported by later ones",
    "bench/recfx/test_score.py": "made-up takes for that study",
    "bench/voice_quality_compare.py": "finished voice-quality comparison",
    "bench/test_voice_quality_compare.py": "made-up sessions for that study",
    "bench/vq_multiday/test_bands.py": "made-up takes of a finished repeat study",
    "bench/vq_sameday/analyze.py": "finished same-day repeat study",
    "bench/vq_sameday/test_analyze.py": "made-up takes for that study",
    "data/validation/listening/select_items.py": "finished choice of listening-audit items",
    "data/validation/map_outliers/analyse.py": "finished map-outlier study",
    "data/validation/scripts/audio_merge.py": "finished table check on the v1 tables",
    "data/validation/scripts/band_check.py": "finished band check",
    "data/validation/scripts/f0_floor_check.py": "finished pitch-floor check",
    "data/validation/scripts/f0_gate_merge.py": "finished pitch-gate check",
    "data/validation/scripts/f0_refresh_merge.py": "finished pitch refresh",
    "data/validation/scripts/hum_sim_merge.py": "finished hum simulation",
    "data/validation/scripts/make_exclusions.py": "wrote exclusions.json, a frozen input of the model",
    "data/validation/scripts/pitch_vs_praat.py": "finished pitch comparison",
    "data/validation/scripts/select_f0_refresh.py": "finished pitch refresh",
    "data/validation/scripts/table_checks.py": "finished table check on the v1 tables",
    "data/validation/tests/test_validation.py": "tests of the finished table checks",
}
# table fields whose names are ordinary words
WORDS = {"scale", "criterion"}

# rule 3: (file under app/src, number): why
COPIES = {
    ("app/src/lib/compare.ts", "0.11"): (
        "a resonance step between example voices, not the noise limit of vowel brightness"
    ),
    ("app/src/lib/quality.ts", "-60"): (
        "the quiet limit is read at run time from no file; recordingrule.test.ts holds it to checks.rs"
    ),
}
# typed again everywhere for other reasons: whole numbers up to 20 and these
COMMON = {0.05, 0.25, 0.3, 0.5, 0.6, 0.8, 1.2, 90, 100, 150, 1000}
NEAR_LINES = 2

COMMENTS = {
    "c": re.compile(
        r"""("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(?<![:\\])//[^\n]*|/\*.*?\*/|<!--.*?-->""",
        re.S,
    ),
    "#": re.compile(
        r"""(\"\"\".*?\"\"\"|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(?<![^\s])#[^\n]*""",
        re.S,
    ),
}


def code_only(path, text):
    """The text without comments, line numbers kept."""
    kind = "#" if path.endswith((".py", ".sh", ".yml")) else "c"
    return COMMENTS[kind].sub(
        lambda m: m.group(1) or "\n" * m.group().count("\n"), text
    )


def line_of(text, at):
    return text.count("\n", 0, at) + 1


def raw_paths(files, data_entries):
    """Rule 1 findings: (file, line, path)."""
    named = re.compile(
        r"""['"`](?:\.\./)*((?:data|bench|eval_human|spikes)/[^'"`\s]*)"""
    )
    for path, text in files.items():
        if not path.startswith("app/") or not (
            path.endswith(CODE)
            or re.search(r"/(package|tsconfig[^/]*)\.json$", "/" + path)
        ):
            continue
        code = code_only(path, text)
        for m in named.finditer(code):
            target = m.group(1)
            top, _, rest = target.partition("/")
            first = rest.split("/")[0].split("$")[0]
            if top == "data" and (
                target.startswith("data/app/")
                or target == "data/measures.json"
                or first not in data_entries
            ):
                continue
            if target == "bench/m3/m3_model.json":
                continue
            yield path, line_of(code, m.start()), target


def field_picks(files, names):
    """Rule 2 findings: (file, line, field)."""
    if not names:
        return
    wanted = re.compile(r"(?<![\w])(%s)(?![\w])" % "|".join(sorted(names)))
    for path, text in files.items():
        if not path.endswith(CODE) or path.startswith(
            ("crates/", "spikes/", "docs/", "data/measures.", "data/check_layers.py")
        ):
            continue
        code = code_only(path, text)
        for m in wanted.finditer(code):
            yield path, line_of(code, m.start()), m.group(1)


def number(v):
    """A pattern for the number as typed in code or text; "95% range" is a confidence level, not a value."""
    forms = [re.escape(("%f" % v).rstrip("0").rstrip("."))]
    if v == 0.0005:
        forms.append("5e-4")
    return re.compile(
        r"(?<![\w.#])(?:%s)(?:\.0+)?(?![\w]|\.\d)(?!\s?%% range)" % "|".join(forms)
    )


def common(v):
    return abs(v) in COMMON or (v == int(v) and 0 <= abs(v) <= 20)


def limits(measures, constants, checks_rs):
    """(single numbers to look for, sets of which two together are a copy)."""
    block = re.search(r"THRESHOLDS_JSON: &str = concat!\((.*?)\);", checks_rs, re.S)
    typed = block.group(1).replace('\\"', '"')
    singles = {
        float(v) for v in re.findall(r'":(-?[\d.]+)', typed)
    } | {float(m["noise"]["value"]) for m in measures["measures"].values()}
    singles |= {float(v) for v in measures["passage"].values()}
    pitch, resonance = (
        sorted({v for ends in constants[key].values() for v in ends})
        for key in ("pitch_presets_hz", "resonance_presets_scale")
    )
    sets = {
        "pitch preset": pitch,
        "resonance preset": resonance,
        "resonance preset in percent": [round(100 * v) for v in resonance],
    }
    return sorted(v for v in singles if not common(v)), sets


def typed_copies(files, singles, sets):
    """Rule 3 findings: (file, line, number, what it copies)."""
    for path, text in files.items():
        if not (
            path.startswith("app/src/") and path.endswith((".ts", ".svelte"))
        ) or TEST.search(path):
            continue
        code = code_only(
            path,
            re.sub(
                r"<style.*?</style>",
                lambda m: "\n" * m.group().count("\n"),
                text,
                flags=re.S,
            ),
        ).replace("\u2212", "-")
        for v in singles:
            for m in number(v).finditer(code):
                yield path, line_of(code, m.start()), "%g" % v, "limit"
        for what, values in sets.items():
            hits = sorted(
                (line_of(code, m.start()), "%g" % v)
                for v in values
                for m in number(v).finditer(code)
            )
            for (line, v), (next_line, other) in zip(hits, hits[1:]):
                if v != other and next_line - line <= NEAR_LINES:
                    yield path, line, v, what
                    yield path, next_line, other, what


def checkout():
    """{path: text} of the files git knows or would add."""
    names = subprocess.run(
        ["git", "-C", REPO, "ls-files", "-co", "--exclude-standard", "-z"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.split("\0")
    files = {}
    for path in names:
        full = os.path.join(REPO, path)
        if (path.endswith(CODE) or path.startswith("app/") and path.endswith(".json")) and os.path.isfile(full):
            with open(full, encoding="utf-8") as f:
                files[path] = f.read()
    return files


def read(path):
    with open(os.path.join(REPO, path), encoding="utf-8") as f:
        return f.read()


def raw_names():
    """The field names of the current cue tables."""
    names = set()
    folder = os.path.join(REPO, "data", "cues")
    for table in os.listdir(folder):
        if table.endswith(".speakers.v3.jsonl"):
            with open(os.path.join(folder, table), encoding="utf-8") as f:
                names |= set(json.loads(f.readline())["cues"])
    return names - WORDS


def check(files):
    """The findings as lines that say what to do."""
    wrong, used = [], set()

    def found(exceptions, key, message):
        if key in exceptions:
            used.add((id(exceptions), key))
        else:
            wrong.append(message)

    for path, line, target in raw_paths(files, set(os.listdir(os.path.join(REPO, "data")))):
        found(
            PATHS,
            (path, target),
            "%s:%d: names %s. The app reads data/app/, data/measures.json, the model file and the crates only: have "
            "data/reference/build.py or data/evidence/build.py write what it needs into data/app/." % (path, line, target),
        )
    for path, line, field in field_picks(files, raw_names()):
        only = PICKS.get(path)
        found(
            PICKS if not isinstance(only, tuple) or field in only[1] else {},
            path,
            "%s:%d: picks the raw field %s. Read the measurement through data/measures.py or app/src/lib/measures.ts, "
            "which take the field from data/measures.json." % (path, line, field),
        )
    singles, sets = limits(
        json.loads(read("data/measures.json")),
        json.loads(read("data/app/constants.json")),
        read("crates/dsp/src/checks.rs"),
    )
    for path, line, value, what in typed_copies(files, singles, sets):
        found(
            COPIES,
            (path, value),
            "%s:%d: %s is typed here and is a current %s. Take it from data/app/constants.json, data/measures.json or "
            "crates/dsp/src/checks.rs (thresholds.json); if it is another number, name it in COPIES with the reason."
            % (path, line, value, what),
        )
    for name, exceptions in (("PATHS", PATHS), ("PICKS", PICKS), ("COPIES", COPIES)):
        wrong += [
            "data/check_layers.py: %s still lists %s, which has nothing to except any more: take it off." % (name, key)
            for key in exceptions
            if (id(exceptions), key) not in used
        ]
    return list(dict.fromkeys(wrong))


def main():
    wrong = check(checkout())
    for line in wrong:
        print(line)
    if wrong:
        sys.exit("%d problems (docs/architecture.md, \"Rules\")" % len(wrong))
    print("layers ok")


if __name__ == "__main__":
    main()
