//! vocalotl-livevq: data of the live weight and breathiness research (`docs/research/prereg-live-vq.md`). Not part of the app.
//! usage: vocalotl-livevq --manifest M.tsv --cmudict D --out OUT.jsonl [--threads N] [--n-a 4] [--n-world 4] [--noise DIR]
//!        [--gate-study]
//! Manifest as for vocalotl-cues (meta `sex=F|M`). A speaker's first `n-a` utterances in manifest order are take A (the saved take
//! of an earlier check-in), the rest take B (the live session). A unit `ID~variant` holds WORLD copies of the first `n-world`
//! utterances of B. One work item per speaker (its base unit and its copies), one JSON line per unit:
//! - the saved-take weight and breathiness (pipeline `process_speaker`, as the app) of A, B and the first n-world utterances of B
//!   (base unit) or of the copies (variant unit);
//! - the live candidates (`vocalotl_dsp::livevq`) on the stream of B (base) or of the copies (variant), utterances joined with 0.3 s
//!   of silence, readings every 0.1 s for windows of 1, 3 and 6 s. W1 and W1n use the formant ceiling of the speaker's take A.
//! - with `--noise DIR` (`docs/research/prereg-live-vq-phone.md`; DIR holds one noise recording per environment as `<ENV>.f32`, raw
//!   little-endian 16 kHz): the stream of B with that noise added at each of [`SNRS`] dB (W1f and B1h only), the same noise alone, and
//!   the app's voice-over-noise figure (`checks::check_audio`) of every version of the stream. See [`noisy`] for the mixing rule.
//! - with `--gate-study` as well (`docs/research/prereg-live-vq-gate.md`): only W1f and B1h, each also with every speech gate of
//!   `livevq::GATES` (named `W1f.G10` and so on), on every stream; and the noise alone of every environment, not only the speaker's.
//! - with `--breath-equiv` instead (`docs/research/prereg-live-breath-equivalence.md`, needs `--noise`): only the base units' take B
//!   stream, clean and with the speaker's noise at each of [`SNRS`] dB; per stream the study's B1h 6 s + G15 (`run_stream`) against
//!   the app's path (`livebreath::worker_readings` at 48 kHz), summarised per stream (see [`equiv_json`]).
//! - with `--floor-study` instead (`docs/research/prereg-live-octave-ref-breath-floor.md`, part B): as `--gate-study` with only B1h,
//!   B1h.G15 (the shipped floor rule) and B1h.G15u (the floor moves only on unvoiced frames), plus the held-vowel condition of each
//!   speaker ([`held_json`]).
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};
use vocalotl_align::cnn::Model;
use vocalotl_dsp::json::{num, parse, string, Value};
use vocalotl_dsp::livebreath::{spec_with, LiveBreath};
use vocalotl_dsp::livevq::{candidates, gate, run_stream, speech_frames, Spec, GATES};
use vocalotl_pipeline::process::{process_speaker, process_utt, Config, UttIn, UttOut};
use vocalotl_pipeline::text;

static MODEL: &[u8] = include_bytes!("../../../align/models/align.bin");
const FS: u32 = 16000;
const UTT_GAP_S: f64 = 0.3;
const UPDATE_S: f64 = 0.1;
const WINDOWS: [f64; 3] = [1.0, 3.0, 6.0];
const SNRS: [f64; 3] = [30.0, 20.0, 15.0];
const NOISE_CANDS: [&str; 2] = ["W1f", "B1h"];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Study {
    Plain,
    Gate,
    Floor,
}

/// The floor study's B1h variants: no gate, G15 with the gate study's floor rule (shipped), G15u (the floor moves on unvoiced frames only),
/// G15u5 (only on unvoiced runs of at least 50 ms).
const FLOOR_GATES: [&str; 3] = ["G15", "G15u", "G15u5"];

/// The candidates run: every one of `livevq::candidates`, or (gate study) W1f and B1h without and with each speech gate, or (floor
/// study) B1h without a gate and with `FLOOR_GATES`.
fn specs(ceiling: f64, study: Study) -> Vec<(String, Spec)> {
    let base = candidates(ceiling).into_iter().map(|(n, s)| (n.to_string(), s));
    if study == Study::Plain {
        return base.collect();
    }
    if study == Study::Floor {
        return base
            .filter(|(n, _)| n == "B1h")
            .flat_map(|(n, s)| {
                let gated: Vec<(String, Spec)> = FLOOR_GATES
                    .iter()
                    .map(|g| (format!("{n}.{g}"), Spec { speech: gate(g), ..s }))
                    .collect();
                std::iter::once((n, s)).chain(gated)
            })
            .collect();
    }
    base.filter(|(n, _)| NOISE_CANDS.contains(&n.as_str()))
        .flat_map(|(n, s)| {
            let gated: Vec<(String, Spec)> = GATES
                .iter()
                .map(|g| (format!("{n}.{}", g.0), Spec { speech: gate(g.0), ..s }))
                .collect();
            std::iter::once((n, s)).chain(gated)
        })
        .collect()
}
const ALONE_S: f64 = 20.0;
const ALONE_SNR: f64 = 20.0;

fn arg(a: &[String], k: &str) -> Option<String> {
    a.iter().position(|x| x == k).and_then(|i| a.get(i + 1).cloned())
}

/// The saved-take record of a range of utterances as JSON, and its formant ceiling (Hz, NaN if none).
fn saved(outs: &[UttOut], first: Option<&UttIn>, cfg: &Config) -> (String, f64) {
    let none = ("null".to_string(), f64::NAN);
    let (Some(first), false) = (first, outs.is_empty()) else {
        return none;
    };
    let Ok(v) = parse(&process_speaker(first, outs, cfg)) else {
        return none;
    };
    let Some(d) = v.get("dsp") else {
        return none;
    };
    let w = d.get("weight");
    let g = |k: &str| w.and_then(|w| w.get(k)).and_then(Value::as_f64).unwrap_or(f64::NAN);
    let f0 = d
        .get("f0")
        .and_then(|f| f.get("median_hz"))
        .and_then(Value::as_f64)
        .unwrap_or(f64::NAN);
    let ceil = g("formant_ceiling_hz");
    (
        format!(
            "{{\"h1h2_star\":{},\"h1h2_raw\":{},\"n_frames_corrected\":{},\"cpps_vowels\":{},\"cpps_frames\":{},\"ceiling\":{},\"f0_median\":{},\"n_ok\":{}}}",
            num(g("h1h2_star_db")),
            num(g("h1h2_db_uncorrected")),
            num(g("n_frames_corrected")),
            num(g("cpps_praat_vowels_db")),
            num(g("cpps_praat_vowels_frames")),
            num(ceil),
            num(f0),
            outs.iter().filter(|o| o.ok()).count()
        ),
        ceil,
    )
}

