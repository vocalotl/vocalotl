//! From the live labeller's posteriors to whole vowels: one decision per vowel, made a fixed time after it ended
//! (docs/research/prereg-live-vowels-3.md). A Viterbi search over the 40 phone classes, each at least `D_MIN` frames long, with the phone
//! bigram of read English (LibriSpeech train-clean-100 alignments; `models/phone_bigram.bin`, 40 x 40 f32 log probabilities, row = the phone
//! before); each frame is decided `lag` frames later by tracing the best path back. No words: any speech goes.
use crate::live::LagRing;

pub const NC: usize = 40;
pub const D_MIN: usize = 3;
static BIGRAM: &[u8] = include_bytes!("../models/phone_bigram.bin");

/// Search settings.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SegParams {
    /// weight of the acoustic scores
    pub kappa: f32,
    /// weight of the bigram
    pub lm: f32,
    /// weight of the log prior taken off the posteriors
    pub alpha: f32,
    /// probability of staying in the last state of a phone
    pub stay: f32,
    /// frames between a frame and its decision
    pub lag: usize,
}

impl Default for SegParams {
    fn default() -> Self {
        SegParams { kappa: 0.7, lm: 1.0, alpha: 0.2, stay: 0.8, lag: 10 }
    }
}

/// A phone: class, first frame and end frame (exclusive); `done`: it has ended.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Seg {
    pub cls: usize,
    pub start: usize,
    pub end: usize,
    pub done: bool,
}

pub struct PhoneSearch {
    p: SegParams,
    a: Vec<f32>, // NC x NC: weighted bigram plus the cost of leaving
    score: Vec<f32>,
    next: Vec<f32>,
    ring: LagRing,
    frames: usize,
    open: Option<Seg>,
    last: usize, // state of the last decided frame
}

impl PhoneSearch {
    pub fn new(p: SegParams) -> PhoneSearch {
        let leave = (1.0 - p.stay).ln();
        let a = BIGRAM.chunks_exact(4).map(|c| p.lm * f32::from_le_bytes([c[0], c[1], c[2], c[3]]) + leave).collect();
        PhoneSearch { p, a, score: vec![], next: vec![0.0; NC * D_MIN], ring: LagRing::new(NC * D_MIN, p.lag), frames: 0, open: None, last: 0 }
    }

    /// One frame of log posteriors; finished phones are appended to `out`.
    pub fn push(&mut self, lp: &[f32], log_prior: &[f32], out: &mut Vec<Seg>) {
        let e = |c: usize| self.p.kappa * (lp[c] - self.p.alpha * log_prior[c]);
        let stay = self.p.stay.ln();
        let bp = self.ring.next_row();
        if self.score.is_empty() {
            self.score = vec![-1e9; NC * D_MIN];
            (0..NC).for_each(|c| self.score[c * D_MIN] = e(c));
            bp.iter_mut().enumerate().for_each(|(i, b)| *b = i as u32);
        } else {
            let top = self.score.iter().cloned().fold(f32::MIN, f32::max);
            for c in 0..NC {
                let (mut b, mut f) = (f32::MIN, 0);
                for q in 0..NC {
                    let v = self.score[q * D_MIN + D_MIN - 1] + self.a[q * NC + c];
                    if v > b {
                        (b, f) = (v, q * D_MIN + D_MIN - 1);
                    }
                }
                let (o, x) = (c * D_MIN, e(c) - top);
                self.next[o] = b + x;
                bp[o] = f as u32;
                for k in 1..D_MIN {
                    let (mut v, mut g) = (self.score[o + k - 1], o + k - 1);
                    if k == D_MIN - 1 && self.score[o + k] + stay > v {
                        (v, g) = (self.score[o + k] + stay, o + k);
                    }
                    self.next[o + k] = v + x;
                    bp[o + k] = g as u32;
                }
            }
            std::mem::swap(&mut self.score, &mut self.next);
        }
        self.ring.commit();
        self.frames += 1;
        if self.frames > self.p.lag {
            let s = self.ring.trace(self.best());
            self.decide(self.frames - 1 - self.p.lag, s, out);
        }
    }

    fn best(&self) -> usize {
        (0..self.score.len()).max_by(|&i, &j| self.score[i].total_cmp(&self.score[j])).unwrap_or(0)
    }

    /// Frame `t` is in state `s`: a new phone starts when the class changes or the first state is entered again.
    fn decide(&mut self, t: usize, s: usize, out: &mut Vec<Seg>) {
        let (c, k) = (s / D_MIN, s % D_MIN);
        let same = self.open.is_some_and(|o| o.cls == c) && !(k == 0 && self.last % D_MIN == D_MIN - 1);
        self.last = s;
        match &mut self.open {
            Some(o) if same => o.end = t + 1,
            o => {
                out.extend(o.take().map(|q| Seg { done: true, ..q }));
                *o = Some(Seg { cls: c, start: t, end: t + 1, done: false });
            }
        }
    }

    /// The phone still going on at the last decided frame (a held vowel is shown while it lasts).
    pub fn open(&self) -> Option<Seg> {
        self.open
    }

    /// End of the audio: decides the last frames from the best path.
    pub fn finish(&mut self, out: &mut Vec<Seg>) {
        let n = self.frames.min(self.p.lag);
        let b = self.best();
        let path: Vec<usize> = (0..n).rev().map(|k| self.ring.trace_back(b, k)).collect();
        for (i, s) in path.into_iter().enumerate() {
            self.decide(self.frames - n + i, s, out);
        }
        out.extend(self.open.take().map(|q| Seg { done: true, ..q }));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Posteriors of a class sequence, `p` on the class.
    fn lp(seq: &[(usize, usize)], p: f32) -> Vec<Vec<f32>> {
        let mut v = vec![];
        for &(c, n) in seq {
            let mut r = vec![((1.0 - p) / (NC as f32 - 1.0)).ln(); NC];
            r[c] = p.ln();
            v.extend(std::iter::repeat_n(r, n));
        }
        v
    }

    fn run(rows: &[Vec<f32>], lag: usize) -> Vec<Seg> {
        let mut s = PhoneSearch::new(SegParams { lag, ..Default::default() });
        let mut out = vec![];
        rows.iter().for_each(|r| s.push(r, &[0.0; NC], &mut out));
        s.finish(&mut out);
        out
    }

    #[test]
    fn segments_cover_every_frame_and_smooth_a_blip() {
        let mut rows = lp(&[(0, 20), (1, 12), (29, 10), (17, 9), (0, 20)], 0.8);
        rows[25] = lp(&[(2, 1)], 0.6)[0].clone(); // one frame of another vowel inside the first
        let s = run(&rows, 20);
        assert_eq!(s.iter().map(|q| (q.cls, q.start, q.end)).collect::<Vec<_>>(), vec![(0, 0, 20), (1, 20, 32), (29, 32, 42), (17, 42, 51), (0, 51, 71)]);
        assert!(s.iter().all(|q| q.done));
        assert_eq!(run(&rows, 40), s, "a longer lag changes nothing here");
    }

    #[test]
    fn a_held_vowel_stays_open_and_one_phone() {
        let rows = lp(&[(0, 10), (1, 500)], 0.6);
        let mut s = PhoneSearch::new(SegParams::default());
        let mut out = vec![];
        rows.iter().for_each(|r| s.push(r, &[0.0; NC], &mut out));
        assert_eq!(out.len(), 1);
        assert_eq!(s.open(), Some(Seg { cls: 1, start: 10, end: 500, done: false }));
    }
}
