//! Live resonance candidates (M4c research, `docs/research/prereg-live-resonance.md`). Not used by the app or the pipeline.
//!
//! A live estimator sees only the microphone stream: no transcript and no forced alignment, so no vowel identity in running speech.
//! The stream is cut into short voiced chunks (F0 voiced and within `LEVEL_DROP_DB` of the recent level, at most `CHUNK_MAX_S` long),
//! each chunk is measured once when it closes, and a reading is the fit over the chunks of the last `window` seconds. Three candidates:
//! - [`Kind::FreeHstw`] (L1): HSTW (`hstw.rs`) with the vowel unknown: each frame's cost at a warp is the mixture (soft minimum) over
//!   the ten vowel templates; the warp minimises the summed cost. Harmonic frames only, no formant tracker.
//! - [`Kind::PooledFormant`] (L2): `m0avg` (DAP formants at the five ceilings, averaged-fit ceiling weights, Huber pool) with every chunk
//!   treated as one pseudo-vowel whose norm is the log-mean of the ten vowel norms (a long-term formant scale).
//! - [`Kind::HeldVowel`] (L3): the vowel is known because the drill asks for it ("heed" /IY/, "who'd" /UW/): `m0avg` with that vowel's
//!   norm and HSTW with that vowel's template, averaged with weight 1/2 each (fixed; no bootstrap live).
//!
//! - [`Kind::Labelled`] (LV, `docs/research/prereg-live-vowels.md`): running speech with a frame-level vowel label from outside (the live
//!   vowel labeller of `crates/align`, or the forced alignment as an oracle). Chunks are runs of voiced, loud frames with one vowel label;
//!   each chunk is a token of that vowel; the reading is 1/2 `m0avg` (each token against its vowel's norm) + 1/2 HSTW (each token's frames
//!   against its vowel's template), as L3 with many vowels.
//!
//! The frozen models are the saved-take fuse models (`analysis::FUSE_MODELS`); nothing here is fitted. Readings are ln s in the gauge
//! of those models, before the per-candidate calibration constant of the research (applied by the scorer, not here).

use crate::analysis::token_f0;
use crate::f0::{F0Track, F0_CENSOR_HZ};
use crate::formants::{frame_times, Method, Tracker, CEILINGS};
use crate::hstw::{self, harmonic_frame, HarmonicScratch, Templates, GRID_STEP, THETA_RANGE};
use crate::m3b::{m0avg, Models, Norms};
use crate::tokens::Token;

