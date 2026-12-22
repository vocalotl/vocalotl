//! Live vowel labeller (research, `docs/research/prereg-live-vowels.md`): the CNN of a CNN3 model (`train/train_live.py`, limited
//! look-ahead) run incrementally on causally normalised log-mel frames. Audio is pushed in any block size; each call returns the log
//! posteriors (40 phone classes) of the frames that are now complete. A frame t (centre 12.5 ms + 10 ms t) is ready once the audio
//! reaches 10 ms (t + lookahead) + 25 ms. Memory is constant over the session.
use crate::cnn::{CnnStream, Model};
use crate::features::{n_frames, CausalNorm, CausalNorm2, HOP, NMEL, WIN};

/// The ten monophthongs of the resonance (fuse) models, as phone class names, in the models' order (AA AE AH AO EH ER IH IY UH UW).
pub const VOWELS: [&str; 10] = ["aa", "ae", "ah", "ao", "eh", "er", "ih", "iy", "uh", "uw"];
/// Class ids of `VOWELS` in `train/classes.json`.
pub const VOWEL_IDS: [usize; 10] = [1, 2, 3, 4, 11, 12, 17, 18, 33, 34];

enum Norm {
    One(CausalNorm),
    Two(CausalNorm2),
}

pub struct LiveVowel {
    pend: Vec<f32>,
    norm: Norm,
    cnn: CnnStream,
    feat: Vec<f32>,
}

impl LiveVowel {
    pub fn new(m: &Model) -> LiveVowel {
        let norm = if m.norm == 2 { Norm::Two(CausalNorm2::new(&m.shape)) } else { Norm::One(CausalNorm::new()) };
        LiveVowel { pend: vec![], norm, cnn: CnnStream::new(m), feat: vec![] }
    }

    /// Frames of posteriors returned so far.
    pub fn frames_out(&self) -> usize {
        self.cnn.frames_out()
    }

    /// Append 16 kHz audio; returns the new log-posterior rows (n x ncls).
    pub fn push(&mut self, m: &Model, x: &[f32]) -> Vec<f32> {
        self.pend.extend_from_slice(x);
        let n = n_frames(self.pend.len());
        if n == 0 {
            return vec![];
        }
        let need = (n - 1) * HOP + WIN;
        let raw = m.fe.raw_logmel(&self.pend[..need]);
        self.pend.drain(..n * HOP);
        self.feat.clear();
        for f in raw.chunks(NMEL) {
            match &mut self.norm {
                Norm::One(n) => n.push(f, m.range, m.scale, &mut self.feat),
                Norm::Two(n) => n.push(f, m.range, m.scale, &mut self.feat),
            }
        }
        let feat = std::mem::take(&mut self.feat);
        let out = self.cnn.push(m, &feat);
        self.feat = feat;
        out
    }

    /// End of the audio: the last frames, padded with zeros as the batch CNN does.
    pub fn finish(&mut self, m: &Model) -> Vec<f32> {
        self.cnn.finish(m)
    }
}

/// Posteriors of the ten vowels and of everything else (index 10) from one row of log posteriors.
pub fn groups(row: &[f32]) -> [f32; 11] {
    let mut g = [0f32; 11];
    let mut tot = 0f32;
    for (i, &v) in row.iter().enumerate() {
        let p = v.exp();
        tot += p;
        if let Some(j) = VOWEL_IDS.iter().position(|&c| c == i) {
            g[j] = p;
        }
    }
    let vs: f32 = g[..10].iter().sum();
    g[10] = (tot - vs).max(0.0);
    g
}

/// Frame label of one row: the vowel index (0..10) when the arg-max class is one of the ten vowels and its posterior is at least
/// `min_post`; otherwise None (consonant, diphthong, silence, noise).
pub fn label(row: &[f32], min_post: f32) -> Option<usize> {
    let (mut bi, mut bv) = (0, f32::MIN);
    for (i, &v) in row.iter().enumerate() {
        if v > bv {
            bi = i;
            bv = v;
        }
    }
    let j = VOWEL_IDS.iter().position(|&c| c == bi)?;
    (bv.exp() >= min_post).then_some(j)
}

#[cfg(test)]
mod tests {
    use crate::cnn::Model;

    #[test]
    fn shipped_model_is_causal_with_eight_frames_of_look_ahead() {
        // the model the app ships (app/scripts/prepare-data.mjs copies it): 8 frames = 92.5 ms with half a window, registered <= 100 ms
        let m = Model::load(include_bytes!("../models/livevowel.bin")).expect("livevowel.bin");
        assert_eq!(m.norm, 1, "causal normalisation");
        assert_eq!(m.lookahead(), 8);
    }
}
