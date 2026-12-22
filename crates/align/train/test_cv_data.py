"""Tests of the Common Voice training examples and packs on synthetic clips: python3 crates/align/train/test_cv_data.py"""
import argparse, contextlib, io, json, os, sys, tempfile, unittest
import numpy as np, pandas as pd, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common, cv_check, cv_data, cv_pack

SR = 16000


def make(root):
    """Three train speakers and one check speaker; every clip: silence, then a loud part labelled AA, then silence."""
    rows = []
    for s, split, sex in (('a'*16, 'train', 'F'), ('b'*16, 'train', 'M'), ('d'*16, 'train', 'M'), ('c'*16, 'check', 'F')):
        d = f'{root}/p0/corpus/{s}'
        os.makedirs(d)
        for j in range(3):
            n = SR*(2+j)
            x = np.zeros(n, np.float32); x[SR//2:n-SR//2] = 0.5
            sf.write(f'{d}/{s}-{j:02d}.flac', x, SR, subtype='PCM_16')
            rows.append(dict(identifier=f'{s}-{j:02d}', duration=n/SR, phones=['[SIL]', 'AA', '[SIL]'], start=[0.0, 0.5, n/SR-0.5],
                             end=[0.5, n/SR-0.5, n/SR], split=split, sex=sex))
    pd.DataFrame(rows).to_parquet(f'{root}/p0/labels.parquet')


class CvData(unittest.TestCase):
    def test_labels_follow_the_audio_and_check_speakers_stay_out(self):
        with tempfile.TemporaryDirectory() as d:
            make(d)
            p = cv_data.Packs(d, 'train')
            self.assertEqual(p.by_sex, [['a'*16], ['b'*16, 'd'*16]])
            nf = 1+(64000*2-400)//160
            for seed in range(20):
                x, y = p.example(np.random.default_rng(seed), 128000, nf)
                self.assertEqual((len(x), len(y)), (128000, nf))
                loud = np.abs(x[200+160*np.arange(nf)]) > 0.25
                self.assertTrue(loud.any() and (~loud).any())
                # the class at a frame centre is AA exactly where the audio is loud, but for the edges (resampling when played faster)
                self.assertLess(np.mean((y == common.CID['aa']) != loud), 0.01)

    def test_check_scores_pooled_only(self):
        with tempfile.TemporaryDirectory() as d:
            make(d)
            o = f'{d}/out'
            with contextlib.redirect_stdout(io.StringIO()) as log:
                cv_check.render(argparse.Namespace(packs=d, out=o))
                s = 'c'*16
                ref = np.fromfile(f'{o}/{s}.ref', np.int8)
                self.assertEqual(set(ref.tolist()), {-1, 0, common.CID['aa']})
                lp = np.full((len(ref), 40), -9.0, np.float32)
                lp[np.arange(len(ref)), np.maximum(ref, 0)] = -0.01
                lp.tofile(f'{o}/cv/{s}.new.lp')
                cv_check.score(argparse.Namespace(dir=o, lp=['new'], out=f'{o}/r.json'))
            r = json.load(open(f'{o}/r.json'))
            self.assertEqual(r['results']['new/cv']['vowel_recall_labelled'], 1.0)
            self.assertNotIn(s, open(f'{o}/r.json').read() + log.getvalue())


class CvPack(unittest.TestCase):
    def test_clips_in_turn_and_unknown_words_dropped(self):
        self.assertEqual(cv_pack.in_turn({0: [1, 2, 3], 4: [7]}, 3), [1, 7, 2])
        with tempfile.TemporaryDirectory() as d:
            make(d)
            s = 'a'*16
            df = pd.read_parquet(f'{d}/p0/labels.parquet').drop(columns=['split', 'sex'])
            df = df[df.identifier.str.startswith(s)].reset_index(drop=True)
            df.at[1, 'phones'] = ['[SIL]', '[UNK]', '[SIL]']
            df.to_parquet(f'{d}/in.parquet')
            open(f'{d}/list.txt', 'w').write(f'{s}\tsub\t0\tF\t1\ttrain\n')
            for other in ('b'*16, 'c'*16, 'd'*16):
                for f in os.listdir(f'{d}/p0/corpus/{other}'):
                    os.remove(f'{d}/p0/corpus/{other}/{f}')
            with contextlib.redirect_stdout(io.StringIO()):
                cv_pack.pack(argparse.Namespace(list=f'{d}/list.txt', labels=f'{d}/in.parquet', out=f'{d}/p0'))
            out = pd.read_parquet(f'{d}/p0/labels.parquet')
            self.assertEqual((sorted(out.identifier), set(out.split), set(out.sex)), ([f'{s}-00', f'{s}-02'], {'train'}, {'F'}))
            self.assertEqual(sorted(os.listdir(f'{d}/p0/corpus/{s}')), [f'{s}-00.flac', f'{s}-02.flac'])
            open(f'{d}/list.txt', 'a').write('d'*16 + '\tsub\t0\tF\t1\tconfirm\n')
            self.assertRaises(AssertionError, cv_pack.splits_of, f'{d}/list.txt')


if __name__ == '__main__':
    unittest.main()
