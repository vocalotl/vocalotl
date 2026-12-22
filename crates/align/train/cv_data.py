"""Common Voice training examples of the live vowel labeller (docs/research/prereg-live-vowels-2.md): clips of one speaker joined with short
silences, as the live study's streams are, from the private packs of cv_pack.py."""
import glob, os
import numpy as np, pandas as pd, soundfile as sf
from scipy import signal
import common

SR = 16000


def intervals(row):
    st = np.asarray(row.start, np.float64); en = np.asarray(row.end, np.float64)
    cl = np.array([common.CID.get(common.strip(p), 0) if p not in common.SILS else 0 for p in row.phones], np.int64)
    return st, en, cl


def classes_at(iv, t):
    """Class at each time t (s) of a clip; 0 outside its intervals."""
    st, en, cl = iv
    k = np.minimum(np.searchsorted(en, t, side='right'), len(cl)-1)
    return np.where((t >= st[k]) & (t < en[k]), cl[k], 0)


class Packs:
    """Clips of one split ('train' or 'check') of every pack directory under root: {speaker: [(flac, intervals, samples)]}."""
    def __init__(self, root, split):
        self.spk, sex = {}, {}
        for p in sorted(glob.glob(f'{root}/*/labels.parquet')):
            df = pd.read_parquet(p)
            for r in df[df.split == split].itertuples():
                s = r.identifier.rsplit('-', 1)[0]
                f = f'{os.path.dirname(p)}/corpus/{s}/{r.identifier}.flac'
                self.spk.setdefault(s, []).append((f, intervals(r), int(round(r.duration*SR))))
                sex[s] = r.sex
        self.names = sorted(self.spk)
        self.by_sex = [[s for s in self.names if sex[s] == x] for x in ('F', 'M')]

    def join(self, clips, gaps):
        """Audio and the frame-class function's parts: gap, clip, gap, clip, ... (gaps in samples, one per clip)."""
        xs, parts, o = [], [], 0
        for (f, iv, _), g in zip(clips, gaps):
            xs.append(np.zeros(g, np.float32)); o += g
            x = sf.read(f, dtype='float32')[0]
            xs.append(x); parts.append((o, len(x), iv)); o += len(x)
        return np.concatenate(xs), parts

    @staticmethod
    def classes(parts, c):
        """Class at each sample position c (float array) of a joined stream; 0 in the gaps."""
        y = np.zeros(len(c), np.int64)
        for o, n, iv in parts:
            m = (c >= o) & (c < o+n)
            y[m] = classes_at(iv, (c[m]-o)/SR)
        return y

    def example(self, rng, seg, nf, p_speed=0.3):
        """(audio of seg samples, classes of nf frames): one speaker (women and men equally often), clips in random order with 0.1-0.6 s gaps, random start, maybe played
        0.85-1.2 times faster (the labels follow)."""
        names = self.by_sex[rng.integers(2)]
        clips = self.spk[names[rng.integers(len(names))]]
        f = rng.uniform(0.85, 1.2) if rng.random() < p_speed else 1.0
        p = int(round(100/f)); f = 100/p
        need = int(np.ceil(seg*f))+2*160
        order, tot, use = [], 0, []
        while tot < need+SR:
            if not order:
                order = list(rng.permutation(len(clips)))
            c = clips[order.pop()]; g = int(rng.uniform(0.1, 0.6)*SR)
            use.append((c, g)); tot += c[2]+g
        x, parts = self.join([c for c, _ in use], [g for _, g in use])
        s0 = int(rng.integers(0, max(len(x)-need, 1)))
        x = x[s0:s0+need]
        if f != 1.0:
            x = signal.resample_poly(x, p, 100).astype(np.float32)
        x = x[:seg]
        if len(x) < seg:
            x = np.concatenate([x, np.zeros(seg-len(x), np.float32)])
        c = s0+(200+160*np.arange(nf))*f
        return x.copy(), self.classes(parts, c)