/// Longest chunk (s): a chunk is measured when it closes, so this bounds the delay of the measurement.
pub const CHUNK_MAX_S: f64 = 0.15;
/// Shortest chunk kept (s).
pub const CHUNK_MIN_S: f64 = 0.05;
/// A frame is used only within this many dB of the loudest frame of the last `LEVEL_MEMORY_S` (vowel nuclei, not weak consonants).
pub const LEVEL_DROP_DB: f64 = 25.0;
pub const LEVEL_MEMORY_S: f64 = 3.0;
/// Look-ahead of the F0 tracker (s), as in the app's live pitch (`app/src/lib/livepitch.ts` LOOKAHEAD_S).
pub const LOOKAHEAD_S: f64 = 0.045;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind {
    FreeHstw,
    PooledFormant,
    /// The known vowel's label in the fuse models ("IY" or "UW").
    HeldVowel(&'static str),
    /// Running speech, each chunk labelled with a vowel from outside.
    Labelled,
}

impl Kind {
    pub fn name(&self) -> String {
        match self {
            Kind::FreeHstw => "L1".into(),
            Kind::PooledFormant => "L2".into(),
            Kind::HeldVowel(v) => format!("L3_{}", v.to_lowercase()),
            Kind::Labelled => "LV".into(),
        }
    }
    fn needs_formants(&self) -> bool {
        !matches!(self, Kind::FreeHstw)
    }
    fn needs_curve(&self) -> bool {
        !matches!(self, Kind::PooledFormant)
    }
    /// Fewest analysed frames and chunks in the window for a reading.
    pub fn min_frames(&self) -> (usize, usize) {
        match self {
            Kind::HeldVowel(_) | Kind::Labelled => (20, 3),
            _ => (40, 3),
        }
    }
}

/// The frozen saved-take models plus the pseudo-vowel norm of L2.
pub struct LiveModels {
    pub models: Models,
    /// ln Hz of F1..F3: mean over the ten vowels of the norms.
    pub mu_star: [f64; 3],
}

impl LiveModels {
    pub fn frozen() -> LiveModels {
        let models = Models::from_json(crate::analysis::FUSE_MODELS).expect("frozen fuse models");
        let n = models.norms.mu.len() as f64;
        let mut mu_star = [0.0; 3];
        for m in &models.norms.mu {
            for k in 0..3 {
                mu_star[k] += m[k] / n;
            }
        }
        LiveModels { models, mu_star }
    }
}

/// Frame level (dB re full scale, 25 ms RMS) at the F0 frame centres.
pub(crate) fn frame_levels(x: &[f32], fs: u32, hop: f64, n: usize) -> Vec<f64> {
    let half = level_half(fs);
    (0..n).map(|i| level_at(x, frame_centre(i, hop, fs), half)).collect()
}

/// Half the 25 ms level window of [`frame_levels`] (samples).
pub(crate) fn level_half(fs: u32) -> usize {
    (0.0125 * fs as f64) as usize
}

/// Sample index of the centre of frame `i` as [`frame_levels`] places it (the float product truncated, as it always was: for some `i`
/// it is one sample before `i hop fs`).
pub(crate) fn frame_centre(i: usize, hop: f64, fs: u32) -> usize {
    (i as f64 * hop * fs as f64) as usize
}

/// The level of [`frame_levels`] of the frame centred at sample `c` of `x`.
pub(crate) fn level_at(x: &[f32], c: usize, half: usize) -> f64 {
    let (a, b) = (c.saturating_sub(half), (c + half).min(x.len()));
    if b <= a {
        return -200.0;
    }
    let e: f64 = x[a..b].iter().map(|&v| (v as f64) * (v as f64)).sum::<f64>() / (b - a) as f64;
    10.0 * (e + 1e-20).log10()
}

/// Voiced chunks (start, end) in s of a stream, causally: frames voiced by the F0 track (above the creak floor) and within
/// `LEVEL_DROP_DB` of the loudest frame of the last `LEVEL_MEMORY_S`; runs split into equal pieces of at most `CHUNK_MAX_S`.
pub fn voiced_chunks(x: &[f32], fs: u32, f0: &F0Track) -> Vec<(f64, f64)> {
    voiced_chunks_gate(x, fs, f0, LEVEL_DROP_DB)
}

/// [`voiced_chunks`] with another level gate: frames within `drop_db` of the loudest frame of the last `LEVEL_MEMORY_S`.
pub fn voiced_chunks_gate(x: &[f32], fs: u32, f0: &F0Track, drop_db: f64) -> Vec<(f64, f64)> {
    voiced_chunks_mask(x, fs, f0, drop_db, None)
}

/// [`voiced_chunks_gate`] keeping only the frames where `mask` (one per F0 frame) is true, when given.
pub fn voiced_chunks_mask(x: &[f32], fs: u32, f0: &F0Track, drop_db: f64, mask: Option<&[bool]>) -> Vec<(f64, f64)> {
    voiced_runs_mask(x, fs, f0, drop_db, mask)
        .into_iter()
        .flat_map(|(a, i)| cut_run(a, i, f0.hop))
        .collect()
}

/// The voiced runs of `voiced_chunks_mask` as frame index ranges `a..i`, before they are cut.
pub fn voiced_runs_mask(x: &[f32], fs: u32, f0: &F0Track, drop_db: f64, mask: Option<&[bool]>) -> Vec<(usize, usize)> {
    let lv = frame_levels(x, fs, f0.hop, f0.f0.len());
    voiced_runs_at(&lv, f0, drop_db, mask)
}

/// [`voiced_runs_mask`] from the frame levels (`frame_levels`) of the track's frames, computed elsewhere.
pub fn voiced_runs_at(lv: &[f64], f0: &F0Track, drop_db: f64, mask: Option<&[bool]>) -> Vec<(usize, usize)> {
    let n = f0.f0.len();
    let hop = f0.hop;
    let mem = (LEVEL_MEMORY_S / hop).round() as usize;
    let mut ok = vec![false; n];
    let mut dq: std::collections::VecDeque<usize> = Default::default(); // indices with decreasing level (running max)
    for i in 0..n {
        while dq.back().map_or(false, |&j| lv[j] <= lv[i]) {
            dq.pop_back();
        }
        dq.push_back(i);
        while dq.front().map_or(false, |&j| j + mem < i) {
            dq.pop_front();
        }
        let mx = lv[*dq.front().unwrap()];
        ok[i] =
            f0.f0[i] > F0_CENSOR_HZ && lv[i] >= mx - drop_db && mask.is_none_or(|m| m.get(i).copied().unwrap_or(false));
    }
    let mut out = vec![];
    let mut i = 0;
    while i < n {
        if !ok[i] {
            i += 1;
            continue;
        }
        let a = i;
        while i < n && ok[i] {
            i += 1;
        }
        out.push((a, i));
    }
    out
}

/// The chunks (s) of the voiced run of frames `a..i` (frame `k` at `k hop`): the run from half a hop before its first frame to half a
/// hop after its last, cut into the fewest equal pieces of at most `CHUNK_MAX_S`; none when a piece would be under `CHUNK_MIN_S`.
pub fn cut_run(a: usize, i: usize, hop: f64) -> Vec<(f64, f64)> {
    let (t0, t1) = (a as f64 * hop - hop / 2.0, (i - 1) as f64 * hop + hop / 2.0);
    let t0 = t0.max(0.0);
    let len = t1 - t0;
    let k = (len / CHUNK_MAX_S).ceil().max(1.0) as usize;
    let piece = len / k as f64;
    if piece < CHUNK_MIN_S {
        return vec![];
    }
    (0..k).map(|j| (t0 + j as f64 * piece, t0 + (j + 1) as f64 * piece)).collect()
}

/// One chunk as a token record (`tokens::Token` layout): DAP formants at the five ceilings when `formants`, harmonic frames always.
pub fn chunk_token(
    x: &[f64],
    fs: u32,
    f0: &F0Track,
    iv: (f64, f64),
    label: &str,
    formants: bool,
    tracker: &mut Tracker,
    hs: &mut HarmonicScratch,
) -> Option<Token> {
    let (a, b) = ((iv.0 * fs as f64) as usize, ((iv.1 * fs as f64) as usize).min(x.len()));
    if b <= a {
        return None;
    }
    let seg = &x[a..b];
    let dur = seg.len() as f64 / fs as f64;
    let f0s = token_f0(f0, iv.0, dur);
    if !f0s.iter().any(|v| v.is_finite()) {
        return None;
    }
    let fm: Vec<Vec<[f32; 3]>> = if formants {
        CEILINGS
            .iter()
            .map(|&c| {
                let tr = tracker.track(seg, fs, c, Method::Dap, 10, &f0s);
                tr.f.iter().map(|f| [f[0] as f32, f[1] as f32, f[2] as f32]).collect()
            })
            .collect()
    } else {
        vec![]
    };
    let mut frames = vec![];
    for (i, t) in frame_times(dur).iter().enumerate() {
        let centre = a + (t * fs as f64) as usize;
        if let Some(h) = harmonic_frame(x, fs, centre, f0s[i], hs) {
            frames.push(h);
        }
    }
    let mut fv = f0s.clone();
    Some(Token {
        label: label.into(),
        start: iv.0,
        dur,
        stress: -1,
        conf: f32::NAN,
        prev: 0,
        next: 0,
        utt: 0,
        sess: 0,
        half: 0,
        f0: crate::scale::median(&mut fv) as f32,
        formants: fm,
        frames,
    })
}

/// Number of warp grid points (theta from -THETA_RANGE in GRID_STEP).
pub fn grid_len() -> usize {
    (2.0 * THETA_RANGE / GRID_STEP).round() as usize + 1
}

/// Summed HSTW cost of a chunk's frames on the warp grid: with `vowel` that template; with None the mixture (soft minimum, equal
/// priors) over every template, frame by frame. Returns the curve and the number of frames with a cost.
pub fn hstw_curve(tok: &Token, tm: &Templates, vowel: Option<usize>) -> (Vec<f64>, usize) {
    let g = grid_len();
    let mut curve = vec![0.0; g];
    if tok.frames.is_empty() || tm.names.is_empty() {
        return (curve, 0);
    }
    let mut t = tok.clone();
    t.label = tm.names[vowel.unwrap_or(0)].clone();
    let rows = hstw::build_rows(&[&t], tm, None);
    let mut buf = vec![];
    let mut n = 0;
    let vs: Vec<usize> = match vowel {
        Some(v) => vec![v],
        None => (0..tm.names.len()).collect(),
    };
    let mut c = vec![0.0; vs.len()];
    for &(a, b, _, ti) in &rows.spans {
        let mut any = false;
        for k in 0..g {
            let th = -THETA_RANGE + k as f64 * GRID_STEP;
            for (j, &v) in vs.iter().enumerate() {
                c[j] = hstw::frame_cost(&rows, (a, b, v, ti), tm, th, &mut buf);
            }
            if c.iter().all(|&v| v == 0.0) {
                break; // too few usable harmonics: frame_cost gives 0 at every warp
            }
            any = true;
            let m = c.iter().cloned().fold(f64::INFINITY, f64::min);
            let s: f64 = c.iter().map(|&v| (-(v - m)).exp()).sum();
            curve[k] += m - s.ln();
        }
        if any {
            n += 1;
        }
    }
    (curve, n)
}

/// Warp (ln s) at the minimum of a summed curve (grid then parabola, as `hstw::fit`).
pub fn fit_curve(c: &[f64], n: usize) -> f64 {
    hstw::fit_from_costs(-THETA_RANGE, c, n).theta
}

/// L2 on a window's chunks (labelled "*"): `m0avg` with the pseudo-vowel norm.
pub fn pooled_formant(toks: &[&Token], mu_star: [f64; 3]) -> Option<f64> {
    let nm = Norms {
        names: vec!["*".into()],
        mu: vec![mu_star],
    };
    m0avg(toks, &nm, None).map(|e| e.log_s)
}

/// A chunk measured once, kept while it is in the window.
pub struct ChunkStat {
    pub start: f64,
    pub end: f64,
    pub frames: usize,
    pub curve: Vec<f64>,
    pub token: Option<Token>,
}

/// Streaming estimator: chunks are pushed as they close; `reading` fits the chunks that end inside the window.
pub struct Live<'a> {
    pub kind: Kind,
    pub window_s: f64,
    lm: &'a LiveModels,
    vowel: Option<usize>,
    chunks: std::collections::VecDeque<ChunkStat>,
    tracker: Tracker,
    hs: HarmonicScratch,
}

