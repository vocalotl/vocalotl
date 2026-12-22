//! Live breathiness for the app: the tested estimator B1h (mean Praat CPPS of the voiced chunks of the last 6 s, speech gate G15,
//! `docs/research/live-vq-gate-results.md`), one stream at a time. The gate's noise floor moves only on unvoiced runs of at least
//! 50 ms (`G15u5`, `docs/research/live-octave-ref-breath-floor-results.md` part B), so a held vowel after a breath is read to its end.
//!
//! The app pushes the microphone samples; the session resamples them to 16 kHz (the rate of the study's streams) and tracks F0 on
//! them itself with the study's tracker (`f0::track_f0`, 10 ms frames), not with the live pitch display's frames: the registered
//! equivalence check found the app's whole path then -0.087 dB off the study on clean Common Voice speech, and a synthetic diagnosis
//! put the difference in the frames (`live-breath-equivalence-results.md`). The gate and the chunking are those of `livevq` and `live`
//! (`speech_frames_floor`, `voiced_runs_mask`, `cut_run`) run over the last `KEEP_S` seconds, on the stream's own frame numbers, so
//! the noise-floor rule and the chunks of a closed run are exactly the study's. A run still open is read in `CHUNK_MAX_S` pieces from
//! its start, so a held vowel is read while it goes on; when it closes, those pieces are dropped and the run is measured again as
//! the study cuts it (test `every_update_matches_the_study_estimator_on_the_fixture`). Voice over noise is `checks::check_audio`'s.

use crate::f0::F0Track;
use crate::resample::StreamResampler;
use crate::checks::{frame_db, voice_over_floor, DIGITAL_SILENCE_DB, FRAME_S};
use crate::live::{cut_run, voiced_runs_mask, CHUNK_MAX_S};
use crate::livevq::{cpps_chunk_values, gate, speech_frames_floor, Measure, Spec};
use std::collections::VecDeque;

/// Rate (Hz) the audio is measured at: the study's streams were 16 kHz (as the saved takes), and CPPS, the frame levels and the
/// voice over noise depend on the band they see.
pub const FS: u32 = 16000;
/// Voice over noise is read over the 20 ms frames of the last this many seconds (s). The study's figure is of a whole stream (median
/// 73 s); on the synthetic rehearsal (the fixture's passage with pauses, white noise) the median over a session's updates came 1.8 dB
/// under the whole stream's figure with a 12 s window, 3 dB under with 6 s, and on it with 30 s or 60 s.
pub const VON_S: f64 = 60.0;
/// Frames before the next one that the session's own tracking takes again, so the tracker's path starts on settled ground (as the live
/// pitch's `OVERLAP`).
pub const TRACK_OVERLAP: usize = 25;
/// Hop of the F0 frames (s).
pub const HOP: f64 = 0.01;
/// Audio and frames kept (s): the window, the gate's 3 s memory and a margin.
pub const KEEP_S: f64 = 12.0;
/// Window of a reading (s).
pub const WINDOW_S: f64 = 6.0;
/// Added to the mean CPPS (dB): minus the calibration constant of the study (live minus saved take, B1h 6 s: -1.36).
pub const CALIBRATION_DB: f64 = 1.36;

/// The speech gate the app runs (a name of `livevq::gate`): G15 with the floor moved only by unvoiced runs of at least 5 frames
/// (part B of `docs/research/prereg-live-octave-ref-breath-floor.md`, confirm run 50946256423; before: `G15`, whose floor expired on
/// every frame, so a held vowel after a breath within 15 dB was gated after about 2.7 s and shown as too noisy).
pub const GATE: &str = "G15u5";

/// The study's B1h estimator with the app's gate (`GATE`).
pub fn spec() -> Spec {
    spec_with(GATE)
}