fn join(parts: &[&[f32]], gap_s: f64) -> Vec<f32> {
    let gap = (gap_s * FS as f64) as usize;
    let mut v = vec![0f32; gap];
    for p in parts {
        v.extend_from_slice(p);
        v.extend(std::iter::repeat(0f32).take(gap));
    }
    v
}

fn arr(v: &[f64], dec: usize) -> String {
    format!(
        "[{}]",
        v.iter()
            .map(|x| if x.is_finite() {
                format!("{x:.dec$}")
            } else {
                "null".into()
            })
            .collect::<Vec<_>>()
            .join(",")
    )
}

/// FNV-1a (64 bit) of a speaker id: picks the noise environment and the start in it.
fn fnv(s: &str) -> u64 {
    s.bytes()
        .fold(0xcbf29ce484222325u64, |h, b| (h ^ b as u64).wrapping_mul(0x100000001b3))
}

/// Mean power of the stream's 20 ms frames that are within 20 dB of its loudest (95th percentile) frame: the voiced-frame rule of
/// `checks::check_audio`.
fn speech_power(x: &[f32]) -> f64 {
    let fl = (0.02 * FS as f64) as usize;
    let p: Vec<f64> = x
        .chunks_exact(fl)
        .map(|c| c.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / fl as f64)
        .collect();
    let mut db: Vec<f64> = p.iter().map(|v| 10.0 * (v + 1e-20).log10()).collect();
    db.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let Some(&peak) = db.get(((db.len() as f64 - 1.0) * 0.95).round() as usize) else {
        return f64::NAN;
    };
    let act: Vec<f64> = p
        .into_iter()
        .filter(|v| 10.0 * (v + 1e-20).log10() > peak - 20.0)
        .collect();
    act.iter().sum::<f64>() / act.len().max(1) as f64
}

/// The noise of a speaker: environment `fnv(id) % n` of the sorted environments, `len` samples from start `(fnv(id) >> 16) % len(noise)`,
/// wrapping around at the end of the recording.
fn noise_of<'a>(noises: &'a [(String, Vec<f32>)], id: &str, len: usize) -> (&'a str, Vec<f32>) {
    let h = fnv(id);
    let (env, n) = &noises[(h % noises.len() as u64) as usize];
    let start = ((h >> 16) % n.len() as u64) as usize;
    (env.as_str(), (0..len).map(|i| n[(start + i) % n.len()]).collect())
}

/// The stream plus the noise scaled so that speech power (`speech_power`) over the mean noise power is `snr` dB; also the gain.
fn noisy(x: &[f32], noise: &[f32], snr: f64) -> (Vec<f32>, f64) {
    let pn = noise.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / noise.len().max(1) as f64;
    let g = (speech_power(x) / (pn * 10f64.powf(snr / 10.0))).sqrt();
    (
        x.iter().zip(noise).map(|(a, b)| a + (g * *b as f64) as f32).collect(),
        g,
    )
}

fn von(x: &[f32]) -> f64 {
    vocalotl_dsp::checks::check_audio(x, FS).snr_db.unwrap_or(f64::NAN)
}

/// The implementation-equivalence summary of one stream `y` (16 kHz) as JSON: the study's B1h 6 s + G15 (offline F0 track, 16 kHz,
/// readings every 0.1 s, plus the calibration) and the app's path on `y` resampled to 48 kHz (`worker_readings`, 128-sample blocks,
/// readings about every 0.2 s), paired by update time. `n_both`, `sum_d` (app minus study, dB), `sum_ad` (absolute), `n_app_only`,
/// `n_study_only`, `n_none`; the stream's `check_audio` voice over noise (`von_study`) and the median of the app's voice over noise
/// over its updates with one (`von_app`, null without any), with `n_von` such updates and `n_value_no_von` updates with a reading
/// but no voice over noise.
fn equiv_json(y: &[f32]) -> String {
    use vocalotl_dsp::livebreath::{spec, worker_readings, CALIBRATION_DB, WINDOW_S};
    let x: Vec<f64> = y.iter().map(|&v| v as f64).collect();
    let f0 = vocalotl_dsp::f0::track_f0(&x, FS);
    let run = run_stream(y, FS, &f0, spec(), &[WINDOW_S], UPDATE_S, &mut || 0.0);
    let x48: Vec<f32> = vocalotl_dsp::resample::resample_to(&x, FS, 48000).into_iter().map(|v| v as f32).collect();
    let live = worker_readings(&x48, 48000, 128);
    let (mut n_both, mut sum_d, mut sum_ad, mut n_app, mut n_study, mut n_none, mut nvnv) = (0, 0.0, 0.0, 0, 0, 0, 0);
    let mut vons = vec![];
    for (t, r) in &live {
        let k = (t / UPDATE_S).round() as usize;
        let Some(&want) = k.checked_sub(1).and_then(|k| run.value[0].get(k)) else { break };
        match (r.value, want.is_finite()) {
            (Some(v), true) => {
                let d = v - (want + CALIBRATION_DB);
                n_both += 1;
                sum_d += d;
                sum_ad += d.abs();
            }
            (Some(_), false) => n_app += 1,
            (None, true) => n_study += 1,
            (None, false) => n_none += 1,
        }
        match (r.voice_over_noise_db, r.value) {
            (Some(v), _) => vons.push(v),
            (None, Some(_)) => nvnv += 1,
            _ => {}
        }
    }
    vons.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let med = if vons.is_empty() {
        f64::NAN
    } else if vons.len() % 2 == 1 {
        vons[vons.len() / 2]
    } else {
        (vons[vons.len() / 2 - 1] + vons[vons.len() / 2]) / 2.0
    };
    format!(
        "{{\"n_both\":{n_both},\"sum_d\":{},\"sum_ad\":{},\"n_app_only\":{n_app},\"n_study_only\":{n_study},\"n_none\":{n_none},\"von_study\":{},\"von_app\":{},\"n_von\":{},\"n_value_no_von\":{nvnv}}}",
        num(sum_d),
        num(sum_ad),
        num(von(y)),
        num(med),
        vons.len()
    )
}

fn median(mut v: Vec<f64>) -> f64 {
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    match v.len() {
        0 => f64::NAN,
        n if n % 2 == 1 => v[n / 2],
        n => (v[n / 2 - 1] + v[n / 2]) / 2.0,
    }
}

/// The app's readings of `y` (16 kHz) as the worker gets them: resampled to 48 kHz, 128-sample blocks, measuring ahead; with the voice
/// over noise of every rule of `livebreath::NOISE_RULES` at each update.
fn app_readings(y: &[f32]) -> Vec<(f64, vocalotl_dsp::livebreath::Reading, Vec<Option<f64>>)> {
    let x: Vec<f64> = y.iter().map(|&v| v as f64).collect();
    let x48: Vec<f32> = vocalotl_dsp::resample::resample_to(&x, FS, 48000).into_iter().map(|v| v as f32).collect();
    vocalotl_dsp::livebreath::worker_readings_noise(&x48, 48000, 128)
}

