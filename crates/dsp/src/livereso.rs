//! Live resonance for the app: candidate LV of the live vowel research at its frozen setting (`docs/research/live-vowels-results.md`):
//! 10 s window, vowel labels from the live vowel labeller (`crates/align` `livevowel`, θ = 0.5, applied by the caller), calibration
//! from explore. One stream at a time.
//!
//! The app pushes 16 kHz samples, the pitch tracker's F0 frames (10 ms, frame i centred at i × 10 ms) as they are finished, and the
//! labeller's labels (10 ms, frame j centred at 12.5 ms + j × 10 ms; a fuse template index, or none) as they are finished. Chunks are
//! those of `live::labelled_chunks` over the last `KEEP_S` seconds; a chunk is measured once, when F0 frames and labels are known past
//! its run (the run has closed). The reading is `live::Live` (`Kind::Labelled`) over the chunks of the last `WINDOW_S`, or of the window
//! given to `LiveReso::with_window` (research, `docs/research/prereg-live-vowels-2.md`). Measured chunks are kept by `Live`, so the audio
//! kept (`KEEP_S`) does not depend on the window.

use crate::f0::F0Track;
use crate::live::{labelled_chunks, Kind, Live, LiveModels};

/// Hop of the F0 and label frames (s).
pub const HOP: f64 = 0.01;
/// Centre of label frame 0 (s).
pub const LAB_T0: f64 = 0.0125;
/// Audio and frames kept (s): well over an open run and the level gate's 3 s memory.
pub const KEEP_S: f64 = 15.0;
/// Window of a reading (s).
pub const WINDOW_S: f64 = 10.0;
/// Calibration constant of LV at θ 0.5 and 10 s (ln, live minus saved take on explore); subtracted.
pub const CALIBRATION_LN: f64 = -0.0023;
const FS: u32 = 16000;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Reading {
    /// Resonance scale on the check-in scale (the saved take's `scale`), None with too little vowel material in the window.
    pub scale: Option<f64>,
    /// Vowel chunks in the window.
    pub chunks: usize,
}

pub struct LiveReso {
    lm: &'static LiveModels,
    live: Live<'static>,
    calibration_ln: f64,
    audio32: Vec<f32>,
    audio64: Vec<f64>,
    /// Absolute sample index of `audio32[0]`.
    a0: usize,
    f0: Vec<f64>,
    /// Absolute index of `f0[0]` (F0 frames and labels are trimmed together; labels keep their own offset).
    k0: usize,
    labels: Vec<Option<usize>>,
    j0: usize,
    /// Chunks are measured up to this absolute time (s).
    done_to: f64,
}

/// The frozen models, built once.
pub(crate) fn models() -> &'static LiveModels {
    static M: std::sync::OnceLock<LiveModels> = std::sync::OnceLock::new();
    M.get_or_init(LiveModels::frozen)
}

impl Default for LiveReso {
    fn default() -> Self {
        Self::new()
    }
}

impl LiveReso {
    /// The app's setting: `WINDOW_S` and `CALIBRATION_LN`.
    pub fn new() -> LiveReso {
        Self::with_window(WINDOW_S, CALIBRATION_LN)
    }

    /// Readings over the last `window_s` seconds, `calibration_ln` subtracted.
    pub fn with_window(window_s: f64, calibration_ln: f64) -> LiveReso {
        let lm = models();
        LiveReso {
            lm,
            live: Live::new(Kind::Labelled, window_s, lm),
            calibration_ln,
            audio32: vec![],
            audio64: vec![],
            a0: 0,
            f0: vec![],
            k0: 0,
            labels: vec![],
            j0: 0,
            done_to: 0.0,
        }
    }

    /// Fuse template index of a vowel name (AA AE AH AO EH ER IH IY UH UW).
    pub fn vowel_index(name: &str) -> Option<usize> {
        models().models.tmpl.index(name)
    }

    /// 16 kHz samples, in order.
    pub fn push_audio(&mut self, pcm: &[f32]) {
        self.audio32.extend_from_slice(pcm);
        self.audio64.extend(pcm.iter().map(|&v| v as f64));
    }

    /// F0 frames the pitch tracker has finished, in order (Hz, 0 = unvoiced).
    pub fn push_f0(&mut self, f0: &[f32]) {
        self.f0.extend(f0.iter().map(|&v| v as f64));
    }

    /// Labels the vowel labeller has finished, in order (fuse template index, or None).
    pub fn push_labels(&mut self, labels: &[Option<usize>]) {
        self.labels.extend_from_slice(labels);
    }

