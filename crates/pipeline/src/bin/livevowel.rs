//! vocalotl-livevowel: data of the live vowel research, stage B (`docs/research/prereg-live-vowels.md`). Not part of the app.
//! usage: vocalotl-livevowel --manifest M.tsv --cmudict D --labeller livevowel.bin --out OUT.jsonl [--threads N] [--n-a 4] [--n-world 4]
//! Manifest and units as vocalotl-live (`bench/livevowel/fetch.py` = `bench/live/fetch.py` with another speaker list). Per unit one JSON
//! line: the saved-take fuse scale (ln) of A, B and the first n-world utterances of B (or of the copies), and on the stream of B (base) or
//! of the copies (joined with 0.3 s of silence) the live runs of `Kind::Labelled`:
//! - `LV_<theta>`: frame labels from the live vowel labeller (run in 100 ms blocks, as live), a frame is a vowel when its arg-max class is one
//!   of the ten and its posterior is at least theta (0, 0.5, 0.7);
//! - `OR`: oracle labels from the forced alignment of the same audio against its text (non-decisional ceiling).
//!   Windows 3, 6 and 10 s; readings every 0.1 s; a chunk enters 92.5 ms after it ends (the labeller's look-ahead, longer than the F0
//!   tracker's 45 ms). Also the labeller's per-block cost (native, ms per 100 ms block).
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};
use vocalotl_align::cnn::Model;
use vocalotl_align::livevowel::{label, LiveVowel, VOWELS};
use vocalotl_dsp::json::{num, parse, string, Value};
use vocalotl_dsp::live::{labelled_chunks, run_chunks, Kind, LiveModels};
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

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (Some(man), Some(cm), Some(lab), Some(out)) = (
        arg(&a, "--manifest"),
        arg(&a, "--cmudict"),
        arg(&a, "--labeller"),
        arg(&a, "--out"),
    ) else {
        eprintln!("usage: vocalotl-livevowel --manifest M.tsv --cmudict D --labeller livevowel.bin --out OUT.jsonl [--threads N]");
        std::process::exit(2)
    };
    let n_a: usize = arg(&a, "--n-a").and_then(|v| v.parse().ok()).unwrap_or(4);
    let n_world: usize = arg(&a, "--n-world").and_then(|v| v.parse().ok()).unwrap_or(4);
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
    assert_eq!(labeller.norm, 1, "the labeller must be a live (causal) model");
    assert!(labeller.lookahead() <= 8, "look-ahead over 8 frames");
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
                    for th in THETAS {
                        let labels: Vec<Option<usize>> = (0..nfr)
                            .map(|j| label(&lp[j * nc..(j + 1) * nc], th).map(|v| tmap[v]))
                            .collect();
                        let ch = labelled_chunks(&s, FS, &f0, &labels, 0.0125, 0.01);
                        for w in WINDOWS {
                            runs.push(emit(&format!("LV_{th:.1}"), w, &ch, &mut clock));
                        }
                    }
                    let labels: Vec<Option<usize>> = (0..nfr)
                        .map(|j| {
                            let t = 0.0125 + 0.01 * j as f64;
                            ivs.iter().find(|(_, a0, b0)| t >= *a0 && t < *b0).map(|x| x.0)
                        })
                        .collect();
                    let ch = labelled_chunks(&s, FS, &f0, &labels, 0.0125, 0.01);
                    for w in WINDOWS {
                        runs.push(emit("OR", w, &ch, &mut clock));
                    }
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
