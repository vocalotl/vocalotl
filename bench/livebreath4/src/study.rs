//! The streams of the study, what the app's path gives on them (as private traces), and the parts of the clean offset.

use vocalotl_dsp::checks::frame_db;
use vocalotl_dsp::f0::track_f0;
use vocalotl_dsp::live::{voiced_chunks_mask, LEVEL_DROP_DB};
use vocalotl_dsp::livebreath::{spec, voice_over_noise, worker_readings, CALIBRATION_DB};
use vocalotl_dsp::livevq::{cpps_chunk_values, speech_frames};
use vocalotl_dsp::resample::{resample_to, StreamResampler};

pub const FS: u32 = 16000;
/// Digital silence between two clips of a stream (s), as the earlier live studies.
pub const GAP_S: f64 = 0.3;
pub const SNRS: [f64; 3] = [30.0, 20.0, 15.0];
/// Room change: quiet, louder, quiet (s each), and the noise of the two rooms (dB under the voice).
pub const PART_S: f64 = 60.0;
pub const QUIET_SNR: f64 = 30.0;
pub const LOUD_SNR: f64 = 15.0;
/// Noise recordings (DEMAND) that are mostly other people's voices; the others are rooms.
pub const BABBLE: [&str; 5] = ["OMEETING", "PCAFETER", "PRESTO", "PSTATION", "SCAFE"];
pub const KINDS: [&str; 4] = ["room", "babble", "hum", "tone"];

/// FNV-1a (64 bit), as `vocalotl-livevq`.
pub fn fnv(s: &str) -> u64 {
    s.bytes().fold(0xcbf29ce484222325u64, |h, b| (h ^ b as u64).wrapping_mul(0x100000001b3))
}

pub fn join(parts: &[&[f32]], gap_s: f64) -> Vec<f32> {
    let gap = (gap_s * FS as f64).round() as usize;
    let mut v = vec![0f32; gap];
    for p in parts {
        v.extend_from_slice(p);
        v.extend(std::iter::repeat_n(0f32, gap));
    }
    v
}

/// Mean power of the 20 ms frames within 20 dB of the loud level (`vocalotl-livevq`'s `speech_power`).
fn speech_power(x: &[f32]) -> f64 {
    let db = frame_db(x, FS);
    let mut s = db.clone();
    s.sort_by(f64::total_cmp);
    let Some(&peak) = s.get(((s.len() as f64 - 1.0) * 0.95).round() as usize) else { return f64::NAN };
    let p: Vec<f64> = db.iter().filter(|&&d| d > peak - 20.0).map(|d| 10f64.powf(d / 10.0)).collect();
    p.iter().sum::<f64>() / p.len().max(1) as f64
}

/// `len` samples of the speaker's noise of one kind. room and babble: one recording and a start in it by the speaker's hash, wrapped.
/// hum: mains, 50 or 60 Hz with harmonics to the 12th, falling as 1/h, the even ones 6 dB lower. tone: a steady machine note, 120 to
/// 960 Hz by the hash, with its 2nd and 3rd partials 6 and 12 dB down.
pub fn noise_of(kind: &str, noises: &[(String, Vec<f32>)], id: &str, len: usize) -> Vec<f32> {
    let h = fnv(&format!("{id}:{kind}"));
    let u = (h >> 20) % 1000;
    let partials: Vec<(f64, f64)> = match kind {
        "hum" => {
            let f = if h % 2 == 0 { 50.0 } else { 60.0 };
            (1..=12).map(|k| (f * k as f64, if k % 2 == 0 { 0.5 } else { 1.0 } / k as f64)).collect()
        }
        "tone" => {
            let f = 120.0 * 2f64.powf(3.0 * u as f64 / 1000.0);
            vec![(f, 1.0), (2.0 * f, 0.5), (3.0 * f, 0.25)]
        }
        _ => {
            let set: Vec<&(String, Vec<f32>)> =
                noises.iter().filter(|n| BABBLE.contains(&n.0.as_str()) == (kind == "babble")).collect();
            let n = &set[(h % set.len() as u64) as usize].1;
            let start = ((h >> 16) % n.len() as u64) as usize;
            return (0..len).map(|i| n[(start + i) % n.len()]).collect();
        }
    };
    let w = 2.0 * std::f64::consts::PI / FS as f64;
    (0..len)
        .map(|i| partials.iter().enumerate().map(|(k, (f, a))| a * (w * f * i as f64 + k as f64).sin()).sum::<f64>() as f32)
        .collect()
}