    fn trim(&mut self) {
        let keep = (KEEP_S / HOP) as usize;
        if self.f0.len() > keep + 100 {
            let m = self.f0.len() - keep;
            self.f0.drain(..m);
            self.k0 += m;
        }
        let t0 = self.k0 as f64 * HOP;
        let jm = (((t0 - LAB_T0) / HOP).floor().max(0.0) as usize)
            .saturating_sub(self.j0)
            .min(self.labels.len());
        self.labels.drain(..jm);
        self.j0 += jm;
        let drop = ((t0 - HOP) * FS as f64).max(0.0) as usize;
        let drop = drop.saturating_sub(self.a0).min(self.audio32.len());
        self.audio32.drain(..drop);
        self.audio64.drain(..drop);
        self.a0 += drop;
    }

    /// Measure the chunks whose runs have closed and read the window.
    pub fn update(&mut self) -> Reading {
        self.trim();
        let none = Reading { scale: None, chunks: 0 };
        if self.f0.len() < 2 || self.audio32.is_empty() {
            return none;
        }
        // local time 0 = absolute sample a0; F0 frames and labels are re-indexed onto it
        let off = self.a0 as f64 / FS as f64;
        let audio_end = off + self.audio32.len() as f64 / FS as f64;
        let f0_end = (self.k0 + self.f0.len()) as f64 * HOP - HOP;
        let lab_end = LAB_T0 + (self.j0 + self.labels.len()) as f64 * HOP - HOP;
        let known = f0_end.min(lab_end).min(audio_end);
        let n = ((known - off) / HOP).floor().max(0.0) as usize + 1;
        let f0: Vec<f64> = (0..n)
            .map(|i| {
                let k = ((off + i as f64 * HOP) / HOP).round() as usize;
                k.checked_sub(self.k0)
                    .and_then(|j| self.f0.get(j))
                    .copied()
                    .unwrap_or(0.0)
            })
            .collect();
        let track = F0Track {
            hop: HOP,
            voiced_prob: vec![1.0; f0.len()],
            f0,
        };
        let lab_t0 = LAB_T0 + self.j0 as f64 * HOP - off;
        let chunks = labelled_chunks(&self.audio32, FS, &track, &self.labels, lab_t0, HOP);
        // the last run may still grow while it touches the last known frame: its pieces are cut (equal lengths) once it closes
        let closed_to = known - off - HOP;
        let mut first_open = chunks.len();
        if chunks.last().is_some_and(|c| c.1 >= closed_to - 1e-9) {
            first_open -= 1;
            while first_open > 0
                && (chunks[first_open - 1].1 - chunks[first_open].0).abs() < 1e-9
                && chunks[first_open - 1].2 == chunks[first_open].2
            {
                first_open -= 1;
            }
        }
        for &(a, b, v) in &chunks[..first_open] {
            if b + off <= self.done_to + 1e-9 {
                continue;
            }
            self.live.push_vowel_at(&self.audio64, FS, &track, (a, b), v, off);
            self.done_to = b + off;
        }
        let r = self.live.reading(known);
        Reading {
            scale: r.map(|v| (v - self.calibration_ln).exp()),
            chunks: self.live.n_chunks(),
        }
    }

