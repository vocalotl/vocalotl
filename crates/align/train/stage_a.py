"""Stage A of the live vowel research (docs/research/prereg-live-vowels.md): frame-level vowel labels on held-out speakers.

render: python3 stage_a.py render --libri DIR(train-clean-100) --parquet train100.parquet --pools DIR --speakers speakers.json --set explore|confirm --out DIR
  Per stage-A speaker of the set: utterances in sha256("20261221:livevowel:A:<utt>") order until 90 s, joined with 1 s of silence (a pause
  that added noise fills), under three conditions with held-out kinds (evalsets.conditions('test')): clean, noise_snr10 (DEMAND at 10 dB),
  phone (EQ, unseen room, DEMAND 10-25 dB, unseen codec). Writes <cond>/<spk>.f32 and <spk>.ref (int8 per labeller frame: MFA class at the
  frame centre, 0 = silence or other; -1 = inside an inserted pause).
score: python3 stage_a.py score --dir DIR --lp NAME [--lp NAME ...] --theta T --out FILE.json
  Reads <cond>/<spk>.<NAME>.lp (T x 40 log posteriors from livevowel_cli) and writes the stage-A quantities per model and condition."""
import argparse, glob, hashlib, json, os, sys, zlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

VOW = ['aa', 'ae', 'ah', 'ao', 'eh', 'er', 'ih', 'iy', 'uh', 'uw']
VID = [common.CID[v] for v in VOW]
FRONT = {'iy', 'ih', 'eh', 'ae'}
BACK = {'uw', 'uh', 'ao', 'aa'}
CONDS = ('clean', 'noise_snr10', 'phone')
GAP_S, TARGET_S = 1.0, 90.0


def group_of(cls):
    """class id -> group index 0..9 (the ten vowels) or 10 (everything else)."""
    g = np.full(len(common.CLASSES), 10, np.int64)
    for j, c in enumerate(VID):
        g[c] = j
    return g[cls]


def render(a):
    import soundfile as sf, pandas as pd
    import evalsets, codec
    common.assert_not_locked(a.libri, a.parquet, a.pools, a.out)
    lst = json.load(open(a.speakers))
    spks = [s for sex in ('F', 'M') for s in lst['A'][a.set][sex]]
    mfa = pd.read_parquet(a.parquet).set_index('identifier')
    cs = evalsets.conditions('test', a.pools)
    os.makedirs(a.out, exist_ok=True)
    man = {}
    with codec.Tmp() as tmp:
        for spk in spks:
            files = sorted(glob.glob(f'{a.libri}/{spk}/*/*.flac'))
            files.sort(key=lambda f: hashlib.sha256(f'20261221:livevowel:A:{os.path.basename(f)[:-5]}'.encode()).hexdigest())
            gap = np.zeros(int(GAP_S*16000), np.float32)
            xs, tot, used = [gap], GAP_S, []
            for f in files:
                uid = os.path.basename(f)[:-5]
                if uid not in mfa.index:
                    continue
                x, sr = sf.read(f, dtype='float32'); assert sr == 16000
                xs += [x, gap]; used.append((uid, tot)); tot += len(x)/16000+GAP_S
                if tot >= TARGET_S:
                    break
            x = np.concatenate(xs)
            nfr = 1+(len(x)-400)//160
            t = 0.0125+0.01*np.arange(nfr)
            ref = np.full(nfr, -1, np.int8)
            for uid, off in used:
                r = mfa.loc[uid]
                st = np.asarray(r.start)+off; en = np.asarray(r.end)+off
                cl = np.array([common.CID.get(common.strip(p), 0) if p not in common.SILS else 0 for p in r.phones], np.int8)
                inside = (t >= off) & (t < off+float(r.duration))
                ref[inside] = 0
                k = np.searchsorted(en, t, side='right'); k = np.minimum(k, len(cl)-1)
                hit = inside & (t >= st[k]) & (t < en[k])
                ref[hit] = cl[k][hit]
            ref.tofile(f'{a.out}/{spk}.ref')
            man[spk] = dict(sex=lst['sex'][spk], seconds=round(len(x)/16000, 2), utts=[u for u, _ in used])
            for name in CONDS:
                os.makedirs(f'{a.out}/{name}', exist_ok=True)
                rng = np.random.default_rng([zlib.crc32(name.encode()), zlib.crc32(spk.encode())])
                y = evalsets.q16(cs[name](x.copy(), rng, tmp))
                y.astype(np.float32).tofile(f'{a.out}/{name}/{spk}.f32')
            print('rendered', spk, man[spk]['seconds'], 's', flush=True)
    json.dump(dict(set=a.set, speakers=man), open(f'{a.out}/manifest.json', 'w'), indent=1)
    with open(f'{a.out}/list.tsv', 'w') as f:
        for name in CONDS:
            for spk in spks:
                f.write(f'{name}/{spk}\t{a.out}/{name}/{spk}.f32\n')