/// Gain that puts `noise` `snr` dB under the speech power of `x`.
fn gain(x: &[f32], noise: &[f32], snr: f64) -> f64 {
    let pn = noise.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / noise.len().max(1) as f64;
    (speech_power(x) / (pn * 10f64.powf(snr / 10.0))).sqrt()
}

fn mix(x: &[f32], noise: &[f32], g: impl Fn(usize) -> f64) -> Vec<f32> {
    x.iter().zip(noise).enumerate().map(|(i, (a, b))| a + (g(i) * *b as f64) as f32).collect()
}

/// `check_audio`'s voice over noise of the whole stream, digital silence left out (as the app).
fn von(x: &[f32]) -> f64 {
    voice_over_noise(x, FS).unwrap_or(f64::NAN)
}

/// What the app's path gives on one stream: the 20 ms frame levels it sees, and per update (0.2 s) whether there is a breathiness value
/// and whether there was speech in the window; `truth` is `check_audio` of the whole stream (steady rooms), or of the stream with the
/// quiet and with the louder noise throughout (room changes).
pub struct Trace {
    pub name: String,
    pub truth: Vec<f64>,
    pub levels: Vec<f64>,
    pub value: Vec<Option<f64>>,
    pub speech: Vec<bool>,
    /// Updates at which the app's own figure differs from the one of `levels` under `room::V60`.
    pub mismatch: usize,
}

pub fn trace(name: &str, y: &[f32], truth: Vec<f64>) -> Trace {
    let x: Vec<f64> = y.iter().map(|&v| v as f64).collect();
    let x48: Vec<f32> = resample_to(&x, FS, 48000).into_iter().map(|v| v as f32).collect();
    let live = worker_readings(&x48, 48000, 128);
    let levels = frame_db(&StreamResampler::new(48000, FS).push(&x48), FS);
    // the resampler holds back less than one frame, so the update at 0.2 k s has seen 10 k - 1 frames
    let mut lagged = vec![-200.0];
    lagged.extend_from_slice(&levels);
    let own = crate::room::run_all(&lagged, &[crate::room::V60]);
    let mismatch = live
        .iter()
        .zip(&own[0])
        .filter(|((_, r), o)| match (r.voice_over_noise_db, o.0) {
            (Some(a), Some(b)) => (a - b).abs() > 1e-6,
            (None, Some(_)) => r.speech_s > 0.0,
            (Some(_), None) => true,
            _ => false,
        })
        .count();
    Trace {
        name: name.into(),
        truth,
        levels: lagged,
        value: live.iter().map(|r| r.1.value).collect(),
        speech: live.iter().map(|r| r.1.speech_s > 0.0).collect(),
        mismatch,
    }
}

/// Every condition of one speaker. `s`: the clips joined with `GAP_S`; `runon`: the same clips cut to their speech and joined without a
/// gap, so that pauses of 0.6 s are rare (a person who hardly pauses).
pub fn conditions(s: &[f32], runon: &[f32], noises: &[(String, Vec<f32>)], id: &str) -> Vec<Trace> {
    let mut out = vec![trace("clean", s, vec![von(s)]), trace("runon clean", runon, vec![von(runon)])];
    let steady = |name: String, x: &[f32], kind: &str, snr: f64| {
        let n = noise_of(kind, noises, id, x.len());
        let g = gain(x, &n, snr);
        let y = mix(x, &n, |_| g);
        trace(&name, &y, vec![von(&y)])
    };
    for kind in KINDS {
        for snr in SNRS {
            out.push(steady(format!("{kind} {snr}"), s, kind, snr));
        }
    }
    out.push(steady("runon room 30".into(), runon, "room", 30.0));
    for (name, x, kind) in KINDS.iter().map(|&k| (format!("change {k}"), s, k)).chain([("runon change room".into(), runon, "room")]) {
        let len = (3.0 * PART_S * FS as f64) as usize;
        let z: Vec<f32> = x.iter().copied().cycle().take(len).collect();
        let n = noise_of(kind, noises, id, len);
        let (q, l) = (gain(&z, &n, QUIET_SNR), gain(&z, &n, LOUD_SNR));
        let part = len / 3;
        let y = mix(&z, &n, |i| if i / part == 1 { l } else { q });
        let truth = vec![von(&mix(&z, &n, |_| q)), von(&mix(&z, &n, |_| l))];
        out.push(trace(&name, &y, truth));
    }
    out
}

