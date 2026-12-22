//! Live breathiness for the app: the tested estimator B1h (mean Praat CPPS of the voiced chunks of the last 6 s, speech gate G15,
//! `docs/research/live-vq-gate-results.md`) fed by the live pitch tracker's frames, one stream at a time.
//!
//! The app pushes the microphone samples and, as the pitch tracker finishes them, its F0 and voicing-probability frames (10 ms).
//! The gate and the chunking are those of `livevq` and `live` (`speech_frames_floor`, `voiced_chunks_mask`) run over the last
//! `KEEP_S` seconds, so the noise-floor rule is the tested one. Chunks of a closed run are cut as the study cuts them; a run still
//! open is cut in `CHUNK_MAX_S` pieces from its start, so a held vowel is read while it goes on. Each chunk is measured once.

use crate::f0::F0Track;
use crate::formants::Tracker;
use crate::live::{frame_levels, voiced_chunks_mask, CHUNK_MAX_S, CHUNK_MIN_S};
use crate::livevq::{chunk_values, gate, speech_frames_floor, Measure, Spec};
use std::collections::VecDeque;

/// Hop of the F0 frames (s).
pub const HOP: f64 = 0.01;
/// Audio and frames kept (s): the window, the gate's 3 s memory and a margin.
pub const KEEP_S: f64 = 12.0;
/// Window of a reading (s).
pub const WINDOW_S: f64 = 6.0;
/// Added to the mean CPPS (dB): minus the calibration constant of the study (live minus saved take, B1h 6 s: -1.36).
pub const CALIBRATION_DB: f64 = 1.36;

/// The speech gate the app runs (a name of `livevq::gate`).
pub const GATE: &str = "G15";

/// The study's B1h estimator with gate G15.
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
    /// Voice over the noise floor (dB): the 90th percentile level of the speech frames of the window minus the floor; None with
    /// no speech frame or no floor.
    pub voice_over_noise_db: Option<f64>,
    /// Seconds of speech frames in the window.
    pub speech_s: f64,
}

pub struct LiveBreath {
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
    /// (end time in s, CPPS frame values) of the measured chunks.
    chunks: VecDeque<(f64, Vec<f64>)>,
    /// Chunks are measured up to this time (s).
    done_to: f64,
    tracker: Tracker,
}

fn sample_of(k: usize, fs: u32) -> usize {
    (k as f64 * HOP * fs as f64).round() as usize
}

impl LiveBreath {
    pub fn new(fs: u32) -> LiveBreath {
        LiveBreath::with_spec(fs, spec())
    }

    /// With another B1h spec (research: the floor rule of `prereg-live-octave-ref-breath-floor.md`, part B).
    pub fn with_spec(fs: u32, spec: Spec) -> LiveBreath {
        LiveBreath {
            fs,
            spec,
            audio32: vec![],
            audio64: vec![],
            a0: 0,
            f0: vec![],
            vp: vec![],
            k0: 0,
            chunks: Default::default(),
            done_to: 0.0,
            tracker: Tracker::default(),
        }
    }

    /// Microphone samples, in order.
    pub fn push_audio(&mut self, pcm: &[f32]) {
        self.audio32.extend_from_slice(pcm);
        self.audio64.extend(pcm.iter().map(|&v| v as f64));
    }