/// One condition of `docs/research/prereg-live-breath-noise-real.md` as JSON. Item 3 (the app's path against the study): the fields of
/// `equiv_json`, with the app's path as it now runs (`app_readings`). Item 2 (the rules of "Too noisy"): `von_study` (`check_audio` of the
/// whole stream) and per rule of `NOISE_RULES` (`rules`, in that order): `n_val` updates with a breathiness value, `n_fig` of them with a
/// figure of the rule, `n_agree` of those on the same side of `TOO_NOISY_DB` as `von_study`, `n_show` with a figure at or over it (a
/// reading shown), `med` the median figure over the updates with one, `n_flip` changes of side between successive updates with a
/// value and a figure.
fn check3_json(y: &[f32]) -> String {
    use vocalotl_dsp::livebreath::{spec, CALIBRATION_DB, NOISE_RULES, WINDOW_S};
    let x: Vec<f64> = y.iter().map(|&v| v as f64).collect();
    let f0 = vocalotl_dsp::f0::track_f0(&x, FS);
    let run = run_stream(y, FS, &f0, spec(), &[WINDOW_S], UPDATE_S, &mut || 0.0);
    let live = app_readings(y);
    let vs = von(y);
    let (mut n_both, mut sum_d, mut sum_ad, mut n_app, mut n_study, mut n_none, mut nvnv) = (0, 0.0, 0.0, 0, 0, 0, 0);
    let mut vons = vec![];
    for (t, r, _) in &live {
        let k = (t / UPDATE_S).round() as usize;
        let Some(&want) = k.checked_sub(1).and_then(|k| run.value[0].get(k)) else { break };
        match (r.value, want.is_finite()) {
            (Some(v), true) => {
                let d = v - (want + CALIBRATION_DB);
                n_both += 1;
                sum_d += d;
                sum_ad += d.abs();
            }
            (Some(_), false) => n_app += 1,
            (None, true) => n_study += 1,
            (None, false) => n_none += 1,
        }
        match (r.voice_over_noise_db, r.value) {
            (Some(v), _) => vons.push(v),
            (None, Some(_)) => nvnv += 1,
            _ => {}
        }
    }
    let n_von = vons.len();
    let rules: Vec<String> = (0..NOISE_RULES.len())
        .map(|j| {
            let (mut n_val, mut n_fig, mut n_agree, mut n_show, mut n_flip) = (0, 0, 0, 0, 0);
            let mut last: Option<bool> = None;
            let figs: Vec<f64> = live.iter().filter_map(|x| x.2[j]).collect();
            for (_, r, f) in &live {
                if r.value.is_none() {
                    continue;
                }
                n_val += 1;
                let Some(v) = f[j] else { continue };
                n_fig += 1;
                let noisy = v < TOO_NOISY_DB;
                n_agree += (noisy == (vs < TOO_NOISY_DB)) as usize;
                n_show += (!noisy) as usize;
                n_flip += last.is_some_and(|l| l != noisy) as usize;
                last = Some(noisy);
            }
            format!(
                "{{\"rule\":{},\"n_val\":{n_val},\"n_fig\":{n_fig},\"n_agree\":{n_agree},\"n_show\":{n_show},\"med\":{},\"n_flip\":{n_flip}}}",
                string(NOISE_RULES[j].0),
                num(median(figs))
            )
        })
        .collect();
    format!(
        "{{\"n_both\":{n_both},\"sum_d\":{},\"sum_ad\":{},\"n_app_only\":{n_app},\"n_study_only\":{n_study},\"n_none\":{n_none},\"von_study\":{},\"von_app\":{},\"n_von\":{n_von},\"n_value_no_von\":{nvnv},\"dur_s\":{},\"rules\":[{}]}}",
        num(sum_d),
        num(sum_ad),
        num(vs),
        num(median(vons)),
        num(y.len() as f64 / FS as f64),
        rules.join(",")
    )
}

/// The room-change stream of `prereg-live-breath-noise-real.md`: the take B stream repeated to at least `SWITCH_LEN_S`, plus the speaker's
/// noise at `SWITCH_SNR.0` dB (gain of `noisy` on the whole repeated stream) before `SWITCH_AT_S.0` s and from `SWITCH_AT_S.1` s, at
/// `SWITCH_SNR.1` dB between.
const SWITCH_LEN_S: f64 = 100.0;
const SWITCH_AT_S: (f64, f64) = (40.0, 70.0);
const SWITCH_SNR: (f64, f64) = (30.0, 15.0);

fn switch_stream(s: &[f32], noises: &[(String, Vec<f32>)], id: &str) -> (Vec<f32>, f64, f64) {
    let mut z = vec![];
    while (z.len() as f64) < SWITCH_LEN_S * FS as f64 && !s.is_empty() {
        z.extend_from_slice(s);
    }
    let (_, n) = noise_of(noises, id, z.len());
    let (lo, g_lo) = noisy(&z, &n, SWITCH_SNR.0);
    let (hi, g_hi) = noisy(&z, &n, SWITCH_SNR.1);
    let (a, b) = ((SWITCH_AT_S.0 * FS as f64) as usize, (SWITCH_AT_S.1 * FS as f64) as usize);
    let y = z
        .iter()
        .zip(&n)
        .enumerate()
        .map(|(i, (v, w))| v + ((if (a..b).contains(&i) { g_hi } else { g_lo }) * *w as f64) as f32)
        .collect();
    (y, von(&lo), von(&hi))
}

/// The room-change summary as JSON: `von_lo` and `von_hi`, `check_audio` of the whole repeated stream with the noise at each level
/// throughout; per rule (`rules`, in `NOISE_RULES` order): `set_s`, seconds from the first change to the first update with a figure
/// under `TOO_NOISY_DB` (null if none before the second change), `clear_s`, from the second change to the first update with a figure
/// at or over it (null if none to the end), `before`, the side of the last figure before the first change (true: under), `during`, of
/// the last before the second.
fn switch_json(y: &[f32], von_lo: f64, von_hi: f64) -> String {
    use vocalotl_dsp::livebreath::NOISE_RULES;
    let live = app_readings(y);
    let (a, b) = SWITCH_AT_S;
    let rules: Vec<String> = (0..NOISE_RULES.len())
        .map(|j| {
            let fig = |lo: f64, hi: f64| live.iter().filter(move |x| x.0 > lo && x.0 <= hi).filter_map(move |x| x.2[j].map(|v| (x.0, v)));
            let set = fig(a, b).find(|x| x.1 < TOO_NOISY_DB).map_or(f64::NAN, |x| x.0 - a);
            let clear = fig(b, f64::INFINITY).find(|x| x.1 >= TOO_NOISY_DB).map_or(f64::NAN, |x| x.0 - b);
            let side = |lo, hi| fig(lo, hi).last().map_or("null", |x| if x.1 < TOO_NOISY_DB { "true" } else { "false" });
            format!(
                "{{\"rule\":{},\"set_s\":{},\"clear_s\":{},\"before\":{},\"during\":{}}}",
                string(NOISE_RULES[j].0),
                num(set),
                num(clear),
                side(0.0, a),
                side(a, b)
            )
        })
        .collect();
    format!(
        "{{\"dur_s\":{},\"von_lo\":{},\"von_hi\":{},\"rules\":[{}]}}",
        num(y.len() as f64 / FS as f64),
        num(von_lo),
        num(von_hi),
        rules.join(",")
    )
}