/// The parts of the difference live minus saved take on clean speech (all CPPS, dB). `vowels`: the saved take's vowel intervals on the
/// stream's clock.
#[derive(Clone, Debug)]
pub struct Offset {
    /// The saved take's value, and the mean of the app's readings (with the app's calibration taken off).
    pub saved: f64,
    pub live: f64,
    /// All vowel frames of the saved take, measured as the live path measures (short padded pieces, every 4 ms).
    pub vowels: f64,
    /// The live path's frames inside and outside the saved take's vowels, and the share outside.
    pub inside: f64,
    pub outside: f64,
    pub share_outside: f64,
    /// All the live path's frames, and all of the same path without its speech gate (what the calibration constant was read on), with
    /// the share of those that the gate leaves out and their mean.
    pub pooled: f64,
    pub ungated: f64,
    pub gated_out: f64,
    pub share_gated_out: f64,
    /// The app's readings with its calibration taken off.
    pub readings: Vec<f64>,
}

fn overlap(a: &[(f64, f64)], b: &[(f64, f64)]) -> Vec<(f64, f64)> {
    let cut = |x: &(f64, f64), y: &(f64, f64)| (x.0.max(y.0), x.1.min(y.1));
    a.iter().flat_map(|x| b.iter().map(move |y| cut(x, y))).filter(|v| v.1 > v.0).collect()
}

fn outside(a: &[(f64, f64)], b: &[(f64, f64)]) -> Vec<(f64, f64)> {
    let mut out = vec![];
    for &(s, e) in a {
        let mut at = s;
        for &(bs, be) in b.iter().filter(|v| v.1 > s && v.0 < e) {
            if bs > at {
                out.push((at, bs));
            }
            at = at.max(be);
        }
        if e > at {
            out.push((at, e));
        }
    }
    out
}

