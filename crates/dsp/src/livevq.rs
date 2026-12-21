//! Live weight and breathiness candidates (research, `docs/research/prereg-live-vq.md`). Not used by the app or the pipeline.
//!
//! The saved take measures weight as the median over the frames of the aligned vowel tokens of H1*-H2* (`weight::token_weight`,
//! formants at the ceiling the scale estimate chose) and breathiness as the mean Praat CPPS (`cpps::cpps_within`, robust trend fit)
//! of the frames centred in the vowel tokens. A live estimator has no transcript, so no vowel tokens and no vowel-based ceiling.
//!
//! Front end (shared with the live resonance research, `live::voiced_chunks_gate`): frames voiced by the F0 tracker and within a level
//! gate of the loudest frame of the last 3 s, cut into chunks of 0.05-0.15 s; each chunk is measured once when it closes, and a reading
//! pools the frame values of the chunks that ended in the last `window` seconds (weight: median; breathiness: mean, as the saved take).
//! Candidates ([`Spec`]):
//! - weight, H1*-H2* at a given formant ceiling (the person's last check-in, `Ceiling::Fixed`) or at Praat's convention by the running
//!   median pitch (`Ceiling::F0Rule`: 5000 Hz below 165 Hz, else 5500 Hz);
//! - weight, H1-H2 uncorrected (no formants);
//! - breathiness, Praat CPPS of the frames centred in the chunk (the chunk padded by `CPPS_PAD_S` on each side for the 100 ms window
//!   and the 20 ms time smoothing); frames every 2 ms as Praat, or every 4 ms (half the cost, same 20 ms smoothing).
//!
//! Nothing here is fitted; the research subtracts one calibration constant per candidate (in the scorer).

use crate::cpps::{cpps_within, CppsSettings, TrendFit};
use crate::f0::{F0Track, F0_CENSOR_HZ};
use crate::formants::{Method, Tracker};
use crate::live::{voiced_chunks_gate, LEVEL_DROP_DB, LOOKAHEAD_S};
use crate::scale::median;
use crate::weight::token_weight;

