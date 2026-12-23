//! The streams of the study, with what round 4 lacked: how loud the noise really is at every update. Voice and noise are mixed here, so
//! both are known apart: `local` is the voice's loud level (95th percentile of its 20 ms frame levels over the last minute, as the app's
//! figure) minus the median level of the noise alone over the last 6 s, the audio a live reading is averaged from.

use crate::dots::Dot;
use breath4::study::{fnv, join, noise_of, trace, Trace, BABBLE, FS, GAP_S};
use vocalotl_dsp::checks::{frame_db, DIGITAL_SILENCE_DB};
use vocalotl_dsp::livebreath::voice_over_noise;

/// Level of the noise under the voice in the steady streams (dB).
pub const SNRS: [f64; 4] = [30.0, 25.0, 20.0, 15.0];
pub const PART_S: f64 = 60.0;
pub const QUIET_SNR: f64 = 30.0;
pub const LOUD_SNR: f64 = 15.0;
/// The quiet room of the breath and talker streams.
pub const STILL_SNR: f64 = 40.0;
pub const TALKER_SNR: f64 = 15.0;
pub const KINDS: [&str; 4] = ["room", "babble", "hum", "tone"];
/// Updates (0.2 s) and frames (20 ms) of the local truth.
const UPDATE_FRAMES: usize = 10;
const LOCAL_FRAMES: usize = 300;
const MINUTE_FRAMES: usize = 3000;
/// Breath streams, as round 4: every fifth join of the clips cut to their speech is a pause of 0.8 s, the others a breath.
const REAL_PAUSE_S: f64 = 0.8;
const EDGE_SILENCE_S: f64 = 0.05;
const BREATH_STREAM_S: f64 = 120.0;
/// Reverberation of the echo stream: time to fall 60 dB (s), and its energy under the direct sound (dB).
const ECHO_T60_S: f64 = 0.3;
const ECHO_UNDER_DB: f64 = 5.0;

/// ARTE recordings (confirm only) full of voices by the database's own descriptions; the others are rooms: a library, an open plan office,
/// a church before the service, a living room with a loud television, a balcony over a busy road. DEMAND's are listed in round 4 (`BABBLE`).
const ARTE_BABBLE: [&str; 7] = ["ARTE_CHURCH2", "ARTE_CAFE1", "ARTE_CAFE2", "ARTE_DINNER", "ARTE_STATION", "ARTE_FOOD1", "ARTE_FOOD2"];

fn is_babble(name: &str) -> bool {
    BABBLE.contains(&name) || ARTE_BABBLE.contains(&name)
}

/// A condition's trace and, per update, the local voice over noise (dB; NaN: no voice or no noise yet).
/// `dots`: the resonance dots shown on it before any noise gate, for the conditions of [`has_dots`].
pub struct Cond {
    pub trace: Trace,
    pub local: Vec<f64>,
    pub dots: Option<Vec<Dot>>,
}

/// The conditions resonance is judged on, and their two quiet streams: steady noise and room changes.
pub fn has_dots(name: &str) -> bool {
    let (a, b) = name.split_once(' ').unwrap_or((name, ""));
    matches!(name, "clean" | "long") || KINDS.contains(&a) || (a == "change" && KINDS.contains(&b))
}

fn quantile(v: &mut [f64], p: f64) -> f64 {
    if v.is_empty() {
        return f64::NAN;
    }
    v.sort_by(f64::total_cmp);
    v[((p * v.len() as f64) as usize).min(v.len() - 1)]
}

fn power(x: &[f32]) -> f64 {
    let db = frame_db(x, FS);
    let peak = quantile(&mut db.clone(), 0.95);
    let p: Vec<f64> = db.iter().filter(|&&d| d > peak - 20.0).map(|d| 10f64.powf(d / 10.0)).collect();
    p.iter().sum::<f64>() / p.len().max(1) as f64
}

/// Gain that puts `noise` `snr` dB under the speech power of `x`; 0 for silence.
pub fn gain(x: &[f32], noise: &[f32], snr: f64) -> f32 {
    let pn = noise.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / noise.len().max(1) as f64;
    if pn > 0.0 { (power(x) / (pn * 10f64.powf(snr / 10.0))).sqrt() as f32 } else { 0.0 }
}

