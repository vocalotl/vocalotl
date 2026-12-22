//! One resonance value per vowel, no averaging (`docs/research/prereg-live-vowels-3.md`): the caller pushes 16 kHz audio and the pitch
//! tracker's F0 frames (10 ms, frame k centred at 10 ms k) and asks for the vowels its labeller found (`crates/align` `vowelseg`).
//! The value is half formants, half harmonics against the vowel's norms (ln of the scale, 0 = the norms' reference), as `Kind::Labelled`
//! of `live.rs` on that vowel alone: its voiced frames within `LEVEL_DROP_DB` of the recent level, runs from `MIN_RUN_S`, cut to at most
//! `CHUNK_MAX_S`. Without usable formants the harmonic half alone.

use crate::f0::F0Track;
use crate::formants::Tracker;
use crate::hstw::HarmonicScratch;
use crate::live::{chunk_token, fit_curve, grid_len, hstw_curve, voiced_runs_mask, LiveModels, CHUNK_MAX_S, LEVEL_DROP_DB};
use crate::m3b::m0avg;
use crate::tokens::Token;

const HOP: f64 = 0.01;
const FS: u32 = 16000;
/// Samples per F0 frame.
const HS: usize = 160;
/// Centre of label frame 0 (s).
const LAB_T0: f64 = 0.0125;
/// Shortest voiced run measured (s).
pub const MIN_RUN_S: f64 = 0.03;
/// Audio kept (s): the level gate's 3 s of memory and a vowel that waits for its label.
pub const KEEP_S: f64 = 6.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct VowelValue {
    /// ln of the resonance scale
    pub value: f64,
    /// the formant half, if the formants could be read
    pub formants: Option<f64>,
    /// the harmonic half
    pub harmonics: f64,
    /// median F0 (Hz)
    pub f0: f64,
    /// voiced frames measured
    pub frames: usize,
}

pub struct VowelMeter {
    lm: &'static LiveModels,
    tr: Tracker,
    hs: HarmonicScratch,
    a32: Vec<f32>,
    a64: Vec<f64>,
    f0: Vec<f64>,
    /// Absolute index of the first F0 frame kept; the audio kept starts at its centre.
    k0: usize,
}

impl Default for VowelMeter {
    fn default() -> Self {
        Self::new()
    }
}

impl VowelMeter {
    pub fn new() -> VowelMeter {
        VowelMeter { lm: crate::livereso::models(), tr: Tracker::default(), hs: HarmonicScratch::default(), a32: vec![], a64: vec![], f0: vec![], k0: 0 }
    }

    pub fn push(&mut self, pcm: &[f32], f0: &[f32]) {
        self.a32.extend_from_slice(pcm);
        self.a64.extend(pcm.iter().map(|&v| v as f64));
        self.f0.extend(f0.iter().map(|&v| v as f64));
        let keep = (KEEP_S / HOP) as usize;
        if self.f0.len() > keep + 100 {
            let m = (self.f0.len() - keep).min(self.a32.len() / HS);
            self.f0.drain(..m);
            self.a32.drain(..m * HS);
            self.a64.drain(..m * HS);
            self.k0 += m;
        }
    }

    /// The value of label frames `start..end` under fuse template `vowel`; None when too little of it is voiced.
    pub fn value(&mut self, vowel: usize, start: usize, end: usize) -> Option<VowelValue> {
        let n = self.f0.len().min(self.a32.len() / HS + 1);
        let f0 = F0Track { hop: HOP, voiced_prob: vec![1.0; n], f0: self.f0[..n].to_vec() };
        // F0 frames whose centres lie in the label frames (each 10 ms around its centre)
        let edge = |j: usize| (((LAB_T0 + (j as f64 - 0.5) * HOP) / HOP - 1e-6).ceil() as usize).saturating_sub(self.k0).min(n);
        let (a, b) = (edge(start), edge(end));
        let mask: Vec<bool> = (0..n).map(|k| (a..b).contains(&k)).collect();
        let runs = voiced_runs_mask(&self.a32, FS, &f0, LEVEL_DROP_DB, Some(&mask));
        self.measure(&f0, &runs, vowel)
    }

