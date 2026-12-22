//! Live weight and breathiness candidates (research, `docs/research/prereg-live-vq.md`). The app runs the breathiness one (B1h, 6 s, gate
//! G15) through `livebreath`.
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

use crate::cpps::{CppsPlan, CppsSettings, TrendFit};
use crate::f0::{F0Track, F0_CENSOR_HZ};
use crate::formants::{Method, Tracker};
use crate::live::{frame_levels, voiced_chunks_mask, LEVEL_DROP_DB, LOOKAHEAD_S};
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
    /// Speech gate of the live pitch tracker on top of the level gate (`docs/research/prereg-live-vq-gate.md`), or none.
    pub speech: Option<SpeechGate>,
}

/// The speech gate of the live weight and breathiness research, modelled on the voicing gate of round 1 of the live pitch
/// (`docs/research/prereg-live-vq-gate.md`). It is NOT the app's pitch gate: the pitch `Classifier` (`app/src/lib/livepitch.ts`) is
/// shipped with no level test, and its optional gate (off) moves the noise floor only on unvoiced frames, so in a held note longer
/// than the floor's window the floor stays where it was. Here a frame counts when the F0 tracker calls it voiced, pYIN's voicing
/// probability is at least `theta`, its level is at least `margin_db` above the noise floor (the quietest frame the tracker calls
/// unvoiced among the last `FLOOR_FRAMES` frames, the most recent of which never expires), and it belongs to a run of at least
/// `min_run` such frames (gaps of up to `HANGOVER` frames after a shown frame do not restart the count). When old floor entries
/// expire is `floor`: with `FloorRule::EveryFrame` (the gate study's) after a held voiced stretch of more than `FLOOR_FRAMES` the
/// floor is the level of the last unvoiced frame before it (a loud breath or onset), not the quietest one (test
/// `held_vowel_after_a_loud_breath_is_gated_once_the_quiet_floor_expires` in `livebreath`); with `FloorRule::UnvoicedOnly(5)`
/// (`G15u5`, the app's live breathiness since part B of `docs/research/prereg-live-octave-ref-breath-floor.md`) the floor holds
/// through the vowel.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SpeechGate {
    pub margin_db: f64,
    pub min_run: usize,
    pub theta: f64,
    /// When old floor entries expire (`docs/research/prereg-live-octave-ref-breath-floor.md`, part B).
    pub floor: FloorRule,
}

/// When the noise floor's old entries expire.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FloorRule {
    /// On every frame, voiced or not (the gate study's rule): in a held voiced stretch longer than `FLOOR_FRAMES` the floor rises
    /// to the last unvoiced frame before it.
    EveryFrame,
    /// Only on unvoiced frames, as the app's live pitch `Classifier` (`floorRun`): in a held voiced stretch the floor stays where it
    /// was. Only unvoiced runs of at least this many frames enter the floor and expire old entries (1: every unvoiced frame), so a
    /// short dropout inside a held vowel does not become the floor.
    UnvoicedOnly(usize),
}

/// Frames of the noise floor's memory (3 s at 10 ms), the same length as the app's live pitch (`FLOOR_N`); the expiry rule differs (see [`SpeechGate`]).
pub const FLOOR_FRAMES: usize = 300;
/// The same value as the app's live pitch (`HANGOVER`).
pub const HANGOVER: usize = 3;
/// Frames whose level window is more than this share exact zeros do not set the noise floor: digital silence, which only the joins
/// of the research streams have (a frame half in a join would set the floor below the room's noise).
pub const SILENCE_SHARE: f64 = 0.05;

/// Per frame of a 10 ms track: does its level window (as `live::frame_levels`) hold more than `SILENCE_SHARE` exact zeros?
pub(crate) fn silent_frames(x: &[f32], fs: u32, hop: f64, n: usize) -> Vec<bool> {
    let half = (0.0125 * fs as f64) as usize;
    let mut cz = vec![0usize; x.len() + 1];
    for (i, &v) in x.iter().enumerate() {
        cz[i + 1] = cz[i] + (v == 0.0) as usize;
    }
    (0..n)
        .map(|i| {
            let c = (i as f64 * hop * fs as f64) as usize;
            let (a, b) = (c.saturating_sub(half).min(x.len()), (c + half).min(x.len()));
            b <= a || (cz[b] - cz[a]) as f64 > SILENCE_SHARE * (b - a) as f64
        })
        .collect()
}