def label(lp, theta):
    """Frame label as livevowel::label: vowel index 0..9 when the arg-max class is a vowel with posterior >= theta, else 10."""
    am = lp.argmax(1)
    g = group_of(am)
    ok = (g < 10) & (np.exp(lp[np.arange(len(lp)), am]) >= theta)
    return np.where(ok, g, 10)


def score(a):
    man = json.load(open(f'{a.dir}/manifest.json'))
    res = {}
    for name in a.lp:
        for cond in CONDS:
            cm = np.zeros((11, 11), np.int64)        # reference group x arg-max group (speech and pauses inside utterances)
            lab = np.zeros((11, 11), np.int64)       # reference group x labelled group (theta rule)
            gap_n = gap_v = 0
            per_spk = {}
            for spk in man['speakers']:
                ref = np.fromfile(f'{a.dir}/{spk}.ref', np.int8).astype(np.int64)
                lp = np.fromfile(f'{a.dir}/{cond}/{spk}.{name}.lp', np.float32).reshape(-1, 40)
                n = min(len(ref), len(lp)); ref, lp = ref[:n], lp[:n]
                inu = ref >= 0
                rg = group_of(np.maximum(ref, 0))
                ag = group_of(lp.argmax(1)); lg = label(lp, a.theta)
                np.add.at(cm, (rg[inu], ag[inu]), 1)
                np.add.at(lab, (rg[inu], lg[inu]), 1)
                gap_n += int((~inu).sum()); gap_v += int(((~inu) & (lg < 10)).sum())
                lv = inu & (lg < 10)
                per_spk[spk] = dict(acc11=float((rg[inu] == ag[inu]).mean()), precision=float((rg[lv] == lg[lv]).mean()) if lv.any() else None)
            tot = cm.sum()
            rec = {VOW[j] if j < 10 else 'other': float(cm[j, j]/max(cm[j].sum(), 1)) for j in range(11)}
            pre = {VOW[j] if j < 10 else 'other': float(cm[j, j]/max(cm[:, j].sum(), 1)) for j in range(11)}
            kept = lab[:, :10].sum()
            fb = sum(lab[i, j] for i in range(10) for j in range(10)
                     if (VOW[i] in FRONT and VOW[j] in BACK) or (VOW[i] in BACK and VOW[j] in FRONT))
            res[f'{name}/{cond}'] = dict(
                frames=int(tot), acc11=float(np.trace(cm)/tot),
                recall=rec, precision=pre,
                kept_share_of_vowel_frames=float(lab[:10, :10].sum()/max(cm[:10].sum(), 1)),
                kept_precision=float(np.trace(lab[:10, :10])/max(kept, 1)),
                kept_nonvowel=float(lab[10, :10].sum()/max(kept, 1)),
                kept_other_vowel=float((lab[:10, :10].sum()-np.trace(lab[:10, :10]))/max(kept, 1)),
                kept_front_back=float(fb/max(kept, 1)),
                vowel_recall_labelled=float(np.trace(lab[:10, :10])/max(cm[:10].sum(), 1)),
                pause_false_vowel=float(gap_v/max(gap_n, 1)),
                confusion=cm.tolist(), labelled=lab.tolist(), per_speaker=per_spk)
            r = res[f'{name}/{cond}']
            print(f"{name:10s} {cond:12s} acc11 {r['acc11']:.3f} kept-prec {r['kept_precision']:.3f} non-vowel {r['kept_nonvowel']:.3f} "
                  f"front/back {r['kept_front_back']:.3f} kept/vowel {r['kept_share_of_vowel_frames']:.3f} pause-false {r['pause_false_vowel']:.4f}", flush=True)
    json.dump(dict(set=man['set'], theta=a.theta, results=res), open(a.out, 'w'), indent=1)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest='cmd', required=True)
    r = sp.add_parser('render'); r.add_argument('--libri', required=True); r.add_argument('--parquet', required=True)
    r.add_argument('--pools', required=True); r.add_argument('--speakers', required=True); r.add_argument('--set', required=True, choices=['explore', 'confirm'])
    r.add_argument('--out', required=True)
    s = sp.add_parser('score'); s.add_argument('--dir', required=True); s.add_argument('--lp', action='append', required=True)
    s.add_argument('--theta', type=float, default=0.5); s.add_argument('--out', required=True)
    a = ap.parse_args()
    render(a) if a.cmd == 'render' else score(a)