pub fn scaled(x: &[f32], g: impl Fn(usize) -> f32) -> Vec<f32> {
    x.iter().enumerate().map(|(i, v)| v * g(i)).collect()
}

pub fn sum(a: &[f32], b: &[f32]) -> Vec<f32> {
    a.iter().zip(b).map(|(x, y)| x + y).collect()
}

pub fn local(voice: &[f32], noise: &[f32], updates: usize) -> Vec<f64> {
    let (v, n) = (frame_db(voice, FS), frame_db(noise, FS));
    (1..=updates)
        .map(|k| {
            // as the app: the update at 0.2 k s has seen 10 k - 1 frames
            let e = (UPDATE_FRAMES * k).saturating_sub(1).min(v.len()).min(n.len());
            let mut loud: Vec<f64> = v[e.saturating_sub(MINUTE_FRAMES)..e].iter().copied().filter(|&d| d > DIGITAL_SILENCE_DB).collect();
            let near = &mut n[e.saturating_sub(LOCAL_FRAMES)..e].to_vec();
            if near.len() < LOCAL_FRAMES || loud.len() < LOCAL_FRAMES {
                return f64::NAN;
            }
            quantile(&mut loud, 0.95) - quantile(near, 0.5)
        })
        .collect()
}

/// One condition: `voice` (breaths or echo included), `still` (the voice alone, what the levels are set on) and the noise as mixed.
fn cond(name: &str, rec: &str, voice: &[f32], still: &[f32], noise: &[f32], ear: &dyn Fn(&[f32]) -> Vec<Dot>) -> Cond {
    let y = sum(voice, noise);
    let truth = voice_over_noise(&sum(still, noise), FS).unwrap_or(f64::NAN);
    let t = Trace { rec: rec.into(), ..trace(name, &y, vec![truth]) };
    let local = local(still, noise, t.value.len());
    Cond { trace: t, local, dots: has_dots(name).then(|| ear(&y)) }
}

struct Rng(u64);
impl Rng {
    fn uniform(&mut self) -> f64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 11) as f64 / (1u64 << 53) as f64
    }
    fn gauss(&mut self) -> f64 {
        (0..12).map(|_| self.uniform()).sum::<f64>() - 6.0
    }
}

/// `x` in a room with an echo: the direct sound plus noise that dies away exponentially from 5 ms on (synthetic).
pub fn echo(x: &[f32], id: &str) -> Vec<f32> {
    let mut rng = Rng(fnv(&format!("{id}:echo")) | 1);
    let n = (ECHO_T60_S * FS as f64) as usize;
    let mut h: Vec<f32> = (0..n)
        .map(|i| if i < 80 { 0.0 } else { (rng.gauss() * 10f64.powf(-3.0 * i as f64 / n as f64)) as f32 })
        .collect();
    let e: f32 = h.iter().map(|v| v * v).sum();
    let g = (10f64.powf(-ECHO_UNDER_DB / 10.0) as f32 / e).sqrt();
    h.iter_mut().for_each(|v| *v *= g);
    let mut y = x.to_vec();
    for (i, &v) in x.iter().enumerate().filter(|(_, v)| **v != 0.0) {
        let m = n.min(x.len() - i);
        y[i..i + m].iter_mut().zip(&h[..m]).for_each(|(o, k)| *o += v * k);
    }
    y
}

/// Whether the other talker speaks, per sample: spells of 8 to 20 s with 8 to 20 s of silence between them, the first after 30 s.
fn spells(id: &str, len: usize) -> Vec<bool> {
    let mut rng = Rng(fnv(&format!("{id}:spells")) | 1);
    let (mut out, mut on) = (vec![false; (30 * FS as usize).min(len)], true);
    while out.len() < len {
        let n = ((8.0 + 12.0 * rng.uniform()) * FS as f64) as usize;
        out.extend(std::iter::repeat_n(on, n.min(len - out.len())));
        on = !on;
    }
    out
}

