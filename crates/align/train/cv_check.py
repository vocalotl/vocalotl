"""Frame labels on held-out Common Voice speakers (split `check` of the private packs; docs/research/prereg-live-vowels-2.md). Prints and
writes pooled figures only.
  cv_check.py render --packs DIR --out DIR      per speaker its clips joined with 0.3 s of silence: <spk>.ref (as stage_a.py), cv/<spk>.f32, list.tsv
  cv_check.py score --dir DIR --lp NEW --lp OLD --out FILE.json      stage A's quantities at theta 0.5 per model"""
import argparse, json, os, sys, tempfile
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stage_a

POOLED = ('frames', 'acc11', 'kept_share_of_vowel_frames', 'vowel_recall_labelled', 'kept_precision', 'kept_nonvowel', 'kept_front_back', 'pause_false_vowel', 'recall')


def render(a):
    import cv_data
    pk = cv_data.Packs(a.packs, 'check')
    os.makedirs(f'{a.out}/cv', exist_ok=True)
    with open(f'{a.out}/list.tsv', 'w') as f:
        for s in pk.names:
            x, parts = pk.join(pk.spk[s], [int(0.3*cv_data.SR)]*len(pk.spk[s]))
            c = 200+160*np.arange(1+(len(x)-400)//160)
            ref = pk.classes(parts, c)
            gap = np.ones(len(c), bool)
            for o, n, _ in parts:
                gap &= ~((c >= o) & (c < o+n))
            np.where(gap, -1, ref).astype(np.int8).tofile(f'{a.out}/{s}.ref')
            x.astype(np.float32).tofile(f'{a.out}/cv/{s}.f32')
            f.write(f'cv/{s}\t{a.out}/cv/{s}.f32\n')
    json.dump(dict(set='check', speakers={s: {} for s in pk.names}), open(f'{a.out}/manifest.json', 'w'))
    print('check speakers', len(pk.names))


def score(a):
    stage_a.CONDS = ('cv',)
    with tempfile.TemporaryDirectory() as d:
        full = os.path.join(d, 'full.json')
        stage_a.score(argparse.Namespace(dir=a.dir, lp=a.lp, theta=0.5, out=full))
        res = json.load(open(full))['results']
    n = len(json.load(open(f'{a.dir}/manifest.json'))['speakers'])
    out = dict(speakers=n, theta=0.5, results={k: {q: v[q] for q in POOLED} for k, v in res.items()})
    json.dump(out, open(a.out, 'w'), indent=1)
    for k, v in out['results'].items():
        print(k, 'right-vowel recall %.3f' % v['vowel_recall_labelled'], 'kept precision %.3f' % v['kept_precision'])


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd', choices=['render', 'score'])
    ap.add_argument('--packs'); ap.add_argument('--dir'); ap.add_argument('--lp', action='append'); ap.add_argument('--out', required=True)
    a = ap.parse_args()
    render(a) if a.cmd == 'render' else score(a)
