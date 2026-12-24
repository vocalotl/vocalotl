"""Tests of the locked-list exclusion (bench/real/lists.py) and of the dev studies that use it. Standard library only.
Run: python3 -I bench/real/test_lists.py   (or pytest)"""

import glob, importlib.util, json, os, re, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
import lists  # noqa: E402


def load(rel):
    with open(os.path.join(REPO, rel), encoding="utf-8") as f:
        return json.load(f)


def mod(rel, name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(REPO, rel))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def test_every_locked_list_member_is_excluded():
    ids = lists.locked_ids()
    members = [
        load("bench/real/test_list.json")["libri_dev_clean"],
        load("bench/real/test_list.json")["vctk"],
        load("bench/real/test_list_v2.json")["libri_test_other"],
        load("bench/real/test_list_v2.json")["vctk"],
        load("bench/real/test_list_v3.json")["librispeech"],
        load("bench/real/m3b_test_list_v3.json")["libri"],
    ]
    cv = "bench/real/m3b_test_list_v3_commonvoice.json"
    if os.path.exists(os.path.join(REPO, cv)):  # private: data/private_files.py
        members.append(load(cv)["sex"])
    for m in members:
        assert m and set(m) <= ids


def test_every_json_list_is_locked_unless_declared_dev():
    names = {os.path.basename(p) for p in glob.glob(os.path.join(HERE, "*.json"))}
    locked = {os.path.basename(p) for p in lists.locked_files()}
    assert locked == names - set(lists.DEV_LISTS)
    assert set(lists.DEV_LISTS) <= names


def test_new_list_counts_as_locked_and_draw_exclusions_do_not():
    with tempfile.TemporaryDirectory() as d:
        with open(os.path.join(d, "new_list.json"), "w") as f:
            json.dump(
                {
                    "seed": 1,
                    "rule": "x",
                    "libri": {"11": "dev-clean"},
                    "vctk": ["p999"],
                    "excluded_vctk": ["p998"],
                    "sex": {"made-up": "F"},
                },
                f,
            )
        with open(os.path.join(d, lists.DEV_LISTS[0]), "w") as f:
            json.dump({"libri": {"22": "dev-clean"}}, f)
        assert lists.locked_ids(d) == {"11", "p999", "made-up"}


def test_libri_halves_reads_no_locked_speaker():
    lh = mod("bench/vq_sameday/libri_halves.py", "libri_halves")
    splits = load("data/splits/m3_speakers.json")
    el = lh.eligible(splits, {"dev-clean", "dev-other", "test-clean", "test-other"})
    assert not set(el) & lists.locked_ids()
    # the 2026-12-21 incident: 28 speakers of test_list.json and 27 of test_list_v2.json were eligible
    assert not set(el) & set(load("bench/real/test_list.json")["libri_dev_clean"])
    assert not set(el) & set(load("bench/real/test_list_v2.json")["libri_test_other"])
    assert len(el) == 76
    assert sum(v[0] == "F" for v in el.values()) == 40


def test_speaker_pickers_use_the_shared_helper():
    for rel in (
        "bench/vq_sameday/libri_halves.py",
        "bench/passages/extract_vctk_texts.py",
        "bench/m3/resynth/fetch_base.py",
    ):
        with open(os.path.join(REPO, rel), encoding="utf-8") as f:
            assert "lists.locked_ids()" in f.read(), rel


def test_no_workflow_passes_a_single_list_to_libri_halves():
    for p in glob.glob(os.path.join(REPO, ".github", "workflows", "*.yml")):
        with open(p, encoding="utf-8") as f:
            for line in f:
                if "libri_halves.py" in line and not line.lstrip().startswith("#"):
                    assert not re.search(r"bench/real/\S+\.json", line), (p, line)


if __name__ == "__main__":
    for k, v in list(globals().items()):
        if k.startswith("test_") and callable(v):
            v()
            print("ok", k)