fn load_noises(dir: &str) -> Vec<(String, Vec<f32>)> {
    let mut v: Vec<(String, Vec<f32>)> = std::fs::read_dir(dir)
        .expect("noise dir")
        .filter_map(|e| {
            let p = e.ok()?.path();
            let env = p.file_name()?.to_str()?.strip_suffix(".f32")?.to_string();
            let b = std::fs::read(&p).ok()?;
            Some((
                env,
                b.chunks_exact(4)
                    .map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]))
                    .collect(),
            ))
        })
        .collect();
    v.sort_by(|a, b| a.0.cmp(&b.0));
    assert!(!v.is_empty() && v.iter().all(|n| !n.1.is_empty()), "no noise in {dir}");
    v
}

/// The noise conditions of a base stream as JSON (`--noise`).
fn noise_json(s: &[f32], id: &str, ceiling: f64, noises: &[(String, Vec<f32>)], study: Study) -> String {
    let (env, n) = noise_of(noises, id, s.len());
    let conds: Vec<String> = SNRS
        .iter()
        .map(|&snr| {
            let (y, _) = noisy(s, &n, snr);
            format!(
                "{{\"snr\":{snr},\"von\":{},\"runs\":[{}]}}",
                num(von(&y)),
                runs(&y, ceiling, Some(&NOISE_CANDS), study).join(",")
            )
        })
        .collect();
    if study != Study::Plain {
        // the noise alone of every environment: ALONE_S from a start fixed by the speaker and the environment, at the gain that puts
        // it ALONE_SNR dB below the speech power of the speaker's clean stream
        let ps = speech_power(s);
        let alone: Vec<String> = noises
            .iter()
            .map(|(env, n)| {
                let k = ((ALONE_S * FS as f64) as usize).min(n.len());
                let start = (fnv(&format!("{id}:{env}")) % n.len() as u64) as usize;
                let seg: Vec<f32> = (0..k).map(|i| n[(start + i) % n.len()]).collect();
                let pn = seg.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / k.max(1) as f64;
                let g = (ps / (pn * 10f64.powf(ALONE_SNR / 10.0))).sqrt();
                let y: Vec<f32> = seg.iter().map(|v| (g * *v as f64) as f32).collect();
                format!(
                    "{{\"env\":{},\"dur_s\":{},\"runs\":[{}]}}",
                    string(env),
                    num(k as f64 / FS as f64),
                    runs(&y, ceiling, Some(&NOISE_CANDS), study).join(",")
                )
            })
            .collect();
        return format!(
            "{{\"env\":{},\"von_clean\":{},\"conds\":[{}],\"alone_all\":[{}]}}",
            string(env),
            num(von(s)),
            conds.join(","),
            alone.join(",")
        );
    }
    let (_, g) = noisy(s, &n, ALONE_SNR);
    let k = ((ALONE_S * FS as f64) as usize).min(n.len());
    let alone: Vec<f32> = n[..k].iter().map(|v| (g * *v as f64) as f32).collect();
    format!(
        "{{\"env\":{},\"von_clean\":{},\"conds\":[{}],\"alone\":{{\"snr_gain\":{ALONE_SNR},\"dur_s\":{},\"runs\":[{}]}}}}",
        string(env),
        num(von(s)),
        conds.join(","),
        num(k as f64 / FS as f64),
        runs(&alone, ceiling, Some(&NOISE_CANDS), study).join(",")
    )
}

/// Held vowel (part B of `prereg-live-octave-ref-breath-floor.md`): `HELD_ROOM_S` of the speaker's noise environment at `HELD_ROOM_DB`
/// under the vowel's power, a `HELD_BREATH_S` unvoiced breath (pink noise, 10 ms ramps) at each of `HELD_BREATH_DB` under it, then a
/// vowel of `HELD_VOWEL_S` stitched from the voiced runs (offline pYIN, at least 200 ms, 30 ms trimmed at each end) of the speaker's
/// clean stream in order (looped if they are fewer), joined with 10 ms raised-cosine crossfades, then `HELD_TAIL_S` of room; the room
/// noise runs under all of it. Common Voice has no sustained vowels, so the vowel is stitched from real speech.
const HELD_ROOM_S: f64 = 1.5;
const HELD_BREATH_S: f64 = 0.3;
const HELD_VOWEL_S: f64 = 8.0;
const HELD_TAIL_S: f64 = 0.5;
const HELD_ROOM_DB: f64 = 40.0;
const HELD_BREATH_DB: [f64; 2] = [10.0, 20.0];
/// Updates of the live breathiness from this long into the vowel to its end are counted (the shipped rule gates after ~2.7 s).
const HELD_FROM_S: f64 = 3.5;
/// The app's "Too noisy" threshold when this study was registered (`app/src/lib/liveown.ts`, TOO_NOISY_DB).
const TOO_NOISY_DB: f64 = 28.0;

/// The stitched vowel of a clean stream, and (voiced runs used, seconds of voiced material); None with under 1 s of material.
fn stitched_vowel(s: &[f32], secs: f64) -> Option<(Vec<f32>, usize, f64)> {
    let f0 = vocalotl_dsp::f0::track_f0(&s.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS);
    let hop = (f0.hop * FS as f64).round() as usize;
    let mut segs: Vec<(usize, usize)> = vec![];
    let mut k = 0;
    while k < f0.f0.len() {
        if f0.f0[k] <= 0.0 {
            k += 1;
            continue;
        }
        let a = k;
        while k < f0.f0.len() && f0.f0[k] > 0.0 {
            k += 1;
        }
        if k - a >= 20 {
            segs.push(((a + 3) * hop, ((k - 3) * hop).min(s.len())));
        }
    }
    let total: usize = segs.iter().map(|(a, b)| b - a).sum();
    if total < FS as usize {
        return None;
    }
    let want = (secs * FS as f64) as usize;
    let xf = (0.01 * FS as f64) as usize;
    let mut v: Vec<f32> = vec![];
    let mut i = 0;
    while v.len() < want {
        let (a, b) = segs[i % segs.len()];
        let seg = &s[a..b];
        if v.is_empty() {
            v.extend_from_slice(seg);
        } else {
            let n = xf.min(seg.len()).min(v.len());
            let base = v.len() - n;
            for j in 0..n {
                let w = 0.5 - 0.5 * (std::f64::consts::PI * (j as f64 + 0.5) / n as f64).cos();
                v[base + j] = (v[base + j] as f64 * (1.0 - w) + seg[j] as f64 * w) as f32;
            }
            v.extend_from_slice(&seg[n..]);
        }
        i += 1;
    }
    v.truncate(want);
    Some((v, segs.len().min(i), total as f64 / FS as f64))
}