/// [`silent_frames`] of the one frame centred at sample `c` of `x`.
pub(crate) fn silent_at(x: &[f32], c: usize, half: usize) -> bool {
    let (a, b) = (c.saturating_sub(half).min(x.len()), (c + half).min(x.len()));
    b <= a || x[a..b].iter().filter(|&&v| v == 0.0).count() as f64 > SILENCE_SHARE * (b - a) as f64
}

/// Which frames of the F0 track pass the speech gate `g` (causal; the frame level as `live::frame_levels`).
pub fn speech_frames(x: &[f32], fs: u32, f0: &F0Track, g: &SpeechGate) -> Vec<bool> {
    speech_frames_floor(x, fs, f0, g).0
}

/// [`speech_frames`] and, per frame, the noise floor (dB) the gate held at that frame: the quietest unvoiced frame of the last
/// `FLOOR_FRAMES`, None while there is none.
pub fn speech_frames_floor(x: &[f32], fs: u32, f0: &F0Track, g: &SpeechGate) -> (Vec<bool>, Vec<Option<f64>>) {
    let n = f0.f0.len();
    let lv = frame_levels(x, fs, f0.hop, n);
    let silent = silent_frames(x, fs, f0.hop, n);
    speech_frames_floor_at(&lv, &silent, f0, g)
}

/// [`speech_frames_floor`] from the frame levels (`live::frame_levels`) and the digital-silence flags (`silent_frames`) of the
/// track's frames, computed elsewhere (`livebreath` keeps them from one update to the next).
pub fn speech_frames_floor_at(lv: &[f64], silent: &[bool], f0: &F0Track, g: &SpeechGate) -> (Vec<bool>, Vec<Option<f64>>) {
    let n = f0.f0.len();
    let mut shown = vec![false; n];
    let mut floors = vec![None; n];
    let mut dq: std::collections::VecDeque<(usize, f64)> = Default::default(); // unvoiced levels, increasing: the head is the floor
    let mut pending: Vec<usize> = vec![];
    let mut last: Option<usize> = None;
    let (mut uv, mut uv_run): (Vec<(usize, f64)>, usize) = (vec![], 0); // unvoiced frames of the current run not yet in the floor
    for i in 0..n {
        let (f, db) = (f0.f0[i], lv[i]);
        let min_run = match g.floor {
            FloorRule::EveryFrame => 1,
            FloorRule::UnvoicedOnly(r) => r.max(1),
        };
        if f <= 0.0 {
            uv_run += 1;
            if !silent[i] {
                uv.push((i, db));
            }
        } else {
            uv_run = 0;
            uv.clear();
        }
        if f <= 0.0 && uv_run >= min_run {
            for &(j, d) in &uv {
                while dq.back().is_some_and(|&(_, b)| b >= d) {
                    dq.pop_back();
                }
                dq.push_back((j, d));
            }
            uv.clear();
        }
        if g.floor == FloorRule::EveryFrame || (f <= 0.0 && uv_run >= min_run) {
            while dq.len() > 1 && dq.front().is_some_and(|&(j, _)| j + FLOOR_FRAMES <= i) {
                dq.pop_front();
            }
        }
        floors[i] = dq.front().map(|&(_, fl)| fl);
        let vp = f0.voiced_prob.get(i).copied().unwrap_or(1.0);
        let pass = f > 0.0 && vp >= g.theta && dq.front().is_none_or(|&(_, fl)| db - fl >= g.margin_db);
        if !pass {
            pending.clear();
            continue;
        }
        if g.min_run <= 1 || last.is_some_and(|l| i - l <= HANGOVER + 1) {
            shown[i] = true;
            last = Some(i);
            continue;
        }
        pending.push(i);
        if pending.len() >= g.min_run {
            for &j in &pending {
                shown[j] = true;
            }
            last = Some(i);
            pending.clear();
        }
    }
    (shown, floors)
}

