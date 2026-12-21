//! vocalotl-livevq: data of the live weight and breathiness research (`docs/research/prereg-live-vq.md`). Not part of the app.
//! usage: vocalotl-livevq --manifest M.tsv --cmudict D --out OUT.jsonl [--threads N] [--n-a 4] [--n-world 4]
//! Manifest as for vocalotl-cues (meta `sex=F|M`). A speaker's first `n-a` utterances in manifest order are take A (the saved take
//! of an earlier check-in), the rest take B (the live session). A unit `ID~variant` holds WORLD copies of the first `n-world`
//! utterances of B. One work item per speaker (its base unit and its copies), one JSON line per unit:
//! - the saved-take weight and breathiness (pipeline `process_speaker`, as the app) of A, B and the first n-world utterances of B
//!   (base unit) or of the copies (variant unit);
//! - the live candidates (`vocalotl_dsp::livevq`) on the stream of B (base) or of the copies (variant), utterances joined with 0.3 s
//!   of silence, readings every 0.1 s for windows of 1, 3 and 6 s. W1 and W1n use the formant ceiling of the speaker's take A.
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};
use vocalotl_align::cnn::Model;
use vocalotl_dsp::json::{num, parse, string, Value};
use vocalotl_dsp::livevq::{candidates, run_stream};
use vocalotl_pipeline::process::{process_speaker, process_utt, Config, UttIn, UttOut};
use vocalotl_pipeline::text;

static MODEL: &[u8] = include_bytes!("../../../align/models/align.bin");
const FS: u32 = 16000;
const UTT_GAP_S: f64 = 0.3;
const UPDATE_S: f64 = 0.1;
const WINDOWS: [f64; 3] = [1.0, 3.0, 6.0];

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

fn runs(stream: &[f32], ceiling: f64) -> Vec<String> {
    let x: Vec<f64> = stream.iter().map(|&v| v as f64).collect();
    let f0 = vocalotl_dsp::f0::track_f0(&x, FS);
    let st = std::time::Instant::now();
    let mut clock = || st.elapsed().as_secs_f64();
    candidates(ceiling)
        .into_iter()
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
                string(name),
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
            "usage: vocalotl-livevq --manifest M.tsv --cmudict D --out OUT.jsonl [--threads N] [--n-a 4] [--n-world 4]"
        );
        std::process::exit(2)
    };
    let n_a: usize = arg(&a, "--n-a").and_then(|v| v.parse().ok()).unwrap_or(4);
    let n_world: usize = arg(&a, "--n-world").and_then(|v| v.parse().ok()).unwrap_or(4);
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
        let (speakers, next, tx, model, dict) =
            (speakers.clone(), next.clone(), tx.clone(), model.clone(), dict.clone());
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
                    let rs = runs(&s, ceiling);
                    let line = format!(
                        "{{\"unit\":{},\"id\":{},\"variant\":{},\"sex\":{},\"n_utts\":{},\"n_ok\":{},\"ceiling_a\":{},\"saved_a\":{},\"saved_b\":{},\"saved_w\":{},\"stream_{name}\":{{\"dur_s\":{},\"runs\":[{}]}}}}",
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
                        rs.join(",")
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