/// Pink noise (Kellet's filter on uniform noise), deterministic per seed, unit power.
fn pink(n: usize, seed: u64) -> Vec<f32> {
    let mut st = seed | 1;
    let (mut b0, mut b1, mut b2) = (0.0f64, 0.0f64, 0.0f64);
    let mut v: Vec<f64> = (0..n)
        .map(|_| {
            st ^= st << 13;
            st ^= st >> 7;
            st ^= st << 17;
            let x = (st >> 11) as f64 / (1u64 << 53) as f64 * 2.0 - 1.0;
            b0 = 0.99765 * b0 + x * 0.0990460;
            b1 = 0.96300 * b1 + x * 0.2965164;
            b2 = 0.57000 * b2 + x * 1.0526913;
            b0 + b1 + b2 + x * 0.1848
        })
        .collect();
    let p = (v.iter().map(|x| x * x).sum::<f64>() / n.max(1) as f64)
        .sqrt()
        .max(1e-12);
    v.iter_mut().for_each(|x| *x /= p);
    v.into_iter().map(|x| x as f32).collect()
}

/// Not the app's path: `LiveBreath` (with gate `g`) over `x`, fed the frames of the offline F0 track (`push_frames`, released 45 ms
/// behind the audio) where the app tracks F0 itself, updated every 200 ms: per update (time of the audio heard in s, state: 0 none,
/// 1 reading, 2 too noisy). The state rule is the one registered for this study; the app since also shows none when there is no voice
/// over noise figure.
fn offline_frame_states(x: &[f32], f0: &vocalotl_dsp::f0::F0Track, g: &str) -> Vec<(f64, u8)> {
    let mut lb = LiveBreath::with_spec(FS, spec_with(g));
    let block = FS as usize / 5;
    let mut sent = 0;
    let mut out = vec![];
    for (i, b) in x.chunks(block).enumerate() {
        lb.push_audio(b);
        let heard = ((i + 1) * block).min(x.len()) as f64 / FS as f64;
        let ready = (((heard - 0.045) / f0.hop).floor().max(0.0) as usize + 1).min(f0.f0.len());
        let a: Vec<f32> = f0.f0[sent..ready].iter().map(|&v| v as f32).collect();
        let p: Vec<f32> = f0.voiced_prob[sent..ready].iter().map(|&v| v as f32).collect();
        lb.push_frames(&a, &p);
        sent = ready;
        let r = lb.update();
        let st = if r.voice_over_noise_db.is_some_and(|v| v < TOO_NOISY_DB) {
            2
        } else if r.value.is_some() {
            1
        } else {
            0
        };
        out.push((heard, st));
    }
    out
}

/// The held-vowel condition of a speaker as JSON (`--floor-study`).
fn held_json(s: &[f32], id: &str, noises: &[(String, Vec<f32>)]) -> String {
    held_json_at(s, id, noises, HELD_VOWEL_S, HELD_FROM_S)
}

/// `held_json` with a vowel of `vowel_s`, counting the updates from `from_s` into it (tests take a longer vowel).
fn held_json_at(s: &[f32], id: &str, noises: &[(String, Vec<f32>)], vowel_s: f64, from_s: f64) -> String {
    let Some((vowel, used, material_s)) = stitched_vowel(s, vowel_s) else {
        return "null".into();
    };
    let pv = vowel.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / vowel.len() as f64;
    let n = |t: f64| (t * FS as f64) as usize;
    let (b0, v0) = (n(HELD_ROOM_S), n(HELD_ROOM_S + HELD_BREATH_S));
    let len = v0 + vowel.len() + n(HELD_TAIL_S);
    let (env, room) = noise_of(noises, &format!("{id}:held"), len);
    let pr = room.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / len as f64;
    let gr = (pv / (pr * 10f64.powf(HELD_ROOM_DB / 10.0))).sqrt();
    let breath = pink(n(HELD_BREATH_S), fnv(&format!("{id}:breath")));
    let ramp = n(0.01);
    let conds: Vec<String> = HELD_BREATH_DB
        .iter()
        .map(|&bd| {
            let gb = (pv / 10f64.powf(bd / 10.0)).sqrt();
            let mut x: Vec<f32> = room.iter().map(|v| (gr * *v as f64) as f32).collect();
            for (j, b) in breath.iter().enumerate() {
                let w = (j.min(breath.len() - 1 - j) as f64 / ramp as f64).min(1.0);
                x[b0 + j] += (gb * w * *b as f64) as f32;
            }
            for (j, v) in vowel.iter().enumerate() {
                x[v0 + j] += *v;
            }
            let f0 = vocalotl_dsp::f0::track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS);
            let fr = |t: usize| t / n(f0.hop);
            let (va, vb) = (fr(v0) + 50, fr(v0 + vowel.len()).min(f0.f0.len()));
            let per: Vec<String> = FLOOR_GATES
                .iter()
                .map(|g| {
                    let mask = speech_frames(&x, FS, &f0, &gate(g).unwrap());
                    let read = (va..vb).filter(|&k| mask[k]).count();
                    let voiced = (va..vb).filter(|&k| f0.f0[k] > 0.0).count();
                    let from = (v0 + n(from_s)) as f64 / FS as f64;
                    let to = (v0 + vowel.len()) as f64 / FS as f64;
                    let st: Vec<u8> = offline_frame_states(&x, &f0, g).into_iter().filter(|&(t, _)| t >= from && t <= to).map(|x| x.1).collect();
                    let c = |k: u8| st.iter().filter(|&&s| s == k).count();
                    format!(
                        "{{\"gate\":{},\"frames\":{},\"voiced\":{},\"read\":{},\"updates\":{},\"reading\":{},\"noisy\":{},\"none\":{}}}",
                        string(g),
                        vb.saturating_sub(va),
                        voiced,
                        read,
                        st.len(),
                        c(1),
                        c(2),
                        c(0)
                    )
                })
                .collect();
            format!("{{\"breath_db\":{bd},\"gates\":[{}]}}", per.join(","))
        })
        .collect();
    format!(
        "{{\"env\":{},\"runs_used\":{used},\"material_s\":{},\"conds\":[{}]}}",
        string(env),
        num(material_s),
        conds.join(",")
    )
}