impl<'a> Live<'a> {
    pub fn new(kind: Kind, window_s: f64, lm: &'a LiveModels) -> Live<'a> {
        let vowel = match kind {
            Kind::HeldVowel(v) => Some(lm.models.tmpl.index(v).expect("vowel template")),
            _ => None,
        };
        Live {
            kind,
            window_s,
            lm,
            vowel,
            chunks: Default::default(),
            tracker: Tracker::default(),
            hs: HarmonicScratch::default(),
        }
    }

    /// Measure one closed chunk of the stream `x` (the F0 track `f0` must cover it).
    pub fn push(&mut self, x: &[f64], fs: u32, f0: &F0Track, iv: (f64, f64)) {
        self.push_vowel(x, fs, f0, iv, None)
    }

    /// As `push`; for `Kind::Labelled` the chunk's vowel (index into the fuse templates).
    pub fn push_vowel(&mut self, x: &[f64], fs: u32, f0: &F0Track, iv: (f64, f64), vowel: Option<usize>) {
        self.push_vowel_at(x, fs, f0, iv, vowel, 0.0)
    }

    /// As `push_vowel`, with the chunk kept at `iv + offset` (s): `x` and `f0` may start later than the stream (a trimmed buffer).
    pub fn push_vowel_at(
        &mut self,
        x: &[f64],
        fs: u32,
        f0: &F0Track,
        iv: (f64, f64),
        vowel: Option<usize>,
        offset: f64,
    ) {
        let names = &self.lm.models.tmpl.names;
        let label: &str = match self.kind {
            Kind::PooledFormant => "*",
            Kind::HeldVowel(v) => v,
            Kind::FreeHstw => "",
            Kind::Labelled => match vowel {
                Some(v) if v < names.len() => names[v].as_str(),
                _ => return,
            },
        };
        let label = label.to_string();
        let Some(tok) = chunk_token(
            x,
            fs,
            f0,
            iv,
            &label,
            self.kind.needs_formants(),
            &mut self.tracker,
            &mut self.hs,
        ) else {
            return;
        };
        let (curve, nh) = if self.kind.needs_curve() {
            hstw_curve(
                &tok,
                &self.lm.models.tmpl,
                if self.kind == Kind::Labelled { vowel } else { self.vowel },
            )
        } else {
            (vec![], 0)
        };
        let frames = if self.kind.needs_curve() {
            nh
        } else {
            tok.formants.first().map_or(0, |c| c.len())
        };
        self.chunks.push_back(ChunkStat {
            start: iv.0 + offset,
            end: iv.1 + offset,
            frames,
            curve,
            token: self.kind.needs_formants().then_some(tok),
        });
    }

    /// Chunks held (those of the last window, once `reading` has dropped older ones).
    pub fn n_chunks(&self) -> usize {
        self.chunks.len()
    }

    /// Reading (ln s) at time `now` over the chunks ending in (now - window, now]; None with too little material.
    pub fn reading(&mut self, now: f64) -> Option<f64> {
        while self.chunks.front().map_or(false, |c| c.end <= now - self.window_s) {
            self.chunks.pop_front();
        }
        let inw: Vec<&ChunkStat> = self.chunks.iter().filter(|c| c.end <= now).collect();
        let nf: usize = inw.iter().map(|c| c.frames).sum();
        let (min_f, min_c) = self.kind.min_frames();
        if nf < min_f || inw.len() < min_c {
            return None;
        }
        let curve = || {
            let mut s = vec![0.0; grid_len()];
            for c in &inw {
                for (a, b) in s.iter_mut().zip(&c.curve) {
                    *a += b;
                }
            }
            fit_curve(&s, nf)
        };
        let v = match self.kind {
            Kind::FreeHstw => curve(),
            Kind::PooledFormant => {
                let toks: Vec<&Token> = inw.iter().filter_map(|c| c.token.as_ref()).collect();
                pooled_formant(&toks, self.lm.mu_star)?
            }
            Kind::HeldVowel(_) | Kind::Labelled => {
                let toks: Vec<&Token> = inw.iter().filter_map(|c| c.token.as_ref()).collect();
                let hs = curve();
                match m0avg(&toks, &self.lm.models.norms, None) {
                    Some(e) if e.log_s.is_finite() => 0.5 * e.log_s + 0.5 * hs,
                    _ => hs,
                }
            }
        };
        v.is_finite().then_some(v)
    }
}

/// One run over a whole stream, as a live session would see it: updates every `update_s`; a chunk is pushed at the first update
/// after `end + LOOKAHEAD_S`. Per update: time, reading (NaN = none), whether the window held at least `min_voiced_s` of voiced F0
/// frames available by then (an update that should give a reading), and the cost in s of the update from `clock` (pushes and fit).
pub struct RunOut {
    pub t: Vec<f64>,
    pub value: Vec<f64>,
    pub eligible: Vec<bool>,
    pub cost_s: Vec<f64>,
}

pub fn run_stream(
    pcm: &[f32],
    fs: u32,
    f0: &F0Track,
    kind: Kind,
    window_s: f64,
    update_s: f64,
    min_voiced_s: f64,
    lm: &LiveModels,
    clock: &mut dyn FnMut() -> f64,
) -> RunOut {
    let chunks: Vec<(f64, f64, Option<usize>)> = voiced_chunks(pcm, fs, f0)
        .into_iter()
        .map(|(a, b)| (a, b, None))
        .collect();
    run_chunks(
        pcm,
        fs,
        f0,
        kind,
        &chunks,
        LOOKAHEAD_S,
        window_s,
        update_s,
        min_voiced_s,
        lm,
        clock,
    )
}

/// Labelled chunks (start, end, vowel) of a stream, causally: frames voiced and loud as in `voiced_chunks` whose label is a vowel; runs of
/// one vowel split into equal pieces of at most `CHUNK_MAX_S`, pieces under `CHUNK_MIN_S` dropped. `labels[j]` is the vowel (index into
/// the fuse templates) of labeller frame j, centred at `lab_t0 + lab_hop j` s; the F0 frame at time t takes the nearest labeller frame.
pub fn labelled_chunks(
    x: &[f32],
    fs: u32,
    f0: &F0Track,
    labels: &[Option<usize>],
    lab_t0: f64,
    lab_hop: f64,
) -> Vec<(f64, f64, Option<usize>)> {
    let n = f0.f0.len();
    let hop = f0.hop;
    let lv = frame_levels(x, fs, hop, n);
    let mem = (LEVEL_MEMORY_S / hop).round() as usize;
    let mut lab: Vec<Option<usize>> = vec![None; n];
    let mut dq: std::collections::VecDeque<usize> = Default::default();
    for i in 0..n {
        while dq.back().map_or(false, |&j| lv[j] <= lv[i]) {
            dq.pop_back();
        }
        dq.push_back(i);
        while dq.front().map_or(false, |&j| j + mem < i) {
            dq.pop_front();
        }
        let mx = lv[*dq.front().unwrap()];
        if f0.f0[i] > F0_CENSOR_HZ && lv[i] >= mx - LEVEL_DROP_DB {
            let j = ((i as f64 * hop - lab_t0) / lab_hop).round();
            if j >= 0.0 && (j as usize) < labels.len() {
                lab[i] = labels[j as usize];
            }
        }
    }
    let mut out = vec![];
    let mut i = 0;
    while i < n {
        let Some(v) = lab[i] else {
            i += 1;
            continue;
        };
        let a = i;
        while i < n && lab[i] == Some(v) {
            i += 1;
        }
        let (t0, t1) = ((a as f64 * hop - hop / 2.0).max(0.0), (i - 1) as f64 * hop + hop / 2.0);
        let len = t1 - t0;
        let k = (len / CHUNK_MAX_S).ceil().max(1.0) as usize;
        let piece = len / k as f64;
        if piece < CHUNK_MIN_S {
            continue;
        }
        for j in 0..k {
            out.push((t0 + j as f64 * piece, t0 + (j + 1) as f64 * piece, Some(v)));
        }
    }
    out
}

/// `run_stream` on given chunks (start, end, vowel); a chunk is pushed at the first update after `end + delay_s` (the look-ahead of
/// whatever decided the chunk: the F0 tracker, or the vowel labeller when it waits longer).
#[allow(clippy::too_many_arguments)]
pub fn run_chunks(
    pcm: &[f32],
    fs: u32,
    f0: &F0Track,
    kind: Kind,
    chunks: &[(f64, f64, Option<usize>)],
    delay_s: f64,
    window_s: f64,
    update_s: f64,
    min_voiced_s: f64,
    lm: &LiveModels,
    clock: &mut dyn FnMut() -> f64,
) -> RunOut {
    let x: Vec<f64> = pcm.iter().map(|&v| v as f64).collect();
    let dur = pcm.len() as f64 / fs as f64;
    let mut live = Live::new(kind, window_s, lm);
    let mut out = RunOut {
        t: vec![],
        value: vec![],
        eligible: vec![],
        cost_s: vec![],
    };
    let voiced: Vec<f64> = (0..f0.f0.len())
        .filter(|&i| f0.f0[i] > F0_CENSOR_HZ)
        .map(|i| i as f64 * f0.hop)
        .collect();
    let mut next = 0;
    let mut k = 1;
    loop {
        let now = k as f64 * update_s;
        if now > dur + delay_s + 1e-9 {
            break;
        }
        let t0 = clock();
        while next < chunks.len() && chunks[next].1 + delay_s <= now + 1e-9 {
            let (a, b, v) = chunks[next];
            live.push_vowel(&x, fs, f0, (a, b), v);
            next += 1;
        }
        let v = live.reading(now - delay_s);
        let cost = clock() - t0;
        let lo = now - delay_s - window_s;
        let nv = voiced.iter().filter(|&&t| t > lo && t <= now - delay_s).count() as f64 * f0.hop;
        out.t.push(now);
        out.value.push(v.unwrap_or(f64::NAN));
        out.eligible.push(nv >= min_voiced_s);
        out.cost_s.push(cost);
        k += 1;
    }
    out
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::f0::track_f0;

    /// A buzz through two resonances at `s` times (f1, f2), vowel after vowel, F0 gliding: a crude synthetic talker.
    pub(crate) fn talker(s: f64, f0c: f64, fs: u32, secs: f64) -> Vec<f32> {
        let vowels = [
            (700.0, 1200.0),
            (300.0, 2300.0),
            (320.0, 800.0),
            (450.0, 1900.0),
            (600.0, 1000.0),
        ];
        let n = (secs * fs as f64) as usize;
        let mut y = vec![0f32; n];
        let mut ph = 0.0;
        let (mut z1, mut z2) = ([0.0f64; 2], [0.0f64; 2]);
        for i in 0..n {
            let t = i as f64 / fs as f64;
            let seg = (t / 0.25) as usize;
            let in_seg = t - seg as f64 * 0.25;
            let voiced = in_seg < 0.2;
            let (f1, f2) = vowels[seg % vowels.len()];
            let f0 = f0c * (1.0 + 0.05 * (2.0 * std::f64::consts::PI * 0.7 * t).sin());
            ph += f0 / fs as f64;
            let src = if voiced && ph >= 1.0 {
                ph -= 1.0;
                1.0
            } else {
                if ph >= 1.0 {
                    ph -= 1.0;
                }
                0.0
            };
            let res = |x: f64, z: &mut [f64; 2], fc: f64, bw: f64| {
                let r = (-std::f64::consts::PI * bw / fs as f64).exp();
                let a1 = 2.0 * r * (2.0 * std::f64::consts::PI * fc / fs as f64).cos();
                let a2 = -r * r;
                let o = x + a1 * z[0] + a2 * z[1];
                z[1] = z[0];
                z[0] = o;
                o
            };
            let a = res(src, &mut z1, f1 * s, 80.0 * s);
            let b = res(a, &mut z2, f2 * s, 120.0 * s);
            y[i] = (b * 0.002) as f32;
        }
        y
    }

    #[test]
    fn chunks_are_short_and_voiced() {
        let fs = 16000;
        let x = talker(1.0, 120.0, fs, 3.0);
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
        let c = voiced_chunks(&x, fs, &f0);
        assert!(c.len() >= 8, "{}", c.len());
        for (a, b) in &c {
            assert!(b - a <= CHUNK_MAX_S + 1e-9 && b - a >= CHUNK_MIN_S - 1e-9);
        }
    }

    #[test]
    fn every_candidate_moves_with_the_scale() {
        let fs = 16000;
        let lm = LiveModels::frozen();
        for kind in [Kind::FreeHstw, Kind::PooledFormant] {
            let mut med = vec![];
            for s in [0.9, 1.1] {
                let x = talker(s, 130.0, fs, 4.0);
                let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
                let r = run_stream(&x, fs, &f0, kind, 3.0, 0.1, 1.0, &lm, &mut || 0.0);
                let mut v: Vec<f64> = r.value.iter().cloned().filter(|v| v.is_finite()).collect();
                assert!(!v.is_empty(), "{kind:?} gave no reading");
                med.push(crate::scale::median(&mut v));
            }
            let d = med[1] - med[0];
            assert!(d > 0.05, "{kind:?}: ln s moved {d:.3} for a 0.2 ln change");
        }
    }

    #[test]
    fn labelled_candidate_moves_with_the_scale() {
        let fs = 16000;
        let lm = LiveModels::frozen();
        let names = ["AA", "IY", "UW", "EH", "AO"];
        let mut med = vec![];
        for s in [0.9, 1.1] {
            let x = talker(s, 130.0, fs, 4.0);
            let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
            // labeller frames every 10 ms from 12.5 ms: the talker's vowel while voiced
            let labels: Vec<Option<usize>> = (0..400)
                .map(|j| {
                    let t = 0.0125 + 0.01 * j as f64;
                    let seg = (t / 0.25) as usize;
                    (t - seg as f64 * 0.25 < 0.2).then(|| lm.models.tmpl.index(names[seg % 5]).unwrap())
                })
                .collect();
            let ch = labelled_chunks(&x, fs, &f0, &labels, 0.0125, 0.01);
            assert!(ch.len() >= 8, "{}", ch.len());
            let r = run_chunks(
                &x,
                fs,
                &f0,
                Kind::Labelled,
                &ch,
                0.0925,
                3.0,
                0.1,
                1.0,
                &lm,
                &mut || 0.0,
            );
            let mut v: Vec<f64> = r.value.iter().cloned().filter(|v| v.is_finite()).collect();
            assert!(!v.is_empty(), "no reading");
            med.push(crate::scale::median(&mut v));
        }
        let d = med[1] - med[0];
        // m0avg alone moves by more than 0.1 here; the HSTW half barely moves on this two-resonance talker (its templates are fitted to
        // real voices), so the blend is only checked for direction and some size. Real warps are tested in the research run.
        assert!(d > 0.03, "ln s moved {d:.3} for a 0.2 ln change");
    }
}