/// The gates of the gate study (`docs/research/prereg-live-vq-gate.md`): name, margin over the noise floor (dB), shortest run (frames).
pub const GATES: [(&str, f64, usize); 4] = [("G6", 6.0, 6), ("G10", 10.0, 8), ("G10L", 10.0, 15), ("G15", 15.0, 8)];

/// A gate of [`GATES`] by name, with the gate study's floor rule (`FloorRule::EveryFrame`); with the suffix `u` (`G15u`) the floor
/// moves only on unvoiced frames (`FloorRule::UnvoicedOnly(1)`), with `u5` only on unvoiced runs of at least 5 frames.
pub fn gate(name: &str) -> Option<SpeechGate> {
    let (base, floor) = match name.rfind('u') {
        Some(k) => {
            let r = &name[k + 1..];
            let run = if r.is_empty() { 1 } else { r.parse().ok()? };
            (&name[..k], FloorRule::UnvoicedOnly(run))
        }
        None => (name, FloorRule::EveryFrame),
    };
    GATES.iter().find(|g| g.0 == base).map(|g| SpeechGate {
        margin_db: g.1,
        min_run: g.2,
        theta: 0.0,
        floor,
    })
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
                speech: None,
            },
        ),
        (
            "W1n",
            Spec {
                measure: Measure::WeightCorrected(fixed),
                gate_db: NUCLEUS_DROP_DB,
                speech: None,
            },
        ),
        (
            "W1f",
            Spec {
                measure: Measure::WeightCorrected(Ceiling::F0Rule),
                gate_db: LEVEL_DROP_DB,
                speech: None,
            },
        ),
        (
            "W2",
            Spec {
                measure: Measure::WeightRaw,
                gate_db: LEVEL_DROP_DB,
                speech: None,
            },
        ),
        (
            "B1",
            Spec {
                measure: Measure::Cpps(0.002),
                gate_db: LEVEL_DROP_DB,
                speech: None,
            },
        ),
        (
            "B1n",
            Spec {
                measure: Measure::Cpps(0.002),
                gate_db: NUCLEUS_DROP_DB,
                speech: None,
            },
        ),
        (
            "B1h",
            Spec {
                measure: Measure::Cpps(0.004),
                gate_db: LEVEL_DROP_DB,
                speech: None,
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

/// CPPS frame values (`Measure::Cpps(step)`) of the chunk `iv` (s) of a stream of which `x` holds the samples from `x0` on (the
/// samples the chunk and its padding need): the same values as [`chunk_values`] on the whole stream.
pub fn cpps_chunk_values(x: &[f64], x0: usize, fs: u32, iv: (f64, f64), step: f64) -> Vec<f64> {
    cpps_chunk_values_with(&cpps_plan(fs, step), x, x0, fs, iv)
}

/// The CPPS settings of `Measure::Cpps(step)` set up for signals at `fs` (for [`cpps_chunk_values_with`]).
pub fn cpps_plan(fs: u32, step: f64) -> CppsPlan {
    let st = CppsSettings {
        fit: TrendFit::Robust,
        time_step: step,
        ..CppsSettings::default()
    };
    CppsPlan::new(fs, &st)
}

/// [`cpps_chunk_values`] with the set-up of [`cpps_plan`]`(fs, step)` done once (the same values).
pub fn cpps_chunk_values_with(plan: &CppsPlan, x: &[f64], x0: usize, fs: u32, iv: (f64, f64)) -> Vec<f64> {
    let end = x0 + x.len();
    let pa = ((iv.0 - CPPS_PAD_S).max(0.0) * fs as f64) as usize;
    let pb = (((iv.1 + CPPS_PAD_S) * fs as f64) as usize).min(end);
    if pa < x0 || pb <= pa {
        return vec![];
    }
    let off = pa as f64 / fs as f64;
    match plan.within(&x[pa - x0..pb - x0], Some(&[(iv.0 - off, iv.1 - off)])) {
        Some(c) => c.cpp_db.into_iter().filter(|v| v.is_finite()).collect(),
        None => vec![],
    }
}

/// Frame values of one chunk `iv` (s) of the stream `x`.
pub fn chunk_values(x: &[f64], fs: u32, f0: &F0Track, iv: (f64, f64), spec: &Spec, tracker: &mut Tracker) -> Vec<f64> {
    let n = x.len();
    let (a, b) = ((iv.0 * fs as f64) as usize, ((iv.1 * fs as f64) as usize).min(n));
    if b <= a {
        return vec![];
    }
    match spec.measure {
        Measure::Cpps(step) => cpps_chunk_values(x, 0, fs, iv, step),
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
            chunks: voiced_chunks_mask(
                pcm,
                fs,
                f0,
                spec.gate_db,
                spec.speech.map(|g| speech_frames(pcm, fs, f0, &g)).as_deref(),
            ),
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
pub(crate) mod tests {
    use super::*;
    use crate::f0::track_f0;

    /// Pulse train through two resonances, with `h1_db` extra gain on the first harmonic (a one-pole-ish low shelf done in the
    /// source: a sinusoid at F0 added to the pulses) and white noise at `noise` relative amplitude; vowels change every 0.25 s.
    pub(crate) fn talker(f0c: f64, h1_gain: f64, noise: f64, fs: u32, secs: f64) -> Vec<f32> {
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

    /// A stream of `levels` (dBFS, one per 10 ms frame, a constant-amplitude tone per frame) with an F0 track that calls the frames
    /// in `voiced` voiced at 150 Hz.
    fn frames_of(levels: &[f64], voiced: &[bool]) -> (Vec<f32>, F0Track) {
        let fs = 16000u32;
        let x: Vec<f32> = levels
            .iter()
            .enumerate()
            .flat_map(|(k, &db)| {
                let a = (2.0f64).sqrt() * 10f64.powf(db / 20.0);
                (0..160).map(move |j| {
                    (a * (2.0 * std::f64::consts::PI * 150.0 * (k * 160 + j) as f64 / fs as f64).sin()) as f32
                })
            })
            .collect();
        let f0 = F0Track {
            hop: 0.01,
            f0: voiced.iter().map(|&v| if v { 150.0 } else { 0.0 }).collect(),
            voiced_prob: voiced.iter().map(|&v| if v { 0.9 } else { 0.1 }).collect(),
        };
        (x, f0)
    }

    #[test]
    fn speech_gate_needs_the_level_over_the_noise_floor_and_a_long_enough_run() {
        let g = SpeechGate {
            margin_db: 10.0,
            min_run: 8,
            theta: 0.0,
            floor: FloorRule::EveryFrame,
        };
        // noise at -50 dBFS; voiced frames at -48 dB (noise the tracker calls voiced) and a vowel at -30 dB
        let mut lv = vec![-50.0; 200];
        let mut vo = vec![false; 200];
        for k in 60..100 {
            lv[k] = -48.0;
            vo[k] = true;
        }
        for k in 120..160 {
            lv[k] = -30.0;
            vo[k] = true;
        }
        // a short loud voiced burst (50 ms): too short to show
        for k in 180..185 {
            lv[k] = -30.0;
            vo[k] = true;
        }
        let (x, f0) = frames_of(&lv, &vo);
        let sh = speech_frames(&x, 16000, &f0, &g);
        assert!(
            sh[60..100].iter().all(|&b| !b),
            "voiced noise 2 dB over the floor passed"
        );
        assert!(sh[122..158].iter().all(|&b| b), "the vowel did not pass");
        assert!(sh[180..185].iter().all(|&b| !b), "a 50 ms burst passed");
        // the shortest run fills in its start: the vowel's first frames are shown too
        assert!(sh[121], "the start of the run was not filled in");
        // without a gate every voiced frame is shown
        let open = SpeechGate {
            margin_db: f64::NEG_INFINITY,
            min_run: 1,
            theta: 0.0,
            floor: FloorRule::EveryFrame,
        };
        let all = speech_frames(&x, 16000, &f0, &open);
        assert_eq!(all, vo);
    }

    #[test]
    fn speech_gate_ignores_digital_silence_for_the_floor() {
        let g = gate("G10").unwrap();
        // digital silence, then noise at -50 dB with voiced frames 4 dB above it
        let mut lv = vec![-200.0; 50];
        lv.extend(vec![-50.0; 150]);
        let mut vo = vec![false; 200];
        for k in 120..170 {
            lv[k] = -46.0;
            vo[k] = true;
        }
        let (mut x, f0) = frames_of(&lv, &vo);
        for v in x[..50 * 160].iter_mut() {
            *v = 0.0;
        }
        let sh = speech_frames(&x, 16000, &f0, &g);
        let on: Vec<usize> = (0..sh.len()).filter(|&i| sh[i]).collect();
        assert!(on.is_empty(), "the floor came from digital silence: {on:?}");
    }

    #[test]
    fn gated_estimator_gives_no_reading_on_voiced_noise_and_the_same_on_clean_speech() {
        let fs = 16000;
        let talk = talker(130.0, 0.0, 0.0, fs, 4.0);
        let x: Vec<f64> = talk.iter().map(|&v| v as f64).collect();
        let f0 = track_f0(&x, fs);
        for (_, spec) in candidates(5000.0)
            .into_iter()
            .filter(|(n, _)| *n == "W1f" || *n == "B1h")
        {
            let gated = Spec {
                speech: gate("G10"),
                ..spec
            };
            let a = run_stream(&talk, fs, &f0, spec, &[3.0], 0.1, &mut || 0.0);
            let b = run_stream(&talk, fs, &f0, gated, &[3.0], 0.1, &mut || 0.0);
            let n = |r: &VqRun| r.value[0].iter().filter(|v| v.is_finite()).count();
            assert!(n(&b) as f64 >= 0.9 * n(&a) as f64, "{spec:?}: {} -> {}", n(&a), n(&b));
        }
        // a hum the tracker calls voiced, at a steady level: the 25 dB gate passes it, the speech gate does not
        let hum: Vec<f32> = (0..fs as usize * 4)
            .map(|i| {
                (1..=12)
                    .map(|h| {
                        0.004 / h as f64 * (2.0 * std::f64::consts::PI * 120.0 * h as f64 * i as f64 / fs as f64).sin()
                    })
                    .sum::<f64>() as f32
            })
            .collect();
        let hx: Vec<f64> = hum.iter().map(|&v| v as f64).collect();
        let hf = F0Track {
            voiced_prob: vec![0.5; hx.len() / 160 + 1],
            f0: vec![120.0; hx.len() / 160 + 1],
            hop: 0.01,
        };
        let mut hf2 = hf.clone();
        // every 30th frame unvoiced (the floor needs unvoiced frames)
        for k in (0..hf2.f0.len()).step_by(30) {
            hf2.f0[k] = 0.0;
        }
        for (_, w) in candidates(5000.0)
            .into_iter()
            .filter(|(n, _)| *n == "W1f" || *n == "B1h")
        {
            let n = |sp: Spec| {
                run_stream(&hum, fs, &hf2, sp, &[3.0], 0.1, &mut || 0.0).value[0]
                    .iter()
                    .filter(|v| v.is_finite())
                    .count()
            };
            assert!(n(w) > 0, "the ungated estimator read nothing on the hum");
            assert_eq!(
                n(Spec {
                    speech: gate("G10"),
                    ..w
                }),
                0
            );
        }
    }

    #[test]
    fn min_frames_grow_with_the_window() {
        let s = Spec {
            measure: Measure::Cpps(0.002),
            gate_db: 25.0,
            speech: None,
        };
        assert_eq!(s.min_frames(1.0), (100, 2));
        assert_eq!(s.min_frames(3.0), (200, 3));
        assert_eq!(s.min_frames(6.0), (300, 3));
        let w = Spec {
            measure: Measure::WeightRaw,
            gate_db: 25.0,
            speech: None,
        };
        assert_eq!(w.min_frames(1.0), (20, 2));
        assert_eq!(w.min_frames(6.0), (60, 3));
    }
}