    /// Frames the pitch tracker has finished, in order (F0 in Hz, 0 = unvoiced; voicing probability).
    pub fn push_frames(&mut self, f0: &[f32], vp: &[f32]) {
        self.f0.extend(f0.iter().map(|&v| v as f64));
        self.vp.extend(vp.iter().map(|&v| v as f64));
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

    fn measure(&mut self, track: &F0Track, a: f64, b: f64, off: f64) {
        let values = chunk_values(&self.audio64, self.fs, track, (a - off, b - off), &self.spec, &mut self.tracker);
        self.chunks.push_back((b, values));
        self.done_to = b;
    }

    /// Measure the chunks that can be measured now and read the window.
    pub fn update(&mut self) -> Reading {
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
        let (mask, floors) = speech_frames_floor(&self.audio32, self.fs, &track, &g);
        let chunks = voiced_chunks_mask(&self.audio32, self.fs, &track, self.spec.gate_db, Some(&mask));
        let off = self.k0 as f64 * HOP;
        let end_abs = (self.a0 + self.audio32.len()) as f64 / self.fs as f64;
        let delay = self.spec.delay_s();
        let open = chunks.last().is_some_and(|c| c.1 >= (n - 1) as f64 * HOP);
        let mut first_open = chunks.len();
        if open {
            first_open -= 1;
            while first_open > 0 && (chunks[first_open - 1].1 - chunks[first_open].0).abs() < 1e-9 {
                first_open -= 1;
            }
        }
        let mut all_done = true;
        for &(a, b) in &chunks[..first_open] {
            let (a, b) = ((a + off).max(self.done_to), b + off);
            if b <= self.done_to || b - a < CHUNK_MIN_S {
                continue;
            }
            if b + delay > end_abs {
                all_done = false;
                break;
            }
            self.measure(&track, a, b, off);
        }
        if open && all_done {
            let run_end = chunks[chunks.len() - 1].1 + off;
            let mut a = (chunks[first_open].0 + off).max(self.done_to);
            while a + CHUNK_MAX_S <= run_end && a + CHUNK_MAX_S + delay <= end_abs {
                self.measure(&track, a, a + CHUNK_MAX_S, off);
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
            .filter(|c| c.0 > now - WINDOW_S && c.0 <= now && !c.1.is_empty())
            .collect();
        let frames: usize = inw.iter().map(|c| c.1.len()).sum();
        let (min_f, min_c) = self.spec.min_frames(WINDOW_S);
        let value = (frames >= min_f && inw.len() >= min_c)
            .then(|| inw.iter().flat_map(|c| c.1.iter()).sum::<f64>() / frames as f64 + CALIBRATION_DB)
            .filter(|v| v.is_finite());
        let lv = frame_levels(&self.audio32, self.fs, HOP, n);
        let w0 = n.saturating_sub((WINDOW_S / HOP) as usize);
        let mut speech: Vec<f64> = (w0..n).filter(|&j| mask[j]).map(|j| lv[j]).collect();
        let speech_s = speech.len() as f64 * HOP;
        speech.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let voice = speech.get(((speech.len() as f64) * 0.9) as usize).or(speech.last()).copied();
        let voice_over_noise_db = match (voice, floors[n - 1]) {
            (Some(v), Some(f)) => Some(v - f),
            _ => None,
        };
        Reading { value, voice_over_noise_db, speech_s }
    }
}

#[cfg(test)]
mod tests {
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

    #[test]
    fn matches_the_study_estimator_on_a_talker() {
        let fs = 16000;
        let x = talker(130.0, 0.0, 0.0, fs, 14.0);
        let f0 = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fs);
        let live = stream(&x, fs, &f0);
        let got = live.iter().rev().find_map(|r| r.value).expect("a reading");
        let run = run_stream(&x, fs, &f0, spec(), &[WINDOW_S], 0.2, &mut || 0.0);
        let want = run.value[0].iter().rev().find(|v| v.is_finite()).copied().expect("study reading") + CALIBRATION_DB;
        assert!((got - want).abs() < 0.5, "live {got:.2} study {want:.2}");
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

    /// Documents current behaviour (not a rule change): the research gate (G15) expires floor entries on every frame, voiced or not,
    /// down to the latest unvoiced frame, so in a held vowel longer than the floor's 3 s memory the floor becomes the level of the last
    /// unvoiced frame before it. Here: 1 s of quiet room (-60 dB), a 0.3 s loud unvoiced breath (-30 dB), then a 6 s vowel at -20 dB,
    /// 10 dB above the breath (inside G15's 15 dB). The vowel is read while the quiet frames are within 3 s of it and gated after.
    /// The app's pitch `Classifier` keeps the quiet floor through the whole note (it moves only on unvoiced frames).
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