/// The recording a speaker gets of one kind, by hash.
fn recording<'a>(kind: &str, noises: &'a [(String, Vec<f32>)], id: &str) -> &'a (String, Vec<f32>) {
    let set: Vec<_> = noises.iter().filter(|n| is_babble(&n.0) == (kind == "babble")).collect();
    set[(fnv(&format!("{id}:{kind}")) % set.len() as u64) as usize]
}

/// `secs` of breath noise of mean power 1: noise through broad resonances near a schwa's (600, 1600, 2700 Hz; Werner et al., JSLHR 2023,
/// find inhalations closest to schwa), rising and falling as the square root of a half sine.
fn breath(rng: &mut Rng, secs: f64) -> Vec<f32> {
    let n = (secs * FS as f64) as usize;
    let x: Vec<f64> = (0..n).map(|_| (0..4).map(|_| rng.uniform()).sum::<f64>() - 2.0).collect();
    let mut y = vec![0f64; n];
    for (f, bw, g) in [(600.0, 400.0, 1.0), (1600.0, 500.0, 0.8), (2700.0, 700.0, 0.5)] {
        let r = (-std::f64::consts::PI * bw / FS as f64).exp();
        let c = 2.0 * r * (2.0 * std::f64::consts::PI * f / FS as f64).cos();
        let (mut a, mut b) = (0.0, 0.0);
        for i in 0..n {
            let v = x[i] * (1.0 - r) + c * a - r * r * b;
            (a, b) = (v, a);
            y[i] += g * v;
        }
    }
    for (i, v) in y.iter_mut().enumerate() {
        *v *= (std::f64::consts::PI * (i as f64 + 0.5) / n as f64).sin().sqrt();
    }
    let p = (y.iter().map(|v| v * v).sum::<f64>() / n.max(1) as f64).sqrt().max(1e-12);
    y.iter().map(|v| (v / p) as f32).collect()
}

/// (Round 4's, `../livebreath4/src/study.rs`, which is frozen and keeps it private.) `parts` over and over for `BREATH_STREAM_S` (at least once), with a breath of 0.3 to 0.6 s after each; also the same stream with silence in place of the breaths.
/// `under`: dB under the voice. `edges`: 50 ms of silence before and after a breath. `rest`: every fifth join is a pause without a breath.
fn with_breaths(parts: &[&[f32]], id: &str, under: f64, edges: bool, rest: bool) -> (Vec<f32>, Vec<f32>) {
    let mut rng = Rng(fnv(&format!("{id}:breath")) | 1);
    let g = (power(&join(parts, 0.0)) * 10f64.powf(-under / 10.0)).sqrt() as f32;
    let (mut y, mut still) = (vec![], vec![]);
    let gap = |s: f64| vec![0f32; (s * FS as f64) as usize];
    let mut i = 0;
    while i < parts.len() || (y.len() as f64) < BREATH_STREAM_S * FS as f64 {
        let p = parts[i % parts.len()];
        let mut b = if rest && i % 5 == 4 {
            gap(REAL_PAUSE_S)
        } else {
            let secs = 0.3 + 0.3 * rng.uniform();
            breath(&mut rng, secs).into_iter().map(|v| v * g).collect()
        };
        if edges && !(rest && i % 5 == 4) {
            b = [gap(EDGE_SILENCE_S), b, gap(EDGE_SILENCE_S)].concat();
        }
        y.extend_from_slice(p);
        still.extend_from_slice(p);
        still.extend(std::iter::repeat_n(0f32, b.len()));
        y.extend(b);
        i += 1;
    }
    (y, still)
}

/// The name of the recording (none for synthetic kinds) and `len` samples of the speaker's noise of one kind, from a start by hash, wrapped.
pub fn noise_for(kind: &str, noises: &[(String, Vec<f32>)], id: &str, len: usize) -> (String, Vec<f32>) {
    if kind == "hum" || kind == "tone" {
        return (String::new(), noise_of(kind, &[], id, len));
    }
    let (name, n) = recording(kind, noises, id);
    let start = ((fnv(&format!("{id}:{kind}")) >> 16) % n.len() as u64) as usize;
    (name.clone(), (0..len).map(|i| n[(start + i) % n.len()]).collect())
}

