# Reference clips (playable voices on the app's map)

The map's reference speakers can be played: tap or click a dot (or press Enter on a dot selected with the arrow keys), or use
"Voices near you" (the five nearest speakers with a clip). One clip per speaker (one or several joined utterances), **LibriSpeech and VCTK only** (CC BY 4.0).
Common Voice is never playable (Mozilla Data Collective terms forbid re-hosting). Credit: `ATTRIBUTION.md` and the app's
"How are these measured?" disclosure.

## Which voices, which clip

Every voice on the map has one clip. The rule is the same for every voice, reads no gender label and has no hand picking (`select.py`, tests in
`test_select.py`). It was chosen after the map-outlier study (`docs/research/map-outliers.md`) had shown its effect on pitch.

1. A voice's clean utterances: status ok, no clipped samples, signal-to-noise ratio known (utterance tables, release `cues-v3`).
2. Acceptable: at most twice the noise power (3.01 dB) of the voice's median clean utterance. Not "near the best": the ratio has outliers of up
   to 100 dB at the top.
3. A run is one or several consecutive acceptable utterances, in order, of one chapter (LibriSpeech), joined with gaps of 0.3 s, **8 to 15 s** long.
4. **Pitch**: the run's median pitch is within **1 semitone** of the voice's dot. It is the same speech-gated pitch the dot shows, read through
   `data/measures.py`; for several parts it is the median of theirs, weighted by voiced time.
5. **Same voice**: every part sounds like the voice's other recordings: the cosine of its speaker embedding (ECAPA-TDNN) to the mean of about 10
   (VCTK 24) other utterances is at least **0.511**, the limit the corpus checks use (`data/validation/README.md`). `match.py` measures it, `match.json` holds it.
6. Of the runs that pass, the longest wins (lengths within one second count as equal), then the higher mean signal-to-noise ratio, then the lower
   id. VCTK: runs of the Rainbow Passage (utterances 006 to 024) come first, and among equally long ones the earliest.
7. A voice without any run by rules 1 to 4 may also use utterances with up to 0.1 % clipped samples and runs with under 2 s of voicing (`lenient` in
   the selection). This was added when a few voices had none.

Result (1,976 voices): 1,639 clips are one utterance, 229 two, 86 three, 22 four. Length: median 14.5 s, quartiles 14.3 and 14.8, shortest 8.9 s. 11 voices
take a later run because a part of a better one sounds like another voice; a few need rule 7.

`selection.json` holds the result: the parts, their signal-to-noise ratios, the length with gaps, and the pitch in semitones re 100 Hz. To make it again:

```
python3 -I data/clips/select.py librispeech.utterances.v3.jsonl.gz vctk.utterances.v3.jsonl.gz
```

If it stops at a part that was not measured, run `clips.yml` with `step=match`, download the `match-*` artifacts and run `match.py merge` on them.

## Audio

Joined parts are normalised together: two-pass EBU R128 `loudnorm` (ffmpeg, linear mode): integrated loudness -18 LUFS, true peak -1.5 dBTP, LRA 11. Mono. Two formats
(`build.py`): Opus in WebM at 24 kbit/s and AAC-LC in MP4 at 24 kbit/s with `faststart`. The app uses `canPlayType('audio/webm; codecs="opus"')`
to choose; a load error of the Opus file retries once with AAC. Opus is the smaller and better format, but Safari plays Opus-in-WebM
only from 17.4 (iOS 17.4 for iPhone, documentation, not tested here) and older Safari must get AAC. Each format is one full clip set
(sizes in the release's `clips.json`).

## Build and hosting

`.github/workflows/clips.yml` (manual, `step=clips`) first checks that `selection.json` is what the rule gives. Then it downloads the LibriSpeech
parquet shards and reads the VCTK zip, extracts the chosen utterances, joins and encodes them, and publishes a release with `clips-webm.tar`,
`clips-m4a.tar` and `clips.json`. The release is `RELEASE` in `select.py`, now `clips-v3`; `selection.json` passes the name on. A new selection takes a
new name: a release is never overwritten, and the site changes from one set to the next in one commit.

`pages.yml` unpacks the release into `app/public/clips/` before the build and checks that the clips are the chosen ones, by parts and length. They are
deployed with the site, never committed, and fetched only when played.