/// B1h with the speech gate `name` (`livevq::gate`; research: `G15` or `G15u`).
pub fn spec_with(name: &str) -> Spec {
    Spec {
        measure: Measure::Cpps(0.004),
        gate_db: crate::live::LEVEL_DROP_DB,
        speech: Some(gate(name).expect("a gate of livevq::GATES")),
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Reading {
    /// Breathiness on the check-in scale (dB), None with too little speech in the window.
    pub value: Option<f64>,
    /// Voice over noise (dB) of the last `VON_S` of audio, by the definition of `checks::check_audio` (its `snr_db`, the figure the
    /// study's "Too noisy" threshold was set on; see [`voice_over_noise`]); None with no speech frame in the window or no pause of
    /// `checks::MIN_PAUSE_S` in that audio. The app shows no reading without it (`app/src/lib/liveown.ts`, `breathState`).
    pub voice_over_noise_db: Option<f64>,
    /// Seconds of speech frames in the window.
    pub speech_s: f64,
}

/// Voice over noise (dB) of `x` as `checks::check_audio` defines it (the 95th percentile 20 ms frame level minus the median level of
/// the frames in pauses of at least 0.6 s), with the frames of digital silence (below `checks::DIGITAL_SILENCE_DB`) left out first:
/// a microphone's first blocks can be exact zeros, which would put the floor at -200 dB. The study's noisy streams hold no such
/// frame, so on them this is `check_audio(x, fs).snr_db`. The session reads it over its last `VON_S` (test
/// `voice_over_noise_is_check_audios`).
pub fn voice_over_noise(x: &[f32], fs: u32) -> Option<f64> {
    let rms: Vec<f64> = frame_db(x, fs).into_iter().filter(|&d| d > DIGITAL_SILENCE_DB).collect();
    voice_over_floor(&rms)
}

pub struct LiveBreath {
    /// The microphone's samples resampled to `FS`, the rate the study measured at.
    rs: StreamResampler,
    fs: u32,
    spec: Spec,
    audio32: Vec<f32>,
    audio64: Vec<f64>,
    /// Absolute sample index of `audio32[0]`.
    a0: usize,
    f0: Vec<f64>,
    vp: Vec<f64>,
    /// Absolute index of `f0[0]`.
    k0: usize,
    /// (end time in s, CPPS frame values) of the measured chunks of closed runs, cut as the study cuts them.
    chunks: VecDeque<(f64, Vec<f64>)>,
    /// Chunks of closed runs are measured up to this time (s).
    done_to: f64,
    /// Pieces of the run still open, `CHUNK_MAX_S` long from its start, measured so that a held vowel is read while it goes on, and
    /// the start of that run (s). Dropped when the run closes: its chunks are then measured again as the study cuts them.
    prov: Vec<(f64, Vec<f64>)>,
    prov_run: f64,
    /// Levels (dB, as `checks::frame_db`) of the 20 ms frames of the last `VON_S`, and the absolute sample index of the next frame.
    lv20: VecDeque<f64>,
    lv_next: usize,
    /// The session tracks F0 itself on its 16 kHz audio (the app); false once frames are pushed from outside (tests, research).
    own: bool,
}

fn sample_of(k: usize, fs: u32) -> usize {
    (k as f64 * HOP * fs as f64).round() as usize
}

impl LiveBreath {
    /// A session for a microphone at `fs` Hz.
    pub fn new(fs: u32) -> LiveBreath {
        LiveBreath::with_spec(fs, spec())
    }

    /// With another B1h spec (research: the floor rule of `prereg-live-octave-ref-breath-floor.md`, part B).
    pub fn with_spec(fs: u32, spec: Spec) -> LiveBreath {
        LiveBreath {
            rs: StreamResampler::new(fs, FS),
            fs: FS,
            spec,
            audio32: vec![],
            audio64: vec![],
            a0: 0,
            f0: vec![],
            vp: vec![],
            k0: 0,
            chunks: Default::default(),
            done_to: 0.0,
            prov: vec![],
            prov_run: f64::NAN,
            lv20: Default::default(),
            lv_next: 0,
            own: true,
        }
    }

    /// Microphone samples, in order (at the rate given to `new`).
    pub fn push_audio(&mut self, pcm: &[f32]) {
        let y = self.rs.push(pcm);
        self.audio32.extend_from_slice(&y);
        self.audio64.extend(y.iter().map(|&v| v as f64));
        let fl = (FRAME_S * FS as f64).round() as usize;
        while self.lv_next + fl <= self.a0 + self.audio32.len() {
            let a = self.lv_next - self.a0;
            self.lv20.push_back(frame_db(&self.audio32[a..a + fl], FS)[0]);
            self.lv_next += fl;
        }
        while self.lv20.len() as f64 * FRAME_S > VON_S + 1e-9 {
            self.lv20.pop_front();
        }
    }

    /// Research and tests: F0 frames from outside, in order (F0 in Hz, 0 = unvoiced; voicing probability), in place of the session's
    /// own tracking (from the first call on).
    pub fn push_frames(&mut self, f0: &[f32], vp: &[f32]) {
        self.own = false;
        self.f0.extend(f0.iter().map(|&v| v as f64));
        self.vp.extend(vp.iter().map(|&v| v as f64));
    }

    /// The session's own F0 frames: `f0::track_f0` (pYIN, as the study's offline track) on the 16 kHz audio from `TRACK_OVERLAP`
    /// frames before the next frame to the end, keeping the frames at least the estimator's delay (80 ms, the CPPS padding a chunk
    /// waits for anyway) behind the audio, once per update (about every 200 ms). The tracker decides a frame worst at a window's end,
    /// where it sees the least of what follows: on the fixture the pitch display's frames (40 ms windows at 48 kHz, 45 ms behind)
    /// read +0.055 dB over the study, these +0.002 dB; on a noise-gated 48 kHz voice -0.0347 and -0.0080 dB (451 updates).
    fn track(&mut self) {
        let next = self.k0 + self.f0.len();
        let end = self.a0 + self.audio32.len();
        let k_max = ((end as f64 / FS as f64 - self.spec.delay_s()) / HOP).floor();
        if k_max < next as f64 {
            return;
        }
        let k_max = k_max as usize;
        let from = next.saturating_sub(TRACK_OVERLAP).max(self.k0);
        let s0 = sample_of(from, FS).max(self.a0) - self.a0;
        let t = crate::f0::track_f0(&self.audio64[s0..], FS);
        for k in next..=k_max {
            self.f0.push(t.f0.get(k - from).copied().unwrap_or(0.0) as f32 as f64);
            self.vp.push(t.voiced_prob.get(k - from).copied().unwrap_or(0.0) as f32 as f64);
        }
    }

    fn trim(&mut self) {
        let keep = (KEEP_S / HOP) as usize;
        if self.f0.len() <= keep + 100 {
            return;
        }
        let m = self.f0.len() - keep;
        self.f0.drain(..m);
        self.vp.drain(..m.min(self.vp.len()));
        self.k0 += m;
        let drop = sample_of(self.k0, self.fs).saturating_sub(self.a0).min(self.audio32.len());
        self.audio32.drain(..drop);
        self.audio64.drain(..drop);
        self.a0 += drop;
    }

    /// CPPS frame values of the chunk `(a, b)` (s, on the stream's own clock).
    fn values(&mut self, a: f64, b: f64) -> Vec<f64> {
        let Measure::Cpps(step) = self.spec.measure else { unreachable!("B1h is CPPS") };
        cpps_chunk_values(&self.audio64, self.a0, self.fs, (a, b), step)
    }

    /// Measure the chunks that can be measured now and read the window.
    pub fn update(&mut self) -> Reading {
        if self.own {
            self.track();
        }
        self.trim();
        let n = self.f0.len();
        let none = Reading { value: None, voice_over_noise_db: None, speech_s: 0.0 };
        if n < 2 || self.audio32.is_empty() {
            return none;
        }
        let g = self.spec.speech.expect("G15");
        let mut vp = self.vp.clone();
        vp.resize(n, 0.0);
        let track = F0Track { hop: HOP, f0: self.f0.clone(), voiced_prob: vp };
        let (mask, _) = speech_frames_floor(&self.audio32, self.fs, &track, &g);
        // the runs on the stream's own frame numbers, cut exactly as the study cuts them
        let runs: Vec<(usize, usize)> = voiced_runs_mask(&self.audio32, self.fs, &track, self.spec.gate_db, Some(&mask))
            .into_iter()
            .map(|(a, i)| (a + self.k0, i + self.k0))
            .collect();
        let end_abs = (self.a0 + self.audio32.len()) as f64 / self.fs as f64;
        let delay = self.spec.delay_s();
        let open = runs.last().filter(|r| r.1 == self.k0 + n).copied();
        let closed = &runs[..runs.len() - open.is_some() as usize];
        for &(ra, ri) in closed {
            for (a, b) in cut_run(ra, ri, HOP) {
                if b <= self.done_to + 1e-9 || b + delay > end_abs {
                    continue;
                }
                let v = self.values(a.max(self.done_to), b);
                self.chunks.push_back((b, v));
                self.done_to = b;
            }
        }
        let run = open.map_or(f64::NAN, |r| r.0 as f64 * HOP);
        if open.is_none() || (run - self.prov_run).abs() > 1e-9 {
            self.prov.clear();
            self.prov_run = run;
        }
        if let Some((ra, ri)) = open {
            let run_end = (ri - 1) as f64 * HOP + HOP / 2.0;
            let mut a = self.prov.last().map_or((ra as f64 * HOP - HOP / 2.0).max(self.done_to), |p| p.0);
            while a + CHUNK_MAX_S <= run_end && a + CHUNK_MAX_S + delay <= end_abs {
                let v = self.values(a, a + CHUNK_MAX_S);
                self.prov.push((a + CHUNK_MAX_S, v));
                a += CHUNK_MAX_S;
            }
        }
        let now = end_abs - delay;
        while self.chunks.front().is_some_and(|c| c.0 <= now - KEEP_S) {
            self.chunks.pop_front();
        }
        let inw: Vec<&(f64, Vec<f64>)> = self
            .chunks
            .iter()
            .chain(self.prov.iter())
            .filter(|c| c.0 > now - WINDOW_S && c.0 <= now && !c.1.is_empty())
            .collect();
        let frames: usize = inw.iter().map(|c| c.1.len()).sum();
        let (min_f, min_c) = self.spec.min_frames(WINDOW_S);
        let value = (frames >= min_f && inw.len() >= min_c)
            .then(|| inw.iter().flat_map(|c| c.1.iter()).sum::<f64>() / frames as f64 + CALIBRATION_DB)
            .filter(|v| v.is_finite());
        let w0 = n.saturating_sub((WINDOW_S / HOP) as usize);
        let speech_s = (w0..n).filter(|&j| mask[j]).count() as f64 * HOP;
        let voice_over_noise_db = (speech_s > 0.0)
            .then(|| voice_over_floor(&self.lv20.iter().copied().filter(|&d| d > DIGITAL_SILENCE_DB).collect::<Vec<_>>()))
            .flatten();
        Reading { value, voice_over_noise_db, speech_s }
    }
}

/// The app's whole path on a recording `x` at the microphone rate `fs`, as `app/src/lib/livepitch.worker.ts` runs it: blocks of
/// `block` samples (the AudioWorklet's 128) are gathered and, once 200 ms have passed since the last reading, go to [`LiveBreath`]
/// (which resamples to 16 kHz and tracks F0 itself) and it is read. Time is the audio's (the worker uses the clock; blocks come at
/// the audio rate). Returns (time of the update, reading). For the implementation-equivalence check
/// (`docs/research/prereg-live-breath-equivalence.md`) and tests.
pub fn worker_readings(x: &[f32], fs: u32, block: usize) -> Vec<(f64, Reading)> {
    const BREATH_EVERY_S: f64 = 0.2;
    let mut lb = LiveBreath::new(fs);
    let (mut total, mut last) = (0usize, 0.0f64);
    let mut pa: Vec<f32> = vec![];
    let mut out = vec![];
    for b in x.chunks(block) {
        pa.extend_from_slice(b);
        total += b.len();
        let now = total as f64 / fs as f64;
        if now - last >= BREATH_EVERY_S - 1e-9 {
            last = now;
            lb.push_audio(&pa);
            pa.clear();
            out.push((now, lb.update()));
        }
    }
    out
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::f0::track_f0;
    use crate::livevq::run_stream;
    use crate::livevq::tests::talker;

    /// Stream `x` through the session in blocks of `block` samples, with the frames of the offline F0 track released as the audio
    /// passes them (45 ms behind), updating every 200 ms; the readings it gave.
    fn stream(x: &[f32], fs: u32, f0: &F0Track) -> Vec<Reading> {
        let mut lb = LiveBreath::new(fs);
        let block = (fs as usize) / 5;
        let mut out = vec![];
        let mut sent = 0;
        for (i, b) in x.chunks(block).enumerate() {
            lb.push_audio(b);
            let ready = ((((i + 1) * block).min(x.len()) as f64 / fs as f64 - 0.045) / HOP).floor().max(0.0) as usize + 1;
            let ready = ready.min(f0.f0.len());
            let a: Vec<f32> = f0.f0[sent..ready].iter().map(|&v| v as f32).collect();
            let p: Vec<f32> = f0.voiced_prob[sent..ready].iter().map(|&v| v as f32).collect();
            lb.push_frames(&a, &p);
            sent = ready;
            out.push(lb.update());
        }
        out
    }

    /// The committed synthetic fixture (`app/tests/fixtures/fixture.wav`, 16 kHz, 16 bit): session check, the Rainbow Passage, noise.
    pub(crate) fn fixture() -> Vec<f32> {
        let b = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/tests/fixtures/fixture.wav")).unwrap();
        let mut i = 12;
        while &b[i..i + 4] != b"data" {
            i += 8 + u32::from_le_bytes(b[i + 4..i + 8].try_into().unwrap()) as usize;
        }
        let n = u32::from_le_bytes(b[i + 4..i + 8].try_into().unwrap()) as usize;
        b[i + 8..i + 8 + n].chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]]) as f32 / 32768.0).collect()
    }

    /// Every update of the session (fed the offline F0 track) against the study's estimator (`livevq::run_stream`, B1h 6 s + G15,
    /// plus the calibration) at the same time, on the fixture: the same reading, or none in both.
    #[test]
    fn every_update_matches_the_study_estimator_on_the_fixture() {
        let fs = 16000;
        let x = fixture();
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
        let live = stream(&x, fs, &f0);
        let run = run_stream(&x, fs, &f0, spec(), &[WINDOW_S], 0.1, &mut || 0.0);
        let (mut d, mut only) = (vec![], vec![]);
        for (i, r) in live.iter().enumerate() {
            let k = 2 * (i + 1) - 1;
            let Some(&want) = run.value[0].get(k) else { break };
            assert!((run.t[k] - 0.2 * (i + 1) as f64).abs() < 1e-9);
            match (r.value, want.is_finite()) {
                (Some(v), true) => d.push(v - (want + CALIBRATION_DB)),
                (None, false) => {}
                _ => only.push(i),
            }
        }
        let same = d.iter().filter(|v| v.abs() < 1e-6).count();
        let mean = d.iter().sum::<f64>() / d.len() as f64;
        let worst = d.iter().fold(0f64, |m, v| m.max(v.abs()));
        println!(
            "fixture: {} updates read by both, {same} identical, mean difference {mean:+.4} dB, worst {worst:.3} dB; read by one only: {only:?}",
            d.len()
        );
        // measured: 193 read by both, 122 identical (to 1e-6 dB), mean -0.0016 dB, worst 0.357 dB; one update (14.0 s) read by the study only.
        // The differences are all at updates where a voiced run is still open: the study knows how the run will be cut (it cuts the
        // whole stream first), the app cuts it in 150 ms pieces until it closes and then measures it again as the study does.
        assert!(d.len() >= 190 && same >= 115, "{} {same}", d.len());
        assert!(mean.abs() < 0.005, "mean {mean:+.4} dB");
        assert!(worst < 0.4, "worst {worst:.3} dB");
        assert!(only.len() <= 1, "{only:?}");
    }

    /// Voice over noise is `checks::check_audio`'s figure of the audio kept (16 kHz), from a microphone at 16 or 48 kHz: noise, then
    /// speech with pauses.
    #[test]
    fn voice_over_noise_is_check_audios() {
        for fs in [16000u32, 48000] {
            let talk = talker(130.0, 0.0, 0.0, fs, 2.0);
            let mut rng: u64 = 7;
            let mut x: Vec<f32> = vec![];
            for _ in 0..3 {
                x.extend(std::iter::repeat_n(0f32, fs as usize));
                x.extend_from_slice(&talk);
            }
            for v in x.iter_mut() {
                rng ^= rng << 13;
                rng ^= rng >> 7;
                rng ^= rng << 17;
                *v += 0.003 * ((rng % 20001) as f32 / 10000.0 - 1.0);
            }
            let mut lb = LiveBreath::new(fs);
            lb.push_audio(&x);
            let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
            lb.push_frames(&f0.f0.iter().map(|&v| v as f32).collect::<Vec<_>>(), &f0.voiced_prob.iter().map(|&v| v as f32).collect::<Vec<_>>());
            let r = lb.update();
            // the session holds the audio at 16 kHz, as the study's streams were: check_audio of that audio. At 48 kHz the white
            // noise has three times the band, so check_audio at the microphone rate would put the floor about 5 dB higher.
            let want = crate::checks::check_audio(&lb.audio32, FS).snr_db.expect("pauses");
            let native = crate::checks::check_audio(&x, fs).snr_db.unwrap();
            let up = if fs == FS { 0.0 } else { 10.0 * 3f64.log10() };
            assert!((want - native - up).abs() < 0.3, "{fs}: {want} {native}");
            assert!(r.speech_s > 0.0);
            assert_eq!(r.voice_over_noise_db, Some(want), "{fs} Hz");
            assert!(want > 20.0 && want < 60.0, "{want}");
        }
    }

    /// The app's whole path (windowed live tracker, 48 kHz levels, 128-sample blocks) against the study's estimator (offline tracker,
    /// 16 kHz) on the fixture, at the same update times: a synthetic rehearsal of `prereg-live-breath-equivalence.md`.
    #[test]
    fn worker_path_against_the_study_on_the_fixture() {
        let x16 = fixture();
        let x48: Vec<f32> = crate::resample::resample_to(&x16.iter().map(|&v| v as f64).collect::<Vec<_>>(), 16000, 48000)
            .into_iter()
            .map(|v| v as f32)
            .collect();
        let live = worker_readings(&x48, 48000, 128);
        let f0 = track_f0(&x16.iter().map(|&v| v as f64).collect::<Vec<_>>(), 16000);
        let run = run_stream(&x16, 16000, &f0, spec(), &[WINDOW_S], 0.1, &mut || 0.0);
        let (mut d, mut one) = (vec![], 0);
        for (t, r) in &live {
            let k = (t / 0.1).round() as usize - 1;
            let Some(&want) = run.value[0].get(k) else { break };
            assert!((run.t[k] - t).abs() < 1e-6, "{} {t}", run.t[k]);
            match (r.value, want.is_finite()) {
                (Some(v), true) => d.push(v - (want + CALIBRATION_DB)),
                (None, false) => {}
                _ => one += 1,
            }
        }
        let mean = d.iter().sum::<f64>() / d.len() as f64;
        let mut ad: Vec<f64> = d.iter().map(|v| v.abs()).collect();
        ad.sort_by(|a, b| a.partial_cmp(b).unwrap());
        println!("worker path: {} updates read by both, mean difference {mean:+.3} dB, median |d| {:.3}, p90 {:.3}, worst {:.3}; read by one only {one}",
            d.len(), ad[ad.len() / 2], ad[ad.len() * 9 / 10], ad[ad.len() - 1]);
        // measured: 193 read by both, mean +0.002 dB, median |d| 0.001, p90 0.076, worst 0.365; one update read by one only (with the
        // pitch display's frames, before the session tracked F0 itself: +0.055 dB, median |d| 0.039)
        assert!(d.len() >= 185 && one <= 2, "{} {one}", d.len());
        assert!(mean.abs() < 0.01, "mean {mean:+.3} dB");
    }

    /// The registered check failed in the clean condition (`live-breath-equivalence-results.md`), where Common Voice clips hold digital
    /// silence. Synthetic re-check: the fixture's passage at 48 kHz with a noise gate (20 ms blocks under -50 dBFS set to exact zero)
    /// and digital silence between copies; the study reads it resampled to 16 kHz once (as Common Voice's clips were), the app at 48 kHz.
    #[test]
    fn worker_path_against_the_study_on_a_noise_gated_48k_voice() {
        let x = fixture();
        let p: Vec<f64> = x[13 * 16000..x.len() - 2 * 16000].iter().map(|&v| v as f64).collect();
        let mut q: Vec<f32> = crate::resample::resample_to(&p, 16000, 48000).into_iter().map(|v| v as f32).collect();
        for k in (0..q.len() - 960).step_by(960) {
            let r = (q[k..k + 960].iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / 960.0).sqrt();
            if r < 10f64.powf(-50.0 / 20.0) {
                q[k..k + 960].iter_mut().for_each(|v| *v = 0.0);
            }
        }
        let mut x48 = vec![0f32; 24000];
        for _ in 0..3 {
            x48.extend_from_slice(&q);
            x48.extend(std::iter::repeat_n(0f32, 62400));
        }
        let x16: Vec<f32> = crate::resample::resample_to(&x48.iter().map(|&v| v as f64).collect::<Vec<_>>(), 48000, 16000)
            .into_iter()
            .map(|v| v as f32)
            .collect();
        let f0 = track_f0(&x16.iter().map(|&v| v as f64).collect::<Vec<_>>(), 16000);
        let run = run_stream(&x16, 16000, &f0, spec(), &[WINDOW_S], 0.1, &mut || 0.0);
        let mut d = vec![];
        for (t, r) in worker_readings(&x48, 48000, 128) {
            let k = (t / 0.1).round() as usize - 1;
            let Some(&want) = run.value[0].get(k) else { break };
            if let (Some(v), true) = (r.value, want.is_finite()) {
                d.push(v - (want + CALIBRATION_DB));
            }
        }
        let mean = d.iter().sum::<f64>() / d.len() as f64;
        println!("noise-gated 48 kHz voice: {} updates read by both, mean difference {mean:+.4} dB", d.len());
        // measured: 451 updates, -0.0080 dB (with the pitch display's frames: -0.0347 dB)
        assert!(d.len() >= 440 && mean.abs() < 0.02, "{} {mean:+.4}", d.len());
    }

    /// Documents a limit (not a rule): a steady hum the tracker calls voiced in every frame leaves the gate no floor (a limit of the
    /// study's gate), so the gate passes it; and with no quieter stretch there is no pause for the voice over noise either, so the
    /// session gives a value without that figure, which the app does not show (`breathState` fails closed).
    #[test]
    fn a_steady_hum_alone_has_no_voice_over_noise() {
        let fs = 48000u32;
        let x: Vec<f32> = (0..10 * fs as usize)
            .map(|i| {
                let t = i as f64 / fs as f64;
                ((1..=6).map(|h| (2.0 * std::f64::consts::PI * 100.0 * h as f64 * t).sin() / h as f64).sum::<f64>() * 0.01) as f32
            })
            .collect();
        let last = worker_readings(&x, fs, 128).pop().unwrap().1;
        assert!(last.speech_s > 5.0, "the gate passes the hum: {last:?}");
        assert!(last.value.is_some() && last.voice_over_noise_db.is_none(), "{last:?}");
    }

    #[test]
    fn a_held_tone_is_read_while_it_goes_on() {
        let fs = 16000;
        let x = talker(130.0, 0.0, 0.0, fs, 3.0);
        let x: Vec<f32> = (0..10 * fs as usize)
            .map(|i| {
                let t = i as f64 / fs as f64;
                ((1..=10).map(|h| (2.0 * std::f64::consts::PI * 150.0 * h as f64 * t).sin() / h as f64).sum::<f64>() * 0.05) as f32
            })
            .chain(x.iter().take(0).copied())
            .collect();
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
        let live = stream(&x, fs, &f0);
        assert!(live.last().unwrap().value.is_some(), "no reading from a held vowel");
        assert!(live.iter().position(|r| r.value.is_some()).unwrap() < 20, "the reading came late");
    }

    #[test]
    fn exact_zero_frames_at_mic_start_do_not_set_the_floor() {
        let fs = 16000u32;
        let (mut x, f0) = {
            let mut lv = vec![-200.0; 100];
            lv.extend(vec![-50.0; 200]);
            lv.extend(vec![-30.0; 300]);
            let mut vo = vec![false; 300];
            vo.extend(vec![true; 300]);
            let (x, f0) = frames_like(&lv, &vo);
            (x, f0)
        };
        for v in x[..100 * 160].iter_mut() {
            *v = 0.0;
        }
        // read while the digital silence is still inside the floor's 3 s memory
        let (x, f0) = (&x[..350 * 160], F0Track { hop: HOP, f0: f0.f0[..350].to_vec(), voiced_prob: f0.voiced_prob[..350].to_vec() });
        let r = stream(x, fs, &f0).pop().unwrap();
        let vn = r.voice_over_noise_db.expect("a floor from the noise");
        assert!((vn - 20.0).abs() < 3.0, "voice over noise {vn:.1} dB: the floor came from digital silence");
    }

    #[test]
    fn nothing_is_read_from_silence_or_noise_alone() {
        let fs = 16000u32;
        let x = vec![0f32; fs as usize * 4];
        let f0 = F0Track { hop: HOP, f0: vec![0.0; 400], voiced_prob: vec![0.0; 400] };
        let r = stream(&x, fs, &f0).pop().unwrap();
        assert_eq!((r.value, r.voice_over_noise_db, r.speech_s), (None, None, 0.0));
    }

    /// The gate study's floor rule (G15, the app's until part B of `prereg-live-octave-ref-breath-floor.md`; kept for research)
    /// expires floor entries on every frame, voiced or not,
    /// down to the latest unvoiced frame, so in a held vowel longer than the floor's 3 s memory the floor becomes the level of the last
    /// unvoiced frame before it. Here: 1 s of quiet room (-60 dB), a 0.3 s loud unvoiced breath (-30 dB), then a 6 s vowel at -20 dB,
    /// 10 dB above the breath (inside G15's 15 dB). The vowel is read while the quiet frames are within 3 s of it and gated after.
    /// The app's gate (`GATE`, G15u5) keeps the quiet floor through the whole note: see the next test.
    #[test]
    fn held_vowel_after_a_loud_breath_is_gated_once_the_quiet_floor_expires() {
        let fs = 16000u32;
        let (quiet, breath, vowel) = (100usize, 30usize, 600usize);
        let mut lv = vec![-60.0; quiet];
        lv.extend(vec![-30.0; breath]);
        lv.extend(vec![-20.0; vowel]);
        let mut vo = vec![false; quiet + breath];
        vo.extend(vec![true; vowel]);
        let (x, f0) = frames_like(&lv, &vo);
        let g = gate("G15").unwrap();
        let (mask, floors) = speech_frames_floor(&x, fs, &f0, &g);
        let v0 = quiet + breath;
        let read = (v0..v0 + vowel).filter(|&i| mask[i]).count();
        let first_gated = (v0..v0 + vowel).find(|&i| !mask[i] && mask[i - 1]).expect("the vowel is gated at some point");
        println!("held vowel: {read} of {vowel} frames read ({:.1} %), {} gated; first gated frame {} ({:.2} s into the vowel)",
            100.0 * read as f64 / vowel as f64, vowel - read, first_gated, (first_gated - v0) as f64 / 100.0);
        // the quiet floor (-60 dB) lasts until its last frame (index quiet - 1) is 300 frames old; then the breath's level is the floor
        assert!((floors[v0 + 10].unwrap() - -60.0).abs() < 1.0);
        // at the end the floor is the last unvoiced frame (the breath's last frame, a little above -30 dB because its level window
        // reaches into the vowel): less than 15 dB under the vowel
        let end = floors[v0 + vowel - 1].unwrap();
        assert!(end > -35.0 && -20.0 - end < 15.0, "floor {end:.1} dB");
        // measured: 269 of the 600 vowel frames (44.8 %) are read (the vowel's frames up to frame 398, while the quiet floor holds;
        // the first gated frame is 399, 2.69 s into the vowel); the other 331 (55.2 %) are gated
        assert_eq!((read, vowel - read, first_gated), (269, 331, 399));
        assert!(mask[first_gated..v0 + vowel].iter().all(|&m| !m), "once gated, the vowel stays gated to its end");
    }

    /// Part B of `prereg-live-octave-ref-breath-floor.md`: the app reads a held vowel after a loud breath to its end, and its voice
    /// over noise stays the vowel over the quiet room (with G15 the floor became the breath after 2.7 s: gated and "Too noisy"). Also
    /// with a 30 ms tracker dropout inside the vowel (G15u would let the dropout become the floor). Fails with `GATE` = "G15".
    #[test]
    fn the_app_reads_a_held_vowel_after_a_loud_breath_to_its_end() {
        let fs = 16000u32;
        let (quiet, breath, vowel) = (100usize, 30usize, 800usize);
        let mut lv = vec![-60.0; quiet];
        lv.extend(vec![-30.0; breath]);
        lv.extend(vec![-20.0; vowel]);
        let mut vo = vec![false; quiet + breath];
        vo.extend(vec![true; vowel]);
        let v0 = quiet + breath;
        for k in v0 + 400..v0 + 403 {
            vo[k] = false; // a 30 ms dropout 4 s into the vowel, at the vowel's level
        }
        let (x, f0) = frames_like(&lv, &vo);
        let (mask, _) = speech_frames_floor(&x, fs, &f0, &spec().speech.unwrap());
        let read = (v0..v0 + vowel).filter(|&i| vo[i] && mask[i]).count();
        assert!(read >= vowel - 3 - 10, "{read} of {} vowel frames read", vowel - 3);
        let live = stream(&x, fs, &f0);
        // from 3.5 s into the vowel to its end: a reading, never too noisy (the app's threshold is 28 dB)
        let from = (v0 + 350) / 20; // one update every 200 ms (20 frames)
        for (k, r) in live.iter().enumerate().skip(from) {
            let vn = r.voice_over_noise_db.expect("a floor");
            assert!(vn > 35.0, "update {k}: voice over noise {vn:.1} dB");
            assert!(r.value.is_some(), "update {k}: no reading");
        }
    }

    /// Stretches `(seconds, vowel level dB or none, room noise dB or none for exact zeros)` as audio at 16 kHz: a harmonic 150 Hz
    /// vowel with a slow vibrato over white noise. The tracker (not the test) then decides what is voiced.
    fn scene(parts: &[(f64, Option<f64>, Option<f64>)]) -> Vec<f32> {
        let mut st: u64 = 11;
        let (mut x, mut ph) = (vec![], 0.0f64);
        for &(secs, vowel, room) in parts {
            let n = (secs * FS as f64).round() as usize;
            for i in 0..n {
                st ^= st << 13;
                st ^= st >> 7;
                st ^= st << 17;
                // uniform noise in +-1 has RMS 1/sqrt 3
                let u = (st >> 11) as f64 / (1u64 << 53) as f64 * 2.0 - 1.0;
                let mut y = room.map_or(0.0, |db| u * 3f64.sqrt() * 10f64.powf(db / 20.0));
                let t = x.len() as f64 / FS as f64;
                ph += 2.0 * std::f64::consts::PI * (150.0 + 3.0 * (2.0 * std::f64::consts::PI * 5.0 * t).sin()) / FS as f64;
                if let Some(db) = vowel {
                    let h: f64 = (1..=10).map(|h| (h as f64 * ph).sin() / h as f64).sum();
                    let p: f64 = (1..=10).map(|h| 0.5 / (h * h) as f64).sum();
                    let ramp = (i.min(n - 1 - i) as f64 / 160.0).min(1.0);
                    y += ramp * h / p.sqrt() * 10f64.powf(db / 20.0);
                }
                x.push(y as f32);
            }
        }
        x
    }

    /// The app's whole path (`worker_readings`: the session tracks F0 itself) on a held vowel after a loud breath: read to its end,
    /// never "Too noisy". Fails with `GATE` = "G15" (the vowel is gated, and nothing read before is left in the window by 9 s).
    #[test]
    fn worker_readings_read_a_held_vowel_after_a_loud_breath_to_its_end() {
        let x = scene(&[(1.5, None, Some(-60.0)), (0.3, None, Some(-30.0)), (11.0, Some(-20.0), Some(-60.0))]);
        let v0 = 1.8;
        let live: Vec<(f64, Reading)> = worker_readings(&x, FS, 128).into_iter().filter(|(t, _)| *t >= v0 + 3.5).collect();
        assert!(live.len() > 30);
        for (t, r) in live {
            let vn = r.voice_over_noise_db.expect("a floor");
            assert!(vn > 35.0, "{t:.1} s: voice over noise {vn:.1} dB");
            assert!(r.value.is_some(), "{t:.1} s: no reading");
        }
    }

    /// The app's whole path on a microphone that starts with exact zeros: the noise floor is the room's, not digital silence.
    /// Fails without the `DIGITAL_SILENCE_DB` filter of the session's levels.
    #[test]
    fn worker_readings_ignore_exact_zeros_at_mic_start() {
        let x = scene(&[(1.0, None, None), (2.0, None, Some(-50.0)), (3.0, Some(-30.0), Some(-50.0))]);
        let r = worker_readings(&x, FS, 128).pop().unwrap().1;
        let vn = r.voice_over_noise_db.expect("a floor from the noise");
        assert!((vn - 20.0).abs() < 4.0, "voice over noise {vn:.1} dB");
        assert!(r.value.is_some());
    }

    /// How "Too noisy" (below 28 dB voice over noise, `app/src/lib/liveown.ts`) sets and clears when the room changes: speech of
    /// 1.4 s with 0.7 s pauses, a quiet room (-65 dB), then a loud one (-38 dB, 18 dB under the voice) for 63 s, then quiet again.
    /// Pauses are told from speech relative to the quietest 5 % of the last 60 s (`VON_S`), so a louder room is not taken for a pause
    /// until the quiet frames have nearly left that audio: it sets late (about 50 s) however short the quiet stretch before was, and
    /// clears early (about 9 s). Times are of the audio; the screen adds its 1 s settle.
    #[test]
    fn too_noisy_sets_and_clears_after_the_room_changes() {
        let room = |x: &mut Vec<(f64, Option<f64>, Option<f64>)>, n: usize, db: f64| {
            for _ in 0..n {
                x.push((0.7, None, Some(db)));
                x.push((1.4, Some(-20.0), Some(db)));
            }
        };
        // seconds after each change until "Too noisy" first shows / first clears, with `before` cycles of quiet room first
        let times = |before: usize| {
            let mut parts = vec![];
            room(&mut parts, before, -65.0);
            room(&mut parts, 30, -38.0);
            room(&mut parts, 40, -65.0);
            let loud = before as f64 * 2.1;
            let quiet = loud + 63.0;
            let live = worker_readings(&scene(&parts), FS, 128);
            let noisy = |r: &Reading| r.voice_over_noise_db.map(|v| v < 28.0);
            let set = live.iter().find(|(t, r)| *t > loud && noisy(r) == Some(true)).expect("sets").0;
            let clear = live.iter().find(|(t, r)| *t > quiet && noisy(r) == Some(false)).expect("clears").0;
            assert!(live.iter().filter(|(t, _)| *t > set && *t <= quiet).all(|(_, r)| noisy(r) == Some(true)), "stays set");
            assert!(live.iter().filter(|(t, _)| *t > clear).all(|(_, r)| noisy(r) == Some(false)), "stays clear");
            (set - loud, clear - quiet)
        };
        let (full, short) = (times(30), times(5));
        println!("Too noisy sets / clears after the room changes: after 63 s of quiet {full:.1?}, after 10.5 s {short:.1?}");
        // measured: sets 50.0 s and 50.1 s after the noise starts, clears 8.8 s and 8.7 s after it stops
        for t in [full, short] {
            assert!((t.0 - 50.0).abs() < 3.0 && (t.1 - 9.0).abs() < 3.0, "{t:?}");
        }
    }

    fn frames_like(levels: &[f64], voiced: &[bool]) -> (Vec<f32>, F0Track) {
        let x: Vec<f32> = levels
            .iter()
            .enumerate()
            .flat_map(|(k, &db)| {
                let a = (2.0f64).sqrt() * 10f64.powf(db / 20.0);
                (0..160).map(move |j| (a * (2.0 * std::f64::consts::PI * 150.0 * (k * 160 + j) as f64 / 16000.0).sin()) as f32)
            })
            .collect();
        let f0 = F0Track {
            hop: HOP,
            f0: voiced.iter().map(|&v| if v { 150.0 } else { 0.0 }).collect(),
            voiced_prob: voiced.iter().map(|&v| if v { 0.9 } else { 0.1 }).collect(),
        };
        (x, f0)
    }
}