    fn measure(&mut self, f0: &F0Track, runs: &[(usize, usize)], vowel: usize) -> Option<VowelValue> {
        let tm = &self.lm.models.tmpl;
        let (mut toks, mut frames): (Vec<Token>, usize) = (vec![], 0);
        let (mut curve, mut nf) = (vec![0.0; grid_len()], 0);
        for &(s, e) in runs {
            let (t0, t1) = ((s as f64 * HOP - HOP / 2.0).max(0.0), (e - 1) as f64 * HOP + HOP / 2.0);
            let k = ((t1 - t0) / CHUNK_MAX_S).ceil().max(1.0);
            let p = (t1 - t0) / k;
            if p < MIN_RUN_S - 1e-9 {
                continue;
            }
            frames += e - s;
            for j in 0..k as usize {
                let iv = (t0 + j as f64 * p, t0 + (j + 1) as f64 * p);
                let Some(t) = chunk_token(&self.a64, FS, f0, iv, &tm.names[vowel], true, &mut self.tr, &mut self.hs) else { continue };
                let (c, m) = hstw_curve(&t, tm, Some(vowel));
                curve.iter_mut().zip(&c).for_each(|(x, y)| *x += y);
                nf += m;
                toks.push(t);
            }
        }
        if nf == 0 {
            return None;
        }
        let harmonics = fit_curve(&curve, nf);
        // m0avg asks for three tokens; the few of one vowel are repeated (the pool of their frames is the same)
        let refs: Vec<&Token> = toks.iter().cycle().take(toks.len() * 3usize.div_ceil(toks.len())).collect();
        let formants = m0avg(&refs, &self.lm.models.norms, None).map(|e| e.log_s).filter(|v| v.is_finite());
        let mut hz: Vec<f64> = toks.iter().map(|t| t.f0 as f64).collect();
        let value = formants.map_or(harmonics, |f| 0.5 * f + 0.5 * harmonics);
        value.is_finite().then(|| VowelValue { value, formants, harmonics, f0: crate::scale::median(&mut hz), frames })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::f0::track_f0;
    use crate::live::tests::talker;

    /// The first `k` vowels of the talker (0.2 s voiced of every 0.25 s, five vowels in turn), fed in blocks.
    fn read(x: &[f32], k: usize, block: usize) -> Vec<Option<VowelValue>> {
        let names = ["AA", "IY", "UW", "EH", "AO"];
        let f0: Vec<f32> = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS).f0.iter().map(|&v| v as f32).collect();
        let (mut m, mut out, mut done) = (VowelMeter::new(), vec![], 0);
        for (i, c) in x.chunks(block).enumerate() {
            let have = (((i + 1) * block) / HS).min(f0.len());
            m.push(c, &f0[(i * block / HS).min(have)..have]);
            // each vowel 0.4 s after it ended
            while done < k && done * 25 + 18 + 40 < have {
                let v = crate::livereso::LiveReso::vowel_index(names[done % 5]).unwrap();
                out.push(m.value(v, done * 25 + 1, done * 25 + 18));
                done += 1;
            }
        }
        out
    }

    #[test]
    fn a_value_per_vowel_follows_the_size_of_the_voice() {
        let med = |s: f64| {
            let v = read(&talker(s, 130.0, FS, 12.0), 40, 1600);
            assert!(v.iter().filter(|x| x.is_some()).count() >= 38, "vowels without a value");
            let mut q: Vec<f64> = v.iter().flatten().map(|x| x.value).collect();
            for x in v.iter().flatten() {
                assert!((x.value - x.formants.map_or(x.harmonics, |f| 0.5 * (f + x.harmonics))).abs() < 1e-12);
                assert!((x.f0 - 130.0).abs() < 15.0 && x.frames >= 10);
            }
            crate::scale::median(&mut q)
        };
        let d = med(1.1) - med(1.0);
        assert!((0.03..0.13).contains(&d), "a 10 % larger scale reads {d:.3}");
    }

    #[test]
    fn the_block_size_and_trimmed_audio_do_not_change_a_value() {
        let x = talker(1.0, 130.0, FS, 12.0);
        let (a, b) = (read(&x, 40, 1600), read(&x, 40, 48000));
        for (p, q) in a.iter().zip(&b) {
            match (p, q) {
                (Some(p), Some(q)) => assert!((p.value - q.value).abs() < 1e-6),
                _ => assert_eq!(p, q),
            }
        }
    }

    #[test]
    fn silence_gives_nothing() {
        let mut m = VowelMeter::new();
        m.push(&[0.0; 16000], &[0.0; 100]);
        assert_eq!(m.value(0, 10, 30), None);
        assert_eq!(m.value(0, 500, 530), None, "frames not heard yet");
    }
}