/// Stricter level gate ("nucleus"): only frames within this many dB of the recent loudest frame (vowel nuclei rather than consonants).
pub const NUCLEUS_DROP_DB: f64 = 10.0;
/// Padding around a chunk for its CPPS frames (s): half the 100 ms window, half the 20 ms smoothing, and 20 ms for the resampler.
pub const CPPS_PAD_S: f64 = 0.08;
/// Pitch (Hz) of the ceiling rule: below it 5000 Hz, else 5500 Hz (Praat's defaults for men and women).
pub const F0_RULE_HZ: f64 = 165.0;
/// Memory of the running pitch median of the ceiling rule (s).
pub const F0_RULE_MEMORY_S: f64 = 3.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Ceiling {
    /// A known ceiling (Hz): the one of the person's last saved check-in.
    Fixed(f64),
    /// Praat's convention by the running median pitch.
    F0Rule,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Measure {
    /// H1*-H2* (dB), Iseli-Alwan corrected.
    WeightCorrected(Ceiling),
    /// H1-H2 (dB), uncorrected.
    WeightRaw,
    /// Praat CPPS (dB), robust trend fit, frames every `step` s (Praat's default 0.002; time smoothing 20 ms either way).
    Cpps(f64),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Spec {
    pub measure: Measure,
    /// Level gate of the front end (dB below the recent loudest frame).
    pub gate_db: f64,
}

impl Spec {
    pub fn is_cpps(&self) -> bool {
        matches!(self.measure, Measure::Cpps(_))
    }
    /// Time after a chunk's end before it can be measured (s): the F0 look-ahead, or the CPPS padding.
    pub fn delay_s(&self) -> f64 {
        if self.is_cpps() {
            CPPS_PAD_S.max(LOOKAHEAD_S)
        } else {
            LOOKAHEAD_S
        }
    }
    /// Fewest frames (and chunks) in a window of `w` s for a reading: 0.1 + 0.1 w s of frames, at most 0.6 s (1 s: 0.2, 3 s: 0.4,
    /// 6 s: 0.6; weight frames every 10 ms, CPPS frames every 2 ms), and 2 chunks (windows under 2 s) or 3.
    pub fn min_frames(&self, w: f64) -> (usize, usize) {
        let secs = (0.1 + 0.1 * w).min(0.6);
        let per_s = match self.measure {
            Measure::Cpps(step) => 1.0 / step,
            _ => 100.0,
        };
        ((secs * per_s).round() as usize, if w < 2.0 { 2 } else { 3 })
    }
}

/// Default candidates of the research with their names (`ceiling` = the person's last check-in ceiling for W1).
pub fn candidates(ceiling: f64) -> Vec<(&'static str, Spec)> {
    let fixed = if ceiling.is_finite() {
        Ceiling::Fixed(ceiling)
    } else {
        Ceiling::F0Rule
    };
    vec![
        (
            "W1",
            Spec {
                measure: Measure::WeightCorrected(fixed),
                gate_db: LEVEL_DROP_DB,
            },
        ),
        (
            "W1n",
            Spec {
                measure: Measure::WeightCorrected(fixed),
                gate_db: NUCLEUS_DROP_DB,
            },
        ),
        (
            "W1f",
            Spec {
                measure: Measure::WeightCorrected(Ceiling::F0Rule),
                gate_db: LEVEL_DROP_DB,
            },
        ),
        (
            "W2",
            Spec {
                measure: Measure::WeightRaw,
                gate_db: LEVEL_DROP_DB,
            },
        ),
        (
            "B1",
            Spec {
                measure: Measure::Cpps(0.002),
                gate_db: LEVEL_DROP_DB,
            },
        ),
        (
            "B1n",
            Spec {
                measure: Measure::Cpps(0.002),
                gate_db: NUCLEUS_DROP_DB,
            },
        ),
        (
            "B1h",
            Spec {
                measure: Measure::Cpps(0.004),
                gate_db: LEVEL_DROP_DB,
            },
        ),
    ]
}

/// Running median pitch (Hz) of the voiced frames in (t - memory, t].
fn running_f0(f0: &F0Track, t: f64) -> f64 {
    let (a, b) = (
        ((t - F0_RULE_MEMORY_S) / f0.hop).ceil().max(0.0) as usize,
        ((t / f0.hop).floor() as usize + 1).min(f0.f0.len()),
    );
    let mut v: Vec<f64> = f0
        .f0
        .get(a..b)
        .unwrap_or(&[])
        .iter()
        .cloned()
        .filter(|&x| x > F0_CENSOR_HZ)
        .collect();
    median(&mut v)
}

/// Frame values of one chunk `iv` (s) of the stream `x`.
pub fn chunk_values(x: &[f64], fs: u32, f0: &F0Track, iv: (f64, f64), spec: &Spec, tracker: &mut Tracker) -> Vec<f64> {
    let n = x.len();
    let (a, b) = ((iv.0 * fs as f64) as usize, ((iv.1 * fs as f64) as usize).min(n));
    if b <= a {
        return vec![];
    }
    match spec.measure {
        Measure::Cpps(step) => {
            let pa = ((iv.0 - CPPS_PAD_S).max(0.0) * fs as f64) as usize;
            let pb = (((iv.1 + CPPS_PAD_S) * fs as f64) as usize).min(n);
            let off = pa as f64 / fs as f64;
            let st = CppsSettings {
                fit: TrendFit::Robust,
                time_step: step,
                ..CppsSettings::default()
            };
            match cpps_within(&x[pa..pb], fs, &st, Some(&[(iv.0 - off, iv.1 - off)])) {
                Some(c) => c.cpp_db.into_iter().filter(|v| v.is_finite()).collect(),
                None => vec![],
            }
        }
        Measure::WeightRaw => {
            let seg = &x[a..b];
            token_weight(seg, fs, iv.0, f0, None)
                .map(|w| w.frames.iter().map(|f| f.h1h2()).filter(|v| v.is_finite()).collect())
                .unwrap_or_default()
        }
        Measure::WeightCorrected(c) => {
            let seg = &x[a..b];
            let ceil = match c {
                Ceiling::Fixed(v) => v,
                Ceiling::F0Rule => {
                    if running_f0(f0, iv.1) < F0_RULE_HZ {
                        5000.0
                    } else {
                        5500.0
                    }
                }
            };
            let f0s = crate::analysis::token_f0(f0, iv.0, seg.len() as f64 / fs as f64);
            if !f0s.iter().any(|v| v.is_finite()) {
                return vec![];
            }
            let tr = tracker.track(seg, fs, ceil, Method::Dap, 10, &f0s);
            token_weight(seg, fs, iv.0, f0, Some((&tr, ceil)))
                .map(|w| {
                    w.frames
                        .iter()
                        .map(|f| f.h1h2_star())
                        .filter(|v| v.is_finite())
                        .collect()
                })
                .unwrap_or_default()
        }
    }
}

struct Chunk {
    end: f64,
    values: Vec<f64>,
}

/// Streaming estimator of one candidate: chunks are pushed as they close; `reading` pools the chunks that end inside a window.
pub struct LiveVq {
    pub spec: Spec,
    chunks: std::collections::VecDeque<Chunk>,
    tracker: Tracker,
    /// Longest window asked for (chunks older than it are dropped).
    keep_s: f64,
}

impl LiveVq {
    pub fn new(spec: Spec, keep_s: f64) -> LiveVq {
        LiveVq {
            spec,
            chunks: Default::default(),
            tracker: Tracker::default(),
            keep_s,
        }
    }

    pub fn push(&mut self, x: &[f64], fs: u32, f0: &F0Track, iv: (f64, f64)) {
        let values = chunk_values(x, fs, f0, iv, &self.spec, &mut self.tracker);
        self.chunks.push_back(Chunk { end: iv.1, values });
    }

    /// Reading at time `now` over the chunks ending in (now - w, now]; None with too little material.
    pub fn reading(&mut self, now: f64, w: f64) -> Option<f64> {
        while self.chunks.front().map_or(false, |c| c.end <= now - self.keep_s) {
            self.chunks.pop_front();
        }
        let inw: Vec<&Chunk> = self
            .chunks
            .iter()
            .filter(|c| c.end > now - w && c.end <= now && !c.values.is_empty())
            .collect();
        let nf: usize = inw.iter().map(|c| c.values.len()).sum();
        let (min_f, min_c) = self.spec.min_frames(w);
        if nf < min_f || inw.len() < min_c {
            return None;
        }
        let mut v: Vec<f64> = inw.iter().flat_map(|c| c.values.iter().cloned()).collect();
        let r = if self.spec.is_cpps() {
            v.iter().sum::<f64>() / v.len() as f64
        } else {
            median(&mut v)
        };
        r.is_finite().then_some(r)
    }
}

/// One live run over a stream, updates every `update_s`, for each window in `windows`: per update the time, one reading per window
/// (NaN = none), whether each window held at least w/3 s of voiced F0 frames available by then, and the cost (s, from `clock`) of the
/// update (chunk pushes plus the readings of every window).
pub struct VqRun {
    pub t: Vec<f64>,
    pub value: Vec<Vec<f64>>,
    pub eligible: Vec<Vec<bool>>,
    pub cost_s: Vec<f64>,
}

/// A live run stepped one update at a time (the WASM cost bench times each `step`). The F0 track and the voiced chunks of the stream are
/// given or computed up front: live, the F0 track is the live pitch tracker's (already paid for), and the chunk gate is a running maximum.
pub struct Stepper<'a> {
    x: Vec<f64>,
    fs: u32,
    f0: &'a F0Track,
    chunks: Vec<(f64, f64)>,
    live: LiveVq,
    windows: Vec<f64>,
    update_s: f64,
    dur: f64,
    next: usize,
    k: usize,
}

impl<'a> Stepper<'a> {
    pub fn new(pcm: &[f32], fs: u32, f0: &'a F0Track, spec: Spec, windows: &[f64], update_s: f64) -> Stepper<'a> {
        let wmax = windows.iter().cloned().fold(0.0, f64::max);
        Stepper {
            x: pcm.iter().map(|&v| v as f64).collect(),
            fs,
            f0,
            chunks: voiced_chunks_gate(pcm, fs, f0, spec.gate_db),
            live: LiveVq::new(spec, wmax),
            windows: windows.to_vec(),
            update_s,
            dur: pcm.len() as f64 / fs as f64,
            next: 0,
            k: 1,
        }
    }

    /// One update: (time of the update, time the readings refer to, one reading per window); None after the end of the stream.
    pub fn step(&mut self) -> Option<(f64, f64, Vec<Option<f64>>)> {
        let now = self.k as f64 * self.update_s;
        let delay = self.live.spec.delay_s();
        if now > self.dur + delay + 1e-9 {
            return None;
        }
        while self.next < self.chunks.len() && self.chunks[self.next].1 + delay <= now + 1e-9 {
            self.live.push(&self.x, self.fs, self.f0, self.chunks[self.next]);
            self.next += 1;
        }
        let at = now - delay;
        let vs = self.windows.iter().map(|&w| self.live.reading(at, w)).collect();
        self.k += 1;
        Some((now, at, vs))
    }
}

pub fn run_stream(
    pcm: &[f32],
    fs: u32,
    f0: &F0Track,
    spec: Spec,
    windows: &[f64],
    update_s: f64,
    clock: &mut dyn FnMut() -> f64,
) -> VqRun {
    let mut sp = Stepper::new(pcm, fs, f0, spec, windows, update_s);
    let voiced: Vec<f64> = (0..f0.f0.len())
        .filter(|&i| f0.f0[i] > F0_CENSOR_HZ)
        .map(|i| i as f64 * f0.hop)
        .collect();
    let mut out = VqRun {
        t: vec![],
        value: vec![vec![]; windows.len()],
        eligible: vec![vec![]; windows.len()],
        cost_s: vec![],
    };
    loop {
        let t0 = clock();
        let Some((now, at, vs)) = sp.step() else {
            break;
        };
        out.cost_s.push(clock() - t0);
        out.t.push(now);
        for (j, &w) in windows.iter().enumerate() {
            out.value[j].push(vs[j].unwrap_or(f64::NAN));
            let nv = voiced.iter().filter(|&&t| t > at - w && t <= at).count() as f64 * f0.hop;
            out.eligible[j].push(nv >= w / 3.0);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::f0::track_f0;

    /// Pulse train through two resonances, with `h1_db` extra gain on the first harmonic (a one-pole-ish low shelf done in the
    /// source: a sinusoid at F0 added to the pulses) and white noise at `noise` relative amplitude; vowels change every 0.25 s.
    fn talker(f0c: f64, h1_gain: f64, noise: f64, fs: u32, secs: f64) -> Vec<f32> {
        let vowels = [(700.0, 1200.0), (300.0, 2300.0), (450.0, 1900.0), (600.0, 1000.0)];
        let n = (secs * fs as f64) as usize;
        let mut y = vec![0f32; n];
        let mut ph = 0.0;
        let mut ph1: f64 = 0.0;
        let (mut z1, mut z2) = ([0.0f64; 2], [0.0f64; 2]);
        let mut rng: u64 = 12345;
        for i in 0..n {
            let t = i as f64 / fs as f64;
            let seg = (t / 0.25) as usize;
            let voiced = t - seg as f64 * 0.25 < 0.2;
            let (f1, f2) = vowels[seg % vowels.len()];
            let f0 = f0c * (1.0 + 0.04 * (2.0 * std::f64::consts::PI * 0.7 * t).sin());
            ph += f0 / fs as f64;
            ph1 += 2.0 * std::f64::consts::PI * f0 / fs as f64;
            let mut src = 0.0;
            if ph >= 1.0 {
                ph -= 1.0;
                if voiced {
                    src = 1.0;
                }
            }
            if voiced {
                src += h1_gain * ph1.sin() * 0.02;
                rng ^= rng << 13;
                rng ^= rng >> 7;
                rng ^= rng << 17;
                src += noise * ((rng % 20001) as f64 / 10000.0 - 1.0);
            }
            let res = |x: f64, z: &mut [f64; 2], fc: f64, bw: f64| {
                let r = (-std::f64::consts::PI * bw / fs as f64).exp();
                let a1 = 2.0 * r * (2.0 * std::f64::consts::PI * fc / fs as f64).cos();
                let o = x + a1 * z[0] - r * r * z[1];
                z[1] = z[0];
                z[0] = o;
                o
            };
            let a = res(src, &mut z1, f1, 80.0);
            y[i] = (res(a, &mut z2, f2, 120.0) * 0.002) as f32;
        }
        y
    }

    fn mean_reading(x: &[f32], spec: Spec) -> f64 {
        let fs = 16000;
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
        let r = run_stream(x, fs, &f0, spec, &[3.0], 0.1, &mut || 0.0);
        let v: Vec<f64> = r.value[0].iter().cloned().filter(|v| v.is_finite()).collect();
        assert!(!v.is_empty(), "{spec:?} gave no reading");
        v.iter().sum::<f64>() / v.len() as f64
    }

    #[test]
    fn weight_rises_with_the_first_harmonic() {
        for (_, spec) in candidates(5000.0).into_iter().filter(|(_, s)| !s.is_cpps()) {
            let lo = mean_reading(&talker(130.0, 0.0, 0.0, 16000, 4.0), spec);
            let hi = mean_reading(&talker(130.0, 3.0, 0.0, 16000, 4.0), spec);
            assert!(hi - lo > 2.0, "{spec:?}: {lo:.2} -> {hi:.2}");
        }
    }

    #[test]
    fn cpps_falls_with_noise() {
        for (_, spec) in candidates(5000.0).into_iter().filter(|(_, s)| s.is_cpps()) {
            let clean = mean_reading(&talker(130.0, 0.0, 0.0, 16000, 4.0), spec);
            let noisy = mean_reading(&talker(130.0, 0.0, 0.05, 16000, 4.0), spec);
            assert!(clean - noisy > 1.0, "{spec:?}: {clean:.2} -> {noisy:.2}");
        }
    }

    #[test]
    fn min_frames_grow_with_the_window() {
        let s = Spec {
            measure: Measure::Cpps(0.002),
            gate_db: 25.0,
        };
        assert_eq!(s.min_frames(1.0), (100, 2));
        assert_eq!(s.min_frames(3.0), (200, 3));
        assert_eq!(s.min_frames(6.0), (300, 3));
        let w = Spec {
            measure: Measure::WeightRaw,
            gate_db: 25.0,
        };
        assert_eq!(w.min_frames(1.0), (20, 2));
        assert_eq!(w.min_frames(6.0), (60, 3));
    }
}