    /// The frozen models (for tests).
    pub fn models(&self) -> &LiveModels {
        self.lm
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::f0::track_f0;
    use crate::live::{run_chunks, tests::talker};

    const NAMES: [&str; 5] = ["AA", "IY", "UW", "EH", "AO"];

    /// The talker's vowel per label frame while it is voiced (its five vowels in turn, 0.2 s voiced of every 0.25 s).
    fn labels(n: usize) -> Vec<Option<usize>> {
        (0..n)
            .map(|j| {
                let t = LAB_T0 + HOP * j as f64;
                let seg = (t / 0.25) as usize;
                (t - seg as f64 * 0.25 < 0.2).then(|| LiveReso::vowel_index(NAMES[seg % 5]).unwrap())
            })
            .collect()
    }

    /// Stream through LiveReso in 100 ms blocks: F0 frames 45 ms behind the audio, labels 92.5 ms behind.
    fn stream(x: &[f32], f0: &F0Track, lab: &[Option<usize>]) -> Vec<Reading> {
        stream_with(LiveReso::new(), x, f0, lab)
    }

    fn stream_with(mut lr: LiveReso, x: &[f32], f0: &F0Track, lab: &[Option<usize>]) -> Vec<Reading> {
        let (mut sf, mut sl, mut out) = (0, 0, vec![]);
        for (i, b) in x.chunks(1600).enumerate() {
            lr.push_audio(b);
            let t = ((i + 1) * 1600).min(x.len()) as f64 / FS as f64;
            let rf = (((t - 0.045) / HOP).floor().max(-1.0) + 1.0) as usize;
            let rf = rf.min(f0.f0.len());
            let a: Vec<f32> = f0.f0[sf..rf].iter().map(|&v| v as f32).collect();
            lr.push_f0(&a);
            sf = rf;
            let rl = ((((t - 0.0925 - LAB_T0) / HOP).floor() + 1.0).max(0.0) as usize).min(lab.len());
            lr.push_labels(&lab[sl..rl]);
            sl = rl;
            out.push(lr.update());
        }
        out
    }

    #[test]
    fn live_reading_matches_the_research_run() {
        let x = talker(1.0, 130.0, FS, 25.0);
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS);
        let lab = labels(2500);
        let live = stream(&x, &f0, &lab);
        assert!(
            live.iter().filter(|r| r.scale.is_some()).count() > 150,
            "too few readings"
        );
        // research run on the whole stream (chunks pushed 92.5 ms after they end), same window and calibration
        let lm = models();
        let ch = labelled_chunks(&x, FS, &f0, &lab, LAB_T0, HOP);
        let r = run_chunks(
            &x,
            FS,
            &f0,
            Kind::Labelled,
            &ch,
            0.0925,
            WINDOW_S,
            0.1,
            WINDOW_S / 3.0,
            lm,
            &mut || 0.0,
        );
        let want = r.value.iter().rev().find(|v| v.is_finite()).copied().unwrap();
        let got = live.iter().rev().find_map(|r| r.scale).unwrap().ln() + CALIBRATION_LN;
        assert!((got - want).abs() < 0.01, "live {got:.4} research {want:.4}");
    }

    #[test]
    fn a_window_longer_than_the_audio_kept_matches_the_research_run() {
        // 30 s of chunks from 15 s of audio: the voice changes size at 25 s, so a window cut to the audio kept would read otherwise
        let mut x = talker(1.0, 130.0, FS, 25.0);
        x.extend(talker(1.12, 130.0, FS, 20.0));
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS);
        let lab = labels(4500);
        let lm = models();
        let ch = labelled_chunks(&x, FS, &f0, &lab, LAB_T0, HOP);
        let mut research = |w: f64| {
            let r = run_chunks(&x, FS, &f0, Kind::Labelled, &ch, 0.0925, w, 0.1, w / 3.0, lm, &mut || 0.0);
            r.value.iter().rev().find(|v| v.is_finite()).copied().unwrap()
        };
        let live = stream_with(LiveReso::with_window(30.0, 0.0), &x, &f0, &lab);
        let last = live.iter().rev().find(|r| r.scale.is_some()).unwrap();
        let got = last.scale.unwrap().ln();
        assert!((got - research(30.0)).abs() < 0.01, "live {got:.4} research {:.4}", research(30.0));
        assert!((research(30.0) - research(15.0)).abs() > 0.01, "the two windows must differ here");
        assert!(last.chunks > 150, "{} chunks", last.chunks);
    }

    #[test]
    fn label_indices_follow_the_labeller_order() {
        // crates/align livevowel::VOWELS and app/src/lib/livevowel.ts VOWELS send these indices
        for (i, v) in ["AA", "AE", "AH", "AO", "EH", "ER", "IH", "IY", "UH", "UW"]
            .iter()
            .enumerate()
        {
            assert_eq!(LiveReso::vowel_index(v), Some(i));
        }
    }

    #[test]
    fn memory_stays_bounded() {
        let x = talker(1.0, 130.0, FS, 40.0);
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS);
        let lab = labels(4000);
        let mut lr = LiveReso::new();
        lr.push_audio(&x);
        lr.push_f0(&f0.f0.iter().map(|&v| v as f32).collect::<Vec<_>>());
        lr.push_labels(&lab);
        let r = lr.update();
        assert!(
            lr.audio32.len() as f64 / FS as f64 <= KEEP_S + 2.0,
            "{} s of audio kept",
            lr.audio32.len() / FS as usize
        );
        assert!(lr.labels.len() as f64 * HOP <= KEEP_S + 2.0);
        assert!(r.scale.is_some());
    }
}