/// What the streams of one speaker are made of: the clips, the same cut to their speech, and the clips of another speaker.
pub struct Voices<'a> {
    pub clips: Vec<&'a [f32]>,
    pub cut: Vec<&'a [f32]>,
    pub other: Vec<&'a [f32]>,
}

pub fn conditions(v: &Voices, noises: &[(String, Vec<f32>)], id: &str, ear: &dyn Fn(&[f32]) -> Vec<Dot>) -> Vec<Cond> {
    let cond = |name: &str, rec: &str, voice: &[f32], still: &[f32], noise: &[f32]| cond(name, rec, voice, still, noise, ear);
    let s = join(&v.clips, GAP_S);
    let fit = |x: &[f32], secs: f64| -> Vec<f32> { x.iter().copied().cycle().take((secs * FS as f64) as usize).collect() };
    let silence = vec![0f32; s.len()];
    let mut out = vec![cond("clean", "", &s, &s, &silence)];
    let noise = |kind: &str, len: usize| noise_for(kind, noises, id, len);
    for kind in KINDS {
        let (rec, n) = noise(kind, s.len());
        for snr in SNRS {
            let g = gain(&s, &n, snr);
            out.push(cond(&format!("{kind} {snr}"), &rec, &s, &s, &scaled(&n, |_| g)));
        }
    }
    let part = (PART_S * FS as f64) as usize;
    let long = fit(&s, 3.0 * PART_S);
    let runon = fit(&join(&v.cut, 0.0), 3.0 * PART_S);
    let mut change = |name: &str, kind: &str, voice: &[f32], still: &[f32]| {
        let (rec, n) = noise(kind, still.len());
        let (q, l) = (gain(still, &n, QUIET_SNR), gain(still, &n, LOUD_SNR));
        out.push(cond(name, &rec, voice, still, &scaled(&n, |i| if i / part == 1 { l } else { q })));
    };
    for kind in KINDS {
        change(&format!("change {kind}"), kind, &long, &long);
    }
    change("change rarely", "room", &runon, &runon);
    let (breathing, still) = with_breaths(&v.cut, id, 20.0, true, true);
    let (b, st) = (fit(&breathing, 3.0 * PART_S), fit(&still, 3.0 * PART_S));
    change("change breaths", "room", &b, &st);
    // quiet rooms: whatever is shown as noisy here is wrong
    let mut quiet = |name: String, snr: f64, voice: &[f32], still: &[f32], extra: Option<&[f32]>| {
        let (rec, n) = noise("room", still.len());
        let g = gain(still, &n, snr);
        let mut n = scaled(&n, |_| g);
        if let Some(x) = extra {
            n = sum(&n, x);
        }
        out.push(cond(&name, &rec, voice, still, &n));
    };
    quiet("rarely 30".into(), 30.0, &runon, &runon, None);
    for under in [15.0, 20.0] {
        for (name, parts, edges, rest) in [("pauses", &v.clips, false, false), ("edges", &v.cut, true, true), ("no edges", &v.cut, false, true)] {
            let (y, still) = with_breaths(parts, id, under, edges, rest);
            quiet(format!("breath {name} {under}"), STILL_SNR, &y, &still, None);
            if name == "edges" {
                quiet(format!("breath echo {under}"), STILL_SNR, &echo(&y, id), &still, None);
            }
        }
    }
    // another talker, now and then or all the time, in a quiet room
    let talk = fit(&join(&v.other, GAP_S), 3.0 * PART_S);
    let g = gain(&long, &talk, TALKER_SNR);
    let on = spells(id, long.len());
    quiet("talker spells".into(), STILL_SNR, &long, &long, Some(&scaled(&talk, |i| if on[i] { g } else { 0.0 })));
    quiet("talker steady".into(), STILL_SNR, &long, &long, Some(&scaled(&talk, |_| g)));
    // the same voice as in the room changes, without noise
    out.push(cond("long", "", &long, &long, &vec![0.0; long.len()]));
    // a sound that comes and goes: a TV, a machine
    for kind in ["room", "babble"] {
        let (rec, n) = noise(kind, long.len());
        let (q, l) = (gain(&long, &n, QUIET_SNR), gain(&long, &n, LOUD_SNR));
        out.push(cond(&format!("spells {kind}"), &rec, &long, &long, &scaled(&n, |i| if on[i] { l } else { q })));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Voiced syllables of 1.2 s with 0.8 s of silence, 150 Hz.
    pub(crate) fn talker(secs: f64) -> Vec<f32> {
        (0..(secs * FS as f64) as usize)
            .map(|i| {
                let t = i as f64 / FS as f64;
                let v = if t % 2.0 < 1.2 { (1..9).map(|h| (942.48 * h as f64 * t).sin() / h as f64).sum::<f64>() * 0.2 } else { 0.0 };
                v as f32
            })
            .collect()
    }

    fn noises() -> Vec<(String, Vec<f32>)> {
        let w = |s: u64| {
            let mut r = Rng(s);
            (0..FS as usize * 20).map(|_| (r.gauss() * 0.02) as f32).collect()
        };
        vec![("OOFFICE".into(), w(7)), ("PRESTO".into(), w(9)), ("ARTE_CAFE1".into(), w(11))]
    }

    #[test]
    fn the_local_level_follows_the_noise() {
        let x = talker(24.0);
        let v = Voices { clips: vec![&x], cut: vec![&x], other: vec![&x] };
        let c = conditions(&v, &noises(), "spk", &|_| vec![]);
        assert_eq!(c.len(), 1 + 16 + 6 + 1 + 8 + 2 + 3);
        assert!(c.iter().all(|c| c.trace.mismatch == 0 && c.local.len() == c.trace.value.len()));
        assert_eq!(c.iter().filter(|c| c.dots.is_some()).count(), 2 + 16 + 4);
        let get = |n: &str| c.iter().find(|c| c.trace.name == n).unwrap();
        let at = |c: &Cond, t: f64| c.local[(t / 0.2) as usize];
        for k in ["room", "babble"] {
            let ch = get(&format!("change {k}"));
            // 15 dB more noise shows in the local level within its 6 s, both ways
            assert!((at(ch, 50.0) - at(ch, 70.0) - 15.0).abs() < 1.5, "{} {}", at(ch, 50.0), at(ch, 70.0));
            assert!((at(ch, 130.0) - at(ch, 50.0)).abs() < 1.5);
            let steps: Vec<f64> = SNRS.iter().map(|s| at(get(&format!("{k} {s}")), 20.0)).collect();
            assert!(steps.windows(2).all(|w| (w[0] - w[1] - 5.0).abs() < 1.0), "{steps:?}");
            // near the figure of the whole stream
            assert!((steps[2] - get(&format!("{k} 20")).trace.truth[0]).abs() < 2.0);
        }
        let t = get("talker spells");
        let (lo, hi) = t.local.iter().filter(|v| v.is_finite()).fold((99f64, -99f64), |m, v| (m.0.min(*v), m.1.max(*v)));
        assert!(hi - lo > 15.0, "{lo} {hi}");
    }

    #[test]
    fn an_echo_dies_away() {
        let mut x = vec![0f32; FS as usize];
        x[100] = 1.0;
        let y = echo(&x, "spk");
        let e = |a: usize, b: usize| y[a..b].iter().map(|v| v * v).sum::<f32>();
        assert!((10.0 * e(101, 16000).log10() + 5.0).abs() < 0.01);
        assert!(10.0 * (e(180, 980) / e(2500, 3300)).log10() > 25.0);
        assert_eq!(e(100 + 4800, 16000), 0.0);
    }

    #[test]
    fn spells_are_long_and_start_late() {
        let s = spells("spk", FS as usize * 180);
        assert!(s[..FS as usize * 30].iter().all(|v| !v) && s[FS as usize * 30]);
        let share = s.iter().filter(|v| **v).count() as f64 / s.len() as f64;
        assert!((0.25..0.65).contains(&share), "{share}");
    }
}
