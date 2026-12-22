//! vocalotl-livevowel: data of the live vowel research, stage B (`docs/research/prereg-live-vowels.md`). Not part of the app.
//! usage: vocalotl-livevowel --manifest M.tsv --cmudict D --labeller livevowel.bin --out OUT.jsonl [--threads N] [--n-a 4] [--n-world 4] [--gate]
//! Manifest and units as vocalotl-live (`bench/livevowel/fetch.py` = `bench/live/fetch.py` with another speaker list). Per unit one JSON
//! line: the saved-take fuse scale (ln) of A, B and the first n-world utterances of B (or of the copies), and on the stream of B (base) or
//! of the copies (joined with 0.3 s of silence) the live runs of `Kind::Labelled`:
//! - `LV_<theta>`: frame labels from the live vowel labeller (run in 100 ms blocks, as live), a frame is a vowel when its arg-max class is one
//!   of the ten and its posterior is at least theta (0, 0.5, 0.7);
//! - `OR`: oracle labels from the forced alignment of the same audio against its text (non-decisional ceiling).
//!   Windows 3, 6 and 10 s; readings every 0.1 s; a chunk enters 92.5 ms after it ends (the labeller's look-ahead, longer than the F0
//!   tracker's 45 ms). Also the labeller's per-block cost (native, ms per 100 ms block).
//! - `APP` (window 10 s): the app's own path (`docs/research/prereg-live-vowels-phone-free.md`): F0 from a port of the app's `PitchStream`
//!   (sliding-window pYIN on 128-sample quanta, `app/src/lib/livepitch.ts`), labels as `LV_0.5`, and `vocalotl_dsp::livereso::LiveReso`
//!   (the app's module, calibration included) updated every 100 ms with what each part has released; `value` is ln of the shown scale,
//!   `cost_ms` the native cost of each update, `eligible` as for the other runs on the app's F0.
//!
//! With `--gate` only `LV_0.5`, `OR` and `APP` at 10 s are run.
//!
//! With `--windows 10,20,30` (`docs/research/prereg-live-vowels-2.md`) only the app's path is run, at each window and without a
//! calibration constant: `APP` (labels of `--labeller`), `OLD` (labels of `--labeller-ref`, when given) and `APPOR` (oracle labels from the
//! forced alignment, released as the labeller releases its labels).
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};
use vocalotl_align::cnn::Model;
use vocalotl_align::livevowel::{label, LiveVowel, VOWELS};
use vocalotl_dsp::f0::{track_f0, F0_CENSOR_HZ};
use vocalotl_dsp::json::{num, parse, string, Value};
use vocalotl_dsp::live::{labelled_chunks, run_chunks, Kind, LiveModels};
use vocalotl_dsp::livereso::LiveReso;
use vocalotl_pipeline::process::{process_speaker, process_utt, Config, UttIn, UttOut};
use vocalotl_pipeline::text;

static MODEL: &[u8] = include_bytes!("../../../align/models/align.bin");
const FS: u32 = 16000;
const UTT_GAP_S: f64 = 0.3;
const UPDATE_S: f64 = 0.1;
/// Labeller look-ahead (s): 8 frames + half a 25 ms window past the frame centre.
pub const DELAY_S: f64 = 0.0925;
const THETAS: [f32; 3] = [0.0, 0.5, 0.7];
const WINDOWS: [f64; 3] = [3.0, 6.0, 10.0];

fn arg(a: &[String], k: &str) -> Option<String> {
    a.iter().position(|x| x == k).and_then(|i| a.get(i + 1).cloned())
}