pub fn offset(s: &[f32], vowels: &[(f64, f64)], saved: f64, readings: &[Option<f64>]) -> Offset {
    let x: Vec<f64> = s.iter().map(|&v| v as f64).collect();
    let f0 = track_f0(&x, FS);
    let sp = spec();
    let mask = speech_frames(s, FS, &f0, &sp.speech.expect("the app's gate"));
    let chunks = voiced_chunks_mask(s, FS, &f0, LEVEL_DROP_DB, Some(&mask));
    let all = voiced_chunks_mask(s, FS, &f0, LEVEL_DROP_DB, None);
    let vals = |iv: &[(f64, f64)]| -> Vec<f64> { iv.iter().flat_map(|&v| cpps_chunk_values(&x, 0, FS, v, 0.004)).collect() };
    let mean = |v: &[f64]| if v.is_empty() { f64::NAN } else { v.iter().sum::<f64>() / v.len() as f64 };
    let mut vowels = vowels.to_vec();
    vowels.sort_by(|a, b| a.0.total_cmp(&b.0));
    let out = vals(&outside(&all, &chunks));
    let n_all = vals(&all).len().max(1);
    let (i, o) = (vals(&overlap(&chunks, &vowels)), vals(&outside(&chunks, &vowels)));
    let got: Vec<f64> = readings.iter().flatten().map(|v| v - CALIBRATION_DB).collect();
    Offset {
        saved,
        live: mean(&got),
        vowels: mean(&vals(&vowels)),
        inside: mean(&i),
        outside: mean(&o),
        share_outside: o.len() as f64 / (i.len() + o.len()).max(1) as f64,
        pooled: mean(&vals(&chunks)),
        ungated: mean(&vals(&all)),
        gated_out: mean(&out),
        share_gated_out: out.len() as f64 / n_all as f64,
        readings: got,
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// A synthetic talker: voiced syllables of 1.2 s with 0.8 s pauses at -62 dBFS noise.
    pub(crate) fn talker(secs: f64) -> Vec<f32> {
        (0..(secs * FS as f64) as usize)
            .map(|i| {
                let t = i as f64 / FS as f64;
                let n = ((fnv(&i.to_string()) % 2001) as f64 / 1000.0 - 1.0) * 0.0013;
                let v = if t % 2.0 < 1.2 {
                    (1..9).map(|h| (2.0 * std::f64::consts::PI * 150.0 * h as f64 * t).sin() / h as f64).sum::<f64>() * 0.2
                } else {
                    0.0
                };
                (v + n) as f32
            })
            .collect()
    }

    pub(crate) fn noises() -> Vec<(String, Vec<f32>)> {
        let w = |s: &str| (0..FS as usize * 20).map(|i| ((fnv(&format!("{s}{i}")) % 2001) as f32 / 1000.0 - 1.0) * 0.1).collect();
        vec![("OOFFICE".into(), w("a")), ("PRESTO".into(), w("b"))]
    }

    #[test]
    fn levels_give_the_apps_own_figure_at_every_update() {
        let s = join(&[&talker(20.0), &talker(20.0)], GAP_S);
        let t = trace("x", &s, vec![]);
        assert_eq!(t.mismatch, 0);
        // digital silence in the audio and more than a minute of it
        let mut z = join(&[&talker(30.0), &talker(30.0), &talker(30.0)], GAP_S);
        z[16000 * 40..16000 * 43].fill(0.0);
        assert_eq!(trace("x", &z, vec![]).mismatch, 0);
        assert!(t.value.iter().flatten().count() > 100);
    }

    #[test]
    fn conditions_have_the_asked_noise() {
        let s = talker(24.0);
        let c = conditions(&s, &s, &noises(), "spk");
        let names: Vec<&str> = c.iter().map(|t| t.name.as_str()).collect();
        assert_eq!(names.len(), 2 + 12 + 1 + 5);
        for k in KINDS {
            let v: Vec<f64> = SNRS.iter().map(|n| c.iter().find(|t| t.name == format!("{k} {n}")).unwrap().truth[0]).collect();
            assert!((v[0] - v[1] - 10.0).abs() < 2.0 && (v[1] - v[2] - 5.0).abs() < 1.0, "{k}: {v:?}");
            let ch = c.iter().find(|t| t.name == format!("change {k}")).unwrap();
            assert_eq!(ch.levels.len() / 500, 18);
            let pause = |a: f64| ch.levels[(a / 0.02) as usize + 1..][..20].iter().sum::<f64>() / 20.0;
            assert!(pause(81.4) - pause(21.4) > 10.0, "{k}: the louder part is not louder");
            assert!((pause(161.4) - pause(21.4)).abs() < 2.0, "{k}");
        }
    }

    #[test]
    fn offset_parts_add_up() {
        let s = talker(30.0);
        let vowels: Vec<(f64, f64)> = (0..14).map(|k| (2.0 * k as f64 + 0.2, 2.0 * k as f64 + 0.8)).collect();
        let t = trace("clean", &s, vec![]);
        let o = offset(&s, &vowels, 20.0, &t.value);
        assert!((0.3..0.7).contains(&o.share_outside), "{o:?}");
        let mixed = (1.0 - o.share_outside) * o.inside + o.share_outside * o.outside;
        assert!((mixed - o.pooled).abs() < 0.3, "{o:?}");
        assert!((o.live - o.pooled).abs() < 0.5, "{o:?}");
    }

    #[test]
    fn interval_cuts() {
        let (a, b) = ([(0.0, 1.0), (2.0, 3.0)], [(0.2, 0.4), (0.9, 2.5)]);
        assert_eq!(overlap(&a, &b), vec![(0.2, 0.4), (0.9, 1.0), (2.0, 2.5)]);
        assert_eq!(outside(&a, &b), vec![(0.0, 0.2), (0.4, 0.9), (2.5, 3.0)]);
    }
}