/// The live runs of the candidates on a stream; `only` keeps the candidates of these base names (a gated one by its base name).
fn runs(stream: &[f32], ceiling: f64, only: Option<&[&str]>, study: Study) -> Vec<String> {
    let x: Vec<f64> = stream.iter().map(|&v| v as f64).collect();
    let f0 = vocalotl_dsp::f0::track_f0(&x, FS);
    let st = std::time::Instant::now();
    let mut clock = || st.elapsed().as_secs_f64();
    specs(ceiling, study)
        .into_iter()
        .filter(|(name, _)| only.is_none_or(|o| o.contains(&name.split('.').next().unwrap_or(""))))
        .map(|(name, spec)| {
            let r = run_stream(stream, FS, &f0, spec, &WINDOWS, UPDATE_S, &mut clock);
            let ms: Vec<f64> = r.cost_s.iter().map(|c| c * 1e3).collect();
            let per_w = |f: &dyn Fn(usize) -> String| {
                WINDOWS
                    .iter()
                    .enumerate()
                    .map(|(j, w)| format!("\"{w}\":{}", f(j)))
                    .collect::<Vec<_>>()
                    .join(",")
            };
            format!(
                "{{\"cand\":{},\"value\":{{{}}},\"eligible\":{{{}}},\"cost_ms\":{}}}",
                string(&name),
                per_w(&|j| arr(&r.value[j], 2)),
                per_w(&|j| arr(
                    &r.eligible[j]
                        .iter()
                        .map(|&b| if b { 1.0 } else { 0.0 })
                        .collect::<Vec<_>>(),
                    0
                )),
                arr(&ms, 2)
            )
        })
        .collect()
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (Some(man), Some(cm), Some(out)) = (arg(&a, "--manifest"), arg(&a, "--cmudict"), arg(&a, "--out")) else {
        eprintln!(
            "usage: vocalotl-livevq --manifest M.tsv --cmudict D --out OUT.jsonl [--threads N] [--n-a 4] [--n-world 4] [--noise DIR] [--gate-study | --floor-study | --breath-equiv | --breath-check3]"
        );
        std::process::exit(2)
    };
    let n_a: usize = arg(&a, "--n-a").and_then(|v| v.parse().ok()).unwrap_or(4);
    let n_world: usize = arg(&a, "--n-world").and_then(|v| v.parse().ok()).unwrap_or(4);
    let noises = Arc::new(arg(&a, "--noise").map(|d| load_noises(&d)));
    let study = if a.iter().any(|x| x == "--floor-study") {
        Study::Floor
    } else if a.iter().any(|x| x == "--gate-study") {
        Study::Gate
    } else {
        Study::Plain
    };
    let breath_equiv = a.iter().any(|x| x == "--breath-equiv");
    let check3 = a.iter().any(|x| x == "--breath-check3");
    assert!(!(breath_equiv || check3) || noises.is_some(), "--breath-equiv and --breath-check3 need --noise");
    let dict = Arc::new(text::load_cmudict(&std::fs::read(cm).expect("cmudict")));
    let dir = std::path::Path::new(&man)
        .parent()
        .unwrap_or(std::path::Path::new("."))
        .to_path_buf();
    // speakers in manifest order, each with its units in manifest order: (unit, sex, utterances)
    let mut speakers: Vec<(String, Vec<(String, String, Vec<UttIn>)>)> = vec![];
    for l in std::fs::read_to_string(&man)
        .expect("manifest")
        .lines()
        .filter(|l| !l.trim().is_empty() && !l.starts_with('#'))
    {
        let f: Vec<&str> = l.split('\t').collect();
        if f.len() < 5 {
            continue;
        }
        let sex = f
            .get(5)
            .and_then(|m| m.split(';').find_map(|kv| kv.strip_prefix("sex=")))
            .unwrap_or("?")
            .to_string();
        let u = UttIn {
            corpus: f[0].into(),
            speaker: f[1].into(),
            utt: f[2].into(),
            wav: dir.join(f[3]),
            text: f[4].into(),
            meta: vec![],
        };
        let id = f[1].split_once('~').map_or(f[1], |x| x.0).to_string();
        let si = match speakers.iter().position(|s| s.0 == id) {
            Some(i) => i,
            None => {
                speakers.push((id, vec![]));
                speakers.len() - 1
            }
        };
        let units = &mut speakers[si].1;
        match units.iter_mut().find(|x| x.0 == f[1]) {
            Some(x) => x.2.push(u),
            None => units.push((f[1].to_string(), sex, vec![u])),
        }
    }
    let threads = arg(&a, "--threads")
        .and_then(|v| v.parse().ok())
        .unwrap_or_else(|| std::thread::available_parallelism().map_or(1, |n| n.get()));
    let model = Arc::new(Model::load(MODEL).expect("embedded aligner model"));
    let speakers = Arc::new(speakers);
    let next = Arc::new(AtomicUsize::new(0));
    let (tx, rx) = mpsc::channel::<(usize, usize, String)>();
    let mut hs = vec![];
    for _ in 0..threads.max(1) {
        let (speakers, next, tx, model, dict, noises) = (
            speakers.clone(),
            next.clone(),
            tx.clone(),
            model.clone(),
            dict.clone(),
            noises.clone(),
        );
        hs.push(std::thread::spawn(move || {
            let cfg = Config {
                n_boot: 100,
                seed: 1,
                synth: None,
                scale_method: 2,
                f0_track: false,
                weight_frames: false,
            };
            loop {
                let i = next.fetch_add(1, Ordering::SeqCst);
                if i >= speakers.len() {
                    break;
                }
                let (id, units) = &speakers[i];
                // the base unit first: its take A gives the ceiling of W1 for every unit of the speaker
                let mut order: Vec<usize> = (0..units.len()).collect();
                order.sort_by_key(|&k| units[k].0.contains('~'));
                let mut ceiling = f64::NAN;
                for k in order {
                    let (unit, sex, uts) = &units[k];
                    let var = unit.split_once('~').map_or("", |x| x.1);
                    if check3 {
                        if !var.is_empty() {
                            continue;
                        }
                        let b: Vec<UttOut> = uts.iter().skip(n_a).map(|u| process_utt(&model, &dict, u, &cfg)).collect();
                        let pcm: Vec<&[f32]> = b.iter().filter_map(|o| o.audio_and_vowels().map(|x| x.0)).collect();
                        let s = join(&pcm, UTT_GAP_S);
                        let ns = noises.as_ref().as_ref().expect("noise");
                        let (env, n) = noise_of(ns, id, s.len());
                        let conds: Vec<String> = std::iter::once(("clean".to_string(), s.clone()))
                            .chain(SNRS.iter().map(|&snr| (format!("{snr}"), noisy(&s, &n, snr).0)))
                            .map(|(c, y)| format!("\"{c}\":{}", check3_json(&y)))
                            .collect();
                        let (z, lo, hi) = switch_stream(&s, ns, id);
                        let line = format!(
                            "{{\"unit\":{},\"sex\":{},\"env\":{},\"dur_s\":{},\"conds\":{{{}}},\"switch\":{}}}",
                            string(unit),
                            string(sex),
                            string(env),
                            num(s.len() as f64 / FS as f64),
                            conds.join(","),
                            switch_json(&z, lo, hi)
                        );
                        let _ = tx.send((i, k, line));
                        eprintln!("{unit} done");
                        continue;
                    }
                    if breath_equiv {
                        if !var.is_empty() {
                            continue;
                        }
                        let b: Vec<UttOut> = uts.iter().skip(n_a).map(|u| process_utt(&model, &dict, u, &cfg)).collect();
                        let pcm: Vec<&[f32]> = b.iter().filter_map(|o| o.audio_and_vowels().map(|x| x.0)).collect();
                        let s = join(&pcm, UTT_GAP_S);
                        let ns = noises.as_ref().as_ref().expect("noise");
                        let (env, n) = noise_of(ns, id, s.len());
                        let conds: Vec<String> = std::iter::once(("clean".to_string(), s.clone()))
                            .chain(SNRS.iter().map(|&snr| (format!("{snr}"), noisy(&s, &n, snr).0)))
                            .map(|(c, y)| format!("\"{c}\":{}", equiv_json(&y)))
                            .collect();
                        let line = format!(
                            "{{\"unit\":{},\"sex\":{},\"env\":{},\"dur_s\":{},\"conds\":{{{}}}}}",
                            string(unit),
                            string(sex),
                            string(env),
                            num(s.len() as f64 / FS as f64),
                            conds.join(",")
                        );
                        let _ = tx.send((i, k, line));
                        eprintln!("{unit} done");
                        continue;
                    }
                    let outs: Vec<UttOut> = uts.iter().map(|u| process_utt(&model, &dict, u, &cfg)).collect();
                    let base = var.is_empty();
                    let (a_rng, b_rng, w_rng) = if base {
                        let na = n_a.min(outs.len());
                        (0..na, na..outs.len(), na..(na + n_world).min(outs.len()))
                    } else {
                        (0..0, 0..0, 0..outs.len())
                    };
                    let sv = |r: std::ops::Range<usize>| saved(&outs[r.clone()], uts.get(r.start), &cfg);
                    let (ja, ca) = sv(a_rng.clone());
                    if base {
                        ceiling = ca;
                    }
                    let (jb, _) = sv(b_rng.clone());
                    let (jw, _) = sv(w_rng.clone());
                    let pcm_of = |r: std::ops::Range<usize>| -> Vec<&[f32]> {
                        outs[r].iter().filter_map(|o| o.audio_and_vowels().map(|x| x.0)).collect()
                    };
                    let (name, r) = if base { ("b", b_rng.clone()) } else { ("w", w_rng.clone()) };
                    let s = join(&pcm_of(r), UTT_GAP_S);
                    let rs = runs(&s, ceiling, None, study);
                    let nz = match (base, noises.as_ref()) {
                        (true, Some(ns)) => noise_json(&s, id, ceiling, ns, study),
                        _ => "null".into(),
                    };
                    let held = match (base, noises.as_ref(), study) {
                        (true, Some(ns), Study::Floor) => held_json(&s, id, ns),
                        _ => "null".into(),
                    };
                    let line = format!(
                        "{{\"unit\":{},\"id\":{},\"variant\":{},\"sex\":{},\"n_utts\":{},\"n_ok\":{},\"ceiling_a\":{},\"saved_a\":{},\"saved_b\":{},\"saved_w\":{},\"stream_{name}\":{{\"dur_s\":{},\"runs\":[{}]}},\"noise\":{},\"held\":{}}}",
                        string(unit),
                        string(id),
                        string(var),
                        string(sex),
                        outs.len(),
                        outs.iter().filter(|o| o.ok()).count(),
                        num(ceiling),
                        ja,
                        jb,
                        jw,
                        num(s.len() as f64 / FS as f64),
                        rs.join(","),
                        nz,
                        held
                    );
                    let _ = tx.send((i, k, line));
                    eprintln!("{unit} done");
                }
            }
        }));
    }
    drop(tx);
    let mut res: Vec<(usize, usize, String)> = rx.iter().collect();
    for h in hs {
        let _ = h.join();
    }
    res.sort_by_key(|x| (x.0, x.1));
    let mut f = std::io::BufWriter::new(std::fs::File::create(out).expect("out"));
    for (_, _, l) in &res {
        writeln!(f, "{l}").unwrap();
    }
    eprintln!("{} units", res.len());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noise_is_mixed_at_the_asked_snr() {
        let speech: Vec<f32> = (0..FS as usize * 2)
            .map(|i| {
                if i < FS as usize {
                    0.3 * ((i as f32) * 0.05).sin()
                } else {
                    0.0
                }
            })
            .collect();
        let noise: Vec<f32> = (0..speech.len())
            .map(|i| ((fnv(&i.to_string()) % 2001) as f32 / 1000.0 - 1.0) * 0.5)
            .collect();
        for snr in SNRS {
            let (y, g) = noisy(&speech, &noise, snr);
            let added: Vec<f32> = y.iter().zip(&speech).map(|(a, b)| a - b).collect();
            let pn = added.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / added.len() as f64;
            let got = 10.0 * (speech_power(&speech) / pn).log10();
            assert!((got - snr).abs() < 0.01, "{snr} {got} {g}");
        }
    }

    /// A synthetic speaker: 1.2 s vowels at 150 Hz with 0.8 s pauses, in a room of white-ish noise.
    fn synth_talk(secs: f64) -> (Vec<f32>, Vec<(String, Vec<f32>)>) {
        let n = (secs * FS as f64) as usize;
        let s: Vec<f32> = (0..n)
            .map(|i| {
                let t = i as f64 / FS as f64;
                if t % 2.0 < 1.2 {
                    (0.2 * ((0..8).map(|h| (2.0 * std::f64::consts::PI * 150.0 * (h + 1) as f64 * t).sin() / (h + 1) as f64).sum::<f64>())) as f32
                } else {
                    0.0
                }
            })
            .collect();
        let room: Vec<f32> = (0..FS as usize * 30).map(|i| ((fnv(&i.to_string()) % 2001) as f32 / 1000.0 - 1.0) * 0.1).collect();
        (s, vec![("ROOM".to_string(), room)])
    }

    #[test]
    fn room_change_stream_has_the_noise_levels_of_the_prereg() {
        let (s, ns) = synth_talk(30.0);
        let (y, lo, hi) = switch_stream(&s, &ns, "x");
        assert!(y.len() as f64 >= SWITCH_LEN_S * FS as f64);
        let (_, n) = noise_of(&ns, "x", y.len());
        let z: Vec<f32> = s.iter().cycle().take(y.len()).copied().collect();
        let pn = |a: f64, b: f64| {
            let r = (a * FS as f64) as usize..(b * FS as f64) as usize;
            10.0 * (speech_power(&z) / (y[r.clone()].iter().zip(&z[r]).map(|(a, b)| ((a - b) as f64).powi(2)).sum::<f64>() / ((b - a) * FS as f64))).log10()
        };
        let pw = 10.0 * (n.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / n.len() as f64).log10();
        let pw_lo = 10.0 * (n[..(40 * FS) as usize].iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / (40 * FS) as f64).log10();
        assert!((pn(0.0, 40.0) - (30.0 - (pw_lo - pw))).abs() < 0.01, "{}", pn(0.0, 40.0));
        assert!((pn(45.0, 65.0) - pn(0.0, 40.0) + 15.0).abs() < 1.0, "{}", pn(45.0, 65.0));
        assert!(lo > hi);
    }

    #[test]
    fn check3_summarises_every_rule_and_the_room_change() {
        let (s, ns) = synth_talk(40.0);
        let (_, n) = noise_of(&ns, "x", s.len());
        let j = parse(&check3_json(&noisy(&s, &n, 20.0).0)).unwrap();
        let rules = j.get("rules").unwrap().as_arr().unwrap();
        assert_eq!(rules.len(), vocalotl_dsp::livebreath::NOISE_RULES.len());
        let n_von = j.get("n_von").unwrap().as_f64().unwrap();
        let v60 = &rules[0];
        assert!(v60.get("n_fig").unwrap().as_f64().unwrap() <= n_von && n_von > 0.0);
        assert!(j.get("n_both").unwrap().as_f64().unwrap() > 0.0);
        let (z, lo, hi) = switch_stream(&s, &ns, "x");
        let w = parse(&switch_json(&z, lo, hi)).unwrap();
        let rules = w.get("rules").unwrap().as_arr().unwrap();
        let set = |k: usize| rules[k].get("set_s").and_then(|v| v.as_f64());
        // the recent-floor rules see the louder room within seconds; the current one does not within the 30 s
        assert!(set(0).is_none(), "{:?}", set(0));
        assert!(set(2).is_some_and(|v| v <= 6.0), "{:?}", set(2));
    }

    #[test]
    fn floor_study_runs_b1h_with_both_floor_rules() {
        let names: Vec<String> = specs(5000.0, Study::Floor).into_iter().map(|x| x.0).collect();
        assert_eq!(names, ["B1h", "B1h.G15", "B1h.G15u", "B1h.G15u5"]);
    }

    /// The held-vowel condition on a synthetic voice (three 1.2 s harmonic tones with a slow vibrato), a 12 s vowel: longer than the
    /// time to the gate closing (about 2.7 s) plus the 6 s window, so under the old floor rule (G15) nothing read before the gate
    /// closed is left at the end. With the breath 10 dB under the vowel, over the last 2 s G15 reads under half the updates and the
    /// app's G15u5 over 90 %; neither is ever "Too noisy"; with the breath 20 dB under, G15 reads it too.
    #[test]
    fn held_vowel_condition_separates_the_floor_rules() {
        let tone = |f: f64, secs: f64| -> Vec<f32> {
            (0..(secs * FS as f64) as usize)
                .map(|i| {
                    let t = i as f64 / FS as f64;
                    let ph =
                        2.0 * std::f64::consts::PI * (f * t + 0.5 * (2.0 * std::f64::consts::PI * 5.0 * t).sin() / 5.0);
                    ((1..=10).map(|h| (h as f64 * ph).sin() / h as f64).sum::<f64>() * 0.05) as f32
                })
                .collect()
        };
        let s = join(&[&tone(140.0, 1.2), &tone(160.0, 1.2), &tone(150.0, 1.2)], 0.3);
        let noises = vec![("WHITE".to_string(), pink(FS as usize * 20, 3))];
        let j = parse(&held_json_at(&s, "spk", &noises, 12.0, 10.0)).unwrap();
        // (share of updates with a reading, "Too noisy" updates) of the breath condition `c` and the gate `name`
        let read = |c: usize, name: &str| {
            let g = FLOOR_GATES.iter().position(|g| *g == name).unwrap();
            let x = &j.get("conds").unwrap().as_arr().unwrap()[c]
                .get("gates")
                .unwrap()
                .as_arr()
                .unwrap()[g];
            let f = |k: &str| x.get(k).unwrap().as_f64().unwrap();
            assert!(f("updates") >= 8.0);
            (f("reading") / f("updates"), f("noisy"))
        };
        let (g15, u5, wide) = (read(0, "G15"), read(0, "G15u5"), read(1, "G15"));
        println!("last 2 s of 12 s (share read, noisy): 10 dB breath: G15 {g15:?}, G15u5 {u5:?}; 20 dB breath, G15 {wide:?}");
        assert!(g15.0 < 0.5, "the old rule read the end of the held vowel: {g15:?}");
        assert!(u5.0 > 0.9, "the app's rule did not read the end of the held vowel: {u5:?}");
        assert!(wide.0 > 0.9, "breath 20 dB under: {wide:?}");
        assert!(g15.1 == 0.0 && u5.1 == 0.0 && wide.1 == 0.0, "too noisy: {g15:?} {u5:?} {wide:?}");
    }

    #[test]
    fn gate_study_runs_w1f_and_b1h_with_and_without_each_gate() {
        let names: Vec<String> = specs(5000.0, Study::Gate).into_iter().map(|x| x.0).collect();
        assert_eq!(names.len(), 2 * (1 + GATES.len()));
        assert!(names.contains(&"W1f".to_string()) && names.contains(&"B1h.G10".to_string()));
        assert!(specs(5000.0, Study::Gate)
            .iter()
            .all(|(n, s)| n.contains('.') == s.speech.is_some()));
        assert_eq!(specs(5000.0, Study::Plain).len(), candidates(5000.0).len());
    }

    #[test]
    fn noise_choice_is_fixed_by_the_speaker_and_wraps() {
        let ns = vec![
            ("A".to_string(), vec![1.0f32, 2.0, 3.0]),
            ("B".to_string(), vec![4.0f32, 5.0]),
        ];
        let (e1, n1) = noise_of(&ns, "abc", 7);
        let (e2, n2) = noise_of(&ns, "abc", 7);
        assert_eq!((e1, &n1), (e2, &n2));
        assert_eq!(n1.len(), 7);
        let src = &ns.iter().find(|x| x.0 == e1).unwrap().1;
        assert!(n1.iter().all(|v| src.contains(v)));
    }
}