fn saved(outs: &[UttOut], first: Option<&UttIn>, cfg: &Config) -> (f64, String) {
    let Some(first) = first else {
        return (f64::NAN, "none".into());
    };
    if outs.is_empty() {
        return (f64::NAN, "none".into());
    }
    let Ok(v) = parse(&process_speaker(first, outs, cfg)) else {
        return (f64::NAN, "parse".into());
    };
    let c = v.get("cues");
    let s = c
        .and_then(|c| c.get("scale"))
        .and_then(Value::as_f64)
        .unwrap_or(f64::NAN);
    let crit = c
        .and_then(|c| c.get("criterion"))
        .and_then(Value::as_str)
        .unwrap_or("failed")
        .to_string();
    (s.ln(), crit)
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

/// Labeller log posteriors of a stream, pushed in 100 ms blocks; also the cost (ms) of each block.
fn label_stream(m: &Model, x: &[f32]) -> (Vec<f32>, Vec<f64>) {
    let mut lv = LiveVowel::new(m);
    let (mut out, mut cost) = (vec![], vec![]);
    for blk in x.chunks(1600) {
        let t = std::time::Instant::now();
        out.extend(lv.push(m, blk));
        cost.push(t.elapsed().as_secs_f64() * 1e3);
    }
    out.extend(lv.finish(m));
    (out, cost)
}

/// F0 frames (Hz, 0 = unvoiced) as the app's `PitchStream` (app/src/lib/livepitch.ts) releases them from a 16 kHz stream arriving in
/// 128-sample quanta (the recorder worklet's block): each frame with the number of samples that had arrived when it was released.
fn app_f0(x: &[f32]) -> Vec<(usize, f64)> {
    const LOOKAHEAD_S: f64 = 0.045;
    const HOP_S: f64 = 0.01;
    const OVERLAP: usize = 25;
    const MIN_NEW: i64 = 4;
    let rate = FS as f64;
    let (mut next, mut total, mut out) = (0usize, 0usize, vec![]);
    for q in x.chunks(128) {
        total += q.len();
        let k_max = ((total as f64 / rate - LOOKAHEAD_S) / HOP_S).floor() as i64;
        if k_max - next as i64 + 1 < MIN_NEW {
            continue;
        }
        let k0 = next.saturating_sub(OVERLAP);
        let s0 = (k0 as f64 * HOP_S * rate).round() as usize;
        let win: Vec<f64> = x[s0..total].iter().map(|&v| v as f64).collect();
        let t = track_f0(&win, FS);
        for k in next..=k_max as usize {
            out.push((total, t.f0.get(k - k0).copied().unwrap_or(0.0) as f32 as f64));
        }
        next = k_max as usize + 1;
    }
    out
}

/// Labels of a stream as a labeller releases them: per 100 ms block, the labels finished in it.
fn released_labels(x: &[f32], m: &Model, tmap: &[usize], theta: f32) -> Vec<Vec<Option<usize>>> {
    let mut lv = LiveVowel::new(m);
    x.chunks(1600)
        .map(|blk| {
            let lp = lv.push(m, blk);
            lp.chunks(m.ncls).map(|r| label(r, theta).map(|v| tmap[v])).collect()
        })
        .collect()
}

/// Known labels (frame j centred at 12.5 ms + 10 ms j) released per 100 ms block with the labeller's look-ahead.
fn delayed_labels(n_samples: usize, labels: &[Option<usize>]) -> Vec<Vec<Option<usize>>> {
    let (mut sent, mut out) = (0usize, vec![]);
    for b in 0..n_samples.div_ceil(1600) {
        let end = ((b + 1) * 1600).min(n_samples);
        // frame j is complete once the audio reaches 10 ms (j + 8) + 25 ms, as in `LiveVowel`
        let have = if end < 400 { 0 } else { ((end - 400) / 160 + 1).saturating_sub(8) };
        let to = have.min(labels.len()).max(sent);
        out.push(labels[sent..to].to_vec());
        sent = to;
    }
    out
}

/// The app's live resonance on a stream: (ln of the shown scale or NaN, eligible, native ms) per 100 ms update. `f0` from `app_f0`,
/// `labels` per block.
fn app_run(
    x: &[f32],
    f0: &[(usize, f64)],
    labels: &[Vec<Option<usize>>],
    window_s: f64,
    calibration_ln: f64,
) -> (Vec<f64>, Vec<f64>, Vec<f64>) {
    let mut lr = LiveReso::with_window(window_s, calibration_ln);
    let (mut fi, mut val, mut el, mut cost) = (0usize, vec![], vec![], vec![]);
    let voiced: Vec<f64> = f0
        .iter()
        .enumerate()
        .filter(|(_, (_, f))| *f > F0_CENSOR_HZ)
        .map(|(k, _)| k as f64 * 0.01)
        .collect();
    for (b, blk) in x.chunks(1600).enumerate() {
        let end = b * 1600 + blk.len();
        let mut fr = vec![];
        while fi < f0.len() && f0[fi].0 <= end {
            fr.push(f0[fi].1 as f32);
            fi += 1;
        }
        let t0 = std::time::Instant::now();
        lr.push_audio(blk);
        lr.push_f0(&fr);
        lr.push_labels(&labels[b]);
        let r = lr.update();
        cost.push(t0.elapsed().as_secs_f64() * 1e3);
        val.push(r.scale.map_or(f64::NAN, f64::ln));
        let now = end as f64 / FS as f64;
        let (lo, hi) = (now - DELAY_S - window_s, now - DELAY_S);
        let nv = voiced.iter().filter(|&&t| t > lo && t <= hi).count() as f64 * 0.01;
        el.push(if nv >= window_s / 3.0 { 1.0 } else { 0.0 });
    }
    (val, el, cost)
}

fn app_json(kind: &str, w: f64, r: &(Vec<f64>, Vec<f64>, Vec<f64>)) -> String {
    format!(
        "{{\"kind\":{},\"window_s\":{},\"chunks\":0,\"value\":{},\"eligible\":{},\"cost_ms\":{}}}",
        string(kind),
        num(w),
        arr(&r.0, 4),
        arr(&r.1, 0),
        arr(&r.2, 2)
    )
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (Some(man), Some(cm), Some(lab), Some(out)) = (
        arg(&a, "--manifest"),
        arg(&a, "--cmudict"),
        arg(&a, "--labeller"),
        arg(&a, "--out"),
    ) else {
        eprintln!("usage: vocalotl-livevowel --manifest M.tsv --cmudict D --labeller livevowel.bin --out OUT.jsonl [--threads N] [--gate]");
        std::process::exit(2)
    };
    let n_a: usize = arg(&a, "--n-a").and_then(|v| v.parse().ok()).unwrap_or(4);
    let n_world: usize = arg(&a, "--n-world").and_then(|v| v.parse().ok()).unwrap_or(4);
    let gate = a.iter().any(|x| x == "--gate");
    let thetas: Vec<f32> = if gate { vec![0.5] } else { THETAS.to_vec() };
    let windows: Vec<f64> = if gate { vec![10.0] } else { WINDOWS.to_vec() };
    let app_windows: Vec<f64> = arg(&a, "--windows")
        .map(|v| v.split(',').map(|w| w.parse().expect("--windows")).collect())
        .unwrap_or_default();
    let dict = Arc::new(text::load_cmudict(&std::fs::read(cm).expect("cmudict")));
    let dir = std::path::Path::new(&man)
        .parent()
        .unwrap_or(std::path::Path::new("."))
        .to_path_buf();
    let mut units: Vec<(String, String, Vec<UttIn>)> = vec![];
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
        match units.iter_mut().find(|x| x.0 == f[1]) {
            Some(x) => x.2.push(u),
            None => units.push((f[1].to_string(), sex, vec![u])),
        }
    }
    let threads = arg(&a, "--threads")
        .and_then(|v| v.parse().ok())
        .unwrap_or_else(|| std::thread::available_parallelism().map_or(1, |n| n.get()));
    let model = Arc::new(Model::load(MODEL).expect("embedded aligner model"));
    let labeller = Arc::new(Model::load(&std::fs::read(&lab).expect("labeller")).expect("labeller format"));
    let old = Arc::new(arg(&a, "--labeller-ref").map(|p| Model::load(&std::fs::read(&p).expect("labeller")).expect("labeller format")));
    for m in std::iter::once(&*labeller).chain(old.iter()) {
        assert_eq!(m.norm, 1, "the labeller must be a live (causal) model");
        assert!(m.lookahead() <= 8, "look-ahead over 8 frames");
    }
    let lm = Arc::new(LiveModels::frozen());
    // labeller vowel index -> fuse template index
    let tmap: Arc<Vec<usize>> = Arc::new(
        VOWELS
            .iter()
            .map(|v| lm.models.tmpl.index(&v.to_uppercase()).expect("vowel template"))
            .collect(),
    );
    let units = Arc::new(units);
    let next = Arc::new(AtomicUsize::new(0));
    let (tx, rx) = mpsc::channel::<(usize, String)>();
    let mut hs = vec![];
    for _ in 0..threads.max(1) {
        let (thetas, windows, app_windows, old) = (thetas.clone(), windows.clone(), app_windows.clone(), old.clone());
        let (units, next, tx, model, dict, lm, labeller, tmap) = (
            units.clone(),
            next.clone(),
            tx.clone(),
            model.clone(),
            dict.clone(),
            lm.clone(),
            labeller.clone(),
            tmap.clone(),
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
                if i >= units.len() {
                    break;
                }
                let (unit, sex, uts) = &units[i];
                let (id, var) = unit.split_once('~').unwrap_or((unit.as_str(), ""));
                let outs: Vec<UttOut> = uts.iter().map(|u| process_utt(&model, &dict, u, &cfg)).collect();
                let base = var.is_empty();
                let (a_rng, b_rng, w_rng) = if base {
                    let na = n_a.min(outs.len());
                    (0..na, na..outs.len(), na..(na + n_world).min(outs.len()))
                } else {
                    (0..0, 0..outs.len(), 0..outs.len())
                };
                let sv = |r: std::ops::Range<usize>| saved(&outs[r.clone()], uts.get(r.start), &cfg);
                let (fa, ca) = sv(a_rng.clone());
                let (fb, cb) = sv(b_rng.clone());
                let (fw, cw) = sv(w_rng.clone());
                let mut fields = vec![
                    format!("\"unit\":{}", string(unit)),
                    format!("\"id\":{}", string(id)),
                    format!("\"variant\":{}", string(var)),
                    format!("\"sex\":{}", string(sex)),
                    format!("\"n_utts\":{}", outs.len()),
                    format!("\"n_ok\":{}", outs.iter().filter(|o| o.ok()).count()),
                    format!("\"saved_a\":{},\"crit_a\":{}", num(fa), string(&ca)),
                    format!("\"saved_b\":{},\"crit_b\":{}", num(fb), string(&cb)),
                    format!("\"saved_w\":{},\"crit_w\":{}", num(fw), string(&cw)),
                ];
                let streams: Vec<(&str, std::ops::Range<usize>)> = if base {
                    vec![("b", b_rng.clone()), ("w", w_rng.clone())]
                } else {
                    vec![("w", w_rng.clone())]
                };
                for (name, r) in streams {
                    // stream: gap, utt, gap, utt, ..., gap; the oracle's vowel intervals shifted by each utterance's offset
                    let gap = (UTT_GAP_S * FS as f64) as usize;
                    let mut s: Vec<f32> = vec![0f32; gap];
                    let mut ivs: Vec<(usize, f64, f64)> = vec![];
                    for o in &outs[r.clone()] {
                        if let Some((p, vs)) = o.audio_and_vowels() {
                            let off = s.len() as f64 / FS as f64;
                            for (l, a0, b0) in vs {
                                if let Some(v) = lm.models.tmpl.index(&l) {
                                    ivs.push((v, a0 + off, b0 + off));
                                }
                            }
                            s.extend_from_slice(p);
                            s.extend(std::iter::repeat(0f32).take(gap));
                        }
                    }
                    let oracle = |nfr: usize| -> Vec<Option<usize>> {
                        (0..nfr)
                            .map(|j| {
                                let t = 0.0125 + 0.01 * j as f64;
                                ivs.iter().find(|(_, a0, b0)| t >= *a0 && t < *b0).map(|x| x.0)
                            })
                            .collect()
                    };
                    if !app_windows.is_empty() {
                        let f0 = app_f0(&s);
                        let mut rows = vec![("APP", released_labels(&s, &labeller, &tmap, 0.5))];
                        if let Some(m) = &*old {
                            rows.push(("OLD", released_labels(&s, m, &tmap, 0.5)));
                        }
                        rows.push(("APPOR", delayed_labels(s.len(), &oracle(s.len() / 160))));
                        let mut runs = vec![];
                        for (kind, labs) in &rows {
                            for &w in &app_windows {
                                runs.push(app_json(kind, w, &app_run(&s, &f0, labs, w, 0.0)));
                            }
                        }
                        fields.push(format!(
                            "\"stream_{name}\":{{\"dur_s\":{},\"runs\":[{}]}}",
                            num(s.len() as f64 / FS as f64),
                            runs.join(",")
                        ));
                        continue;
                    }
                    let x: Vec<f64> = s.iter().map(|&v| v as f64).collect();
                    let f0 = vocalotl_dsp::f0::track_f0(&x, FS);
                    let (lp, lcost) = label_stream(&labeller, &s);
                    let nc = labeller.ncls;
                    let nfr = lp.len() / nc;
                    let st = std::time::Instant::now();
                    let mut clock = || st.elapsed().as_secs_f64();
                    let mut runs = vec![];
                    let emit =
                        |kind: &str, w: f64, ch: &[(f64, f64, Option<usize>)], clock: &mut dyn FnMut() -> f64| {
                            let r = run_chunks(
                                &s,
                                FS,
                                &f0,
                                Kind::Labelled,
                                ch,
                                DELAY_S,
                                w,
                                UPDATE_S,
                                w / 3.0,
                                &lm,
                                clock,
                            );
                            let el: Vec<f64> = r.eligible.iter().map(|&b| if b { 1.0 } else { 0.0 }).collect();
                            let ms: Vec<f64> = r.cost_s.iter().map(|c| c * 1e3).collect();
                            format!(
                            "{{\"kind\":{},\"window_s\":{},\"chunks\":{},\"value\":{},\"eligible\":{},\"cost_ms\":{}}}",
                            string(kind),
                            num(w),
                            ch.len(),
                            arr(&r.value, 4),
                            arr(&el, 0),
                            arr(&ms, 2)
                        )
                        };
                    for &th in &thetas {
                        let labels: Vec<Option<usize>> = (0..nfr)
                            .map(|j| label(&lp[j * nc..(j + 1) * nc], th).map(|v| tmap[v]))
                            .collect();
                        let ch = labelled_chunks(&s, FS, &f0, &labels, 0.0125, 0.01);
                        for &w in &windows {
                            runs.push(emit(&format!("LV_{th:.1}"), w, &ch, &mut clock));
                        }
                    }
                    let labels = oracle(nfr);
                    let ch = labelled_chunks(&s, FS, &f0, &labels, 0.0125, 0.01);
                    for &w in &windows {
                        runs.push(emit("OR", w, &ch, &mut clock));
                    }
                    let (w, k) = (vocalotl_dsp::livereso::WINDOW_S, vocalotl_dsp::livereso::CALIBRATION_LN);
                    let labs = released_labels(&s, &labeller, &tmap, 0.5);
                    runs.push(app_json("APP", w, &app_run(&s, &app_f0(&s), &labs, w, k)));
                    fields.push(format!(
                        "\"stream_{name}\":{{\"dur_s\":{},\"labeller_ms\":{},\"runs\":[{}]}}",
                        num(s.len() as f64 / FS as f64),
                        arr(&lcost, 2),
                        runs.join(",")
                    ));
                }
                let _ = tx.send((i, format!("{{{}}}", fields.join(","))));
                eprintln!("{unit} done");
            }
        }));
    }
    drop(tx);
    let mut res: Vec<(usize, String)> = rx.iter().collect();
    for h in hs {
        let _ = h.join();
    }
    res.sort_by_key(|x| x.0);
    let mut f = std::io::BufWriter::new(std::fs::File::create(out).expect("out"));
    for (_, l) in &res {
        writeln!(f, "{l}").unwrap();
    }
    eprintln!("{} units", res.len());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_f0_releases_every_frame_in_order_as_pitch_stream() {
        // a 2 s 150 Hz tone: frames 0..=floor((2 - 0.045) / 0.01) released, each once, in quanta of at least 4 (40 ms), none before
        // the tracker's look-ahead, and voiced in the middle as the whole-stream track
        let x: Vec<f32> = (0..32000)
            .map(|i| 0.3 * (2.0 * std::f32::consts::PI * 150.0 * i as f32 / 16000.0).sin())
            .collect();
        let f = app_f0(&x);
        assert_eq!(f.len(), 196);
        for (k, &(at, _)) in f.iter().enumerate() {
            assert!(
                at as f64 / 16000.0 >= k as f64 * 0.01 + 0.045 - 1e-9,
                "frame {k} released at {at}"
            );
        }
        let whole = track_f0(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS);
        let mid: Vec<usize> = (30..170).collect();
        assert!(mid
            .iter()
            .all(|&k| (f[k].1 - 150.0).abs() < 3.0 && (whole.f0[k] - 150.0).abs() < 3.0));
    }

    #[test]
    fn known_labels_are_released_no_earlier_than_the_labeller_does() {
        let m = Model::load(include_bytes!("../../../align/models/livevowel.bin")).unwrap();
        for n in [16000usize, 16700, 50000] {
            let x: Vec<f32> = (0..n).map(|i| 0.1 * (i as f32 * 0.07).sin()).collect();
            let a: Vec<usize> = released_labels(&x, &m, &[0; 10], 0.5).iter().map(|v| v.len()).collect();
            let b: Vec<usize> = delayed_labels(n, &vec![Some(1); n / 160]).iter().map(|v| v.len()).collect();
            assert_eq!(a, b);
        }
    }

    #[test]
    fn app_f0_matches_the_typescript_pitch_stream_on_the_fixture() {
        // app/tests/fixtures/fixture_app_f0.f32 is written and checked by app/src/lib/livevowel.test.ts (PitchStream, 128-sample blocks)
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../app/tests/fixtures/");
        let w = vocalotl_pipeline::wav::parse(&std::fs::read(format!("{dir}fixture.wav")).unwrap()).unwrap();
        assert_eq!(w.rate, FS);
        let want: Vec<f32> = std::fs::read(format!("{dir}fixture_app_f0.f32"))
            .unwrap()
            .chunks_exact(4)
            .map(|b| f32::from_le_bytes(b.try_into().unwrap()))
            .collect();
        let got: Vec<f32> = app_f0(&w.samples).iter().map(|&(_, f)| f as f32).collect();
        assert_eq!(got.len(), want.len());
        let differ: Vec<usize> = (0..got.len()).filter(|&k| got[k] != want[k]).collect();
        assert!(
            differ.is_empty(),
            "{} frames differ, first {:?}",
            differ.len(),
            differ.first()
        );
    }
}
