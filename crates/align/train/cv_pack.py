"""Common Voice part of the live vowel labeller's training data (docs/research/prereg-live-vowels-2.md). Private audio: runs in a job, its
output goes only to the private release. Prints counts only.

  cv_pack.py corpus --list LIST.txt --work CV_WORK --out DIR
      CV_WORK: `crates/pipeline/adapters/commonvoice.py --sessions` output of the listed speakers; LIST.txt: bench/livevowel/rt_pick.py lines of
      the splits train and check. Per speaker up to CLIPS clips, taken in turn from its sessions (clip order within a session), 16 kHz FLAC as
      DIR/corpus/<speaker>/<speaker>-<nn>.flac with a .lab (lower-case text): the Montreal Forced Aligner's corpus layout.
  cv_pack.py pack --list LIST.txt --labels LABELS.parquet --out DIR
      LABELS.parquet: `mfa_labels.py convert` of the aligned corpus. Drops clips without an alignment, with an unknown word ([UNK]) or under
      MIN_S; writes DIR/labels.parquet with the split and sex of each speaker (`split`, `sex`), next to DIR/corpus."""
import argparse, collections, os, sys

FS = 16000
CLIPS, MIN_S = 16, 1.5


def in_turn(sessions, n):
    """sessions: {session: [clip, ...] in order} -> up to n clips, one from each session in turn."""
    qs = [list(sessions[k]) for k in sorted(sessions)]
    out = []
    while len(out) < n and any(qs):
        for q in qs:
            if q and len(out) < n:
                out.append(q.pop(0))
    return out


def splits_of(path):
    """{speaker: (split, sex)}"""
    out = {}
    for l in open(path, encoding='utf-8'):
        f = l.rstrip('\n').split('\t')
        if len(f) >= 6:
            out[f[0]] = (f[5], f[3])
    assert {v[0] for v in out.values()} <= {'train', 'check'}, 'the list holds other splits than train and check'
    return out


def corpus(a):
    import numpy as np, soundfile as sf
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../bench/livevowel'))
    from pf_prep import to16k
    want = splits_of(a.list)
    by = collections.defaultdict(lambda: collections.defaultdict(list))
    for l in open(os.path.join(a.work, 'manifest.tsv'), encoding='utf-8'):
        f = l.rstrip('\n').split('\t')
        if len(f) < 6 or f[1] not in want:
            continue
        meta = dict(kv.split('=', 1) for kv in f[5].split(';') if '=' in kv)
        by[f[1]][int(meta['session'])].append((int(f[2].rsplit('_', 1)[1]), f[3], f[4]))
    n = 0
    for s in sorted(by):
        d = os.path.join(a.out, 'corpus', s)
        os.makedirs(d, exist_ok=True)
        for j, (_, wav, text) in enumerate(in_turn({k: sorted(v) for k, v in by[s].items()}, CLIPS)):
            x, fs = sf.read(os.path.join(a.work, wav), dtype='float64', always_2d=True)
            sf.write(f'{d}/{s}-{j:02d}.flac', np.asarray(to16k(x, fs)), FS, subtype='PCM_16')
            open(f'{d}/{s}-{j:02d}.lab', 'w', encoding='utf-8').write(text.lower() + '\n')
            n += 1
    print('corpus: speakers', len(by), 'clips', n)


def pack(a):
    import pandas as pd
    want = splits_of(a.list)
    df = pd.read_parquet(a.labels)
    n0 = len(df)
    df = df[[('[UNK]' not in set(p)) and d >= MIN_S for p, d in zip(df.phones, df.duration)]].reset_index(drop=True)
    df['split'], df['sex'] = ([want[u.rsplit('-', 1)[0]][k] for u in df.identifier] for k in (0, 1))
    df.to_parquet(os.path.join(a.out, 'labels.parquet'), index=False)
    keep = set(df.identifier)
    for s in os.listdir(os.path.join(a.out, 'corpus')):
        d = os.path.join(a.out, 'corpus', s)
        for f in os.listdir(d):
            if f.endswith('.lab') or f.rsplit('.', 1)[0] not in keep:
                os.remove(os.path.join(d, f))
    print('pack: aligned', n0, 'kept', len(df), 'hours %.1f' % (df.duration.sum() / 3600), dict(collections.Counter(zip(df.split, df.sex))))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd', choices=['corpus', 'pack'])
    ap.add_argument('--list', required=True); ap.add_argument('--work'); ap.add_argument('--labels'); ap.add_argument('--out', required=True)
    a = ap.parse_args()
    {'corpus': corpus, 'pack': pack}[a.cmd](a)
