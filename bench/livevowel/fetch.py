"""Audio of stage B of the live vowel research: python3 bench/livevowel/fetch.py bench/livevowel/speakers.json SET WORK SHARD/N
SET = explore or confirm. Writes the stage-B speakers of that set (LibriSpeech train-clean-360) as a temporary list and runs
bench/live/fetch.py on it unchanged: per speaker one chapter, 12 utterances (take A = first 4, take B = other 8), WORLD copies of the first 4
utterances of B (envelope x0.90, 0.95, 1.05, 1.10; F0 x0.70, x1.40). No audio leaves the runner."""

import json, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../live"))
import fetch  # noqa: E402  (bench/live/fetch.py)

lst, st, work, shard = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
d = json.load(open(lst))
assert st in ("explore", "confirm")
spk = [s for sex in ("F", "M") for s in d["B"][st][sex]]
os.makedirs(work, exist_ok=True)
tmp = os.path.join(work, "speakers_set.json")
json.dump({"sex": {s: d["sex"][s] for s in spk}}, open(tmp, "w"))
sys.argv = [sys.argv[0], tmp, work, shard] + sys.argv[5:]
fetch.main()
