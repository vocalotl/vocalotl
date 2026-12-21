//! vocalotl-held: data of the held-/IY/ research (`docs/research/prereg-held-iy.md`). Not part of the app.
//! usage: vocalotl-held --manifest M.tsv --out OUT.jsonl [--threads N]
//! Manifest lines: unit, sex (F|M), part (i_n, i_l, i_h, a_n, u_n: sustained vowel and pitch), wav path relative to the manifest.
//! A unit `ID~variant` holds WORLD copies of the five parts of speaker ID.
//! Per unit, one JSON line:
//! - the reference `ref_au`: the saved-take fuse (frozen models, `analysis::fuse_reading`) over the held /a/ (label AA) and /u/ (UW)
//!   at normal pitch, each cut into tokens of about 0.2 s between 0.1 s after the onset and 0.1 s before the end; and, secondary,
//!   the same over /a/ alone, /u/ alone and over the three held /i/ (IY) (`ref_a`, `ref_u`, `ref_i`);
//! - the live held-vowel candidate (`live::Kind::HeldVowel("IY")`, 1 s window, readings every 0.1 s) on the stream i_n, i_l, i_h
//!   joined with 50 ms of silence (`stream_i`) and, secondary, on i_n alone (`stream_in`).
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};
use vocalotl_dsp::analysis::{fuse_reading, Interval, Request};
use vocalotl_dsp::json::{num, string};
use vocalotl_dsp::live::{run_stream, Kind, LiveModels};

const FS: u32 = 16000;
const VOWEL_GAP_S: f64 = 0.05;
const REF_GAP_S: f64 = 0.3;
const TOKEN_S: f64 = 0.2;
const EDGE_S: f64 = 0.1;
const UPDATE_S: f64 = 0.1;
const WINDOW_S: f64 = 1.0;
const MIN_VOICED_S: f64 = 0.5;
const PARTS: [&str; 5] = ["i_n", "i_l", "i_h", "a_n", "u_n"];

fn arg(a: &[String], k: &str) -> Option<String> {
    a.iter().position(|x| x == k).and_then(|i| a.get(i + 1).cloned())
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

fn join(parts: &[&[f32]], gap_s: f64) -> Vec<f32> {
    let gap = (gap_s * FS as f64) as usize;
    let mut v = vec![0f32; gap];
    for p in parts {
        v.extend_from_slice(p);
        v.extend(std::iter::repeat(0f32).take(gap));
    }
    v
}

/// Tokens of about TOKEN_S tiling [EDGE_S, dur - EDGE_S] of a held vowel starting at `t0` in a joined stream.
fn tiles(label: &str, t0: f64, dur: f64, out: &mut Vec<Interval>) {
    let len = dur - 2.0 * EDGE_S;
    if len < 0.08 {
        return;
    }
    let k = (len / TOKEN_S).round().max(1.0) as usize;
    let p = len / k as f64;
    for j in 0..k {
        let s = t0 + EDGE_S + j as f64 * p;
        out.push(Interval {
            label: label.into(),
            start: s,
            end: s + p,
        });
    }
}

/// ln of the fuse reading over the listed held vowels (label, pcm), joined with REF_GAP_S of silence; NaN when not computable.
fn reference(vowels: &[(&str, &[f32])]) -> (f64, usize) {
    if vowels.is_empty() {
        return (f64::NAN, 0);
    }
    let gap = (REF_GAP_S * FS as f64) as usize;
    let mut pcm = vec![0f32; gap];
    let mut ivs = vec![];
    for (l, p) in vowels {
        let t0 = pcm.len() as f64 / FS as f64;
        tiles(l, t0, p.len() as f64 / FS as f64, &mut ivs);
        pcm.extend_from_slice(p);
        pcm.extend(std::iter::repeat(0f32).take(gap));
    }
    let n = ivs.len();
    let req = Request {
        intervals: ivs,
        seed: 1,
        scale_method: 2,
        ..Request::default()
    };
    match fuse_reading(&pcm, FS, &req) {
        Some((r, _, _)) => (r.fuse, r.n_tokens),
        None => (f64::NAN, n),
    }
}

fn live_run(stream: &[f32], lm: &LiveModels) -> String {
    let x: Vec<f64> = stream.iter().map(|&v| v as f64).collect();
    let f0 = vocalotl_dsp::f0::track_f0(&x, FS);
    let st = std::time::Instant::now();
    let mut clock = || st.elapsed().as_secs_f64();
    let r = run_stream(
        stream,
        FS,
        &f0,
        Kind::HeldVowel("IY"),
        WINDOW_S,
        UPDATE_S,
        MIN_VOICED_S,
        lm,
        &mut clock,
    );
    let el: Vec<f64> = r.eligible.iter().map(|&b| if b { 1.0 } else { 0.0 }).collect();
    let ms: Vec<f64> = r.cost_s.iter().map(|c| c * 1e3).collect();
    format!(
        "{{\"dur_s\":{},\"value\":{},\"eligible\":{},\"cost_ms\":{}}}",
        num(stream.len() as f64 / FS as f64),
        arr(&r.value, 4),
        arr(&el, 0),
        arr(&ms, 2)
    )
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (Some(man), Some(out)) = (arg(&a, "--manifest"), arg(&a, "--out")) else {
        eprintln!("usage: vocalotl-held --manifest M.tsv --out OUT.jsonl [--threads N]");
        std::process::exit(2)
    };
    let dir = std::path::Path::new(&man)
        .parent()
        .unwrap_or(std::path::Path::new("."))
        .to_path_buf();
    // (unit, sex, [(part, path)])
    let mut units: Vec<(String, String, Vec<(String, std::path::PathBuf)>)> = vec![];
    for l in std::fs::read_to_string(&man)
        .expect("manifest")
        .lines()
        .filter(|l| !l.trim().is_empty() && !l.starts_with('#'))
    {
        let f: Vec<&str> = l.split('\t').collect();
        if f.len() < 4 {
            continue;
        }
        let p = (f[2].to_string(), dir.join(f[3]));
        match units.iter_mut().find(|x| x.0 == f[0]) {
            Some(x) => x.2.push(p),
            None => units.push((f[0].to_string(), f[1].to_string(), vec![p])),
        }
    }
    let threads = arg(&a, "--threads")
        .and_then(|v| v.parse().ok())
        .unwrap_or_else(|| std::thread::available_parallelism().map_or(1, |n| n.get()));
    let lm = Arc::new(LiveModels::frozen());
    let units = Arc::new(units);
    let next = Arc::new(AtomicUsize::new(0));
    let (tx, rx) = mpsc::channel::<(usize, String)>();
    let mut hs = vec![];
    for _ in 0..threads.max(1) {
        let (units, next, tx, lm) = (units.clone(), next.clone(), tx.clone(), lm.clone());
        hs.push(std::thread::spawn(move || loop {
            let i = next.fetch_add(1, Ordering::SeqCst);
            if i >= units.len() {
                break;
            }
            let (unit, sex, parts) = &units[i];
            let (id, var) = unit.split_once('~').unwrap_or((unit.as_str(), ""));
            let mut pcm: std::collections::HashMap<&str, Vec<f32>> = Default::default();
            for (p, path) in parts {
                let Some(k) = PARTS.iter().find(|&&x| x == p) else {
                    continue;
                };
                match std::fs::read(path)
                    .map_err(|e| e.to_string())
                    .and_then(|b| vocalotl_pipeline::wav::parse(&b))
                {
                    Ok(w) if w.rate == FS => {
                        pcm.insert(k, w.samples);
                    }
                    Ok(w) => eprintln!("{unit} {p}: rate {} (need {FS})", w.rate),
                    Err(e) => eprintln!("{unit} {p}: {e}"),
                }
            }
            let get = |k: &str| pcm.get(k).map(|v| v.as_slice());
            let mut fields = vec![
                format!("\"unit\":{}", string(unit)),
                format!("\"id\":{}", string(id)),
                format!("\"variant\":{}", string(var)),
                format!("\"sex\":{}", string(sex)),
            ];
            let durs: Vec<String> = PARTS
                .iter()
                .map(|k| {
                    format!(
                        "{}:{}",
                        string(k),
                        num(get(k).map_or(f64::NAN, |v| v.len() as f64 / FS as f64))
                    )
                })
                .collect();
            fields.push(format!("\"dur_s\":{{{}}}", durs.join(",")));
            let refs: [(&str, Vec<(&str, &str)>); 4] = [
                ("ref_au", vec![("AA", "a_n"), ("UW", "u_n")]),
                ("ref_a", vec![("AA", "a_n")]),
                ("ref_u", vec![("UW", "u_n")]),
                ("ref_i", vec![("IY", "i_n"), ("IY", "i_l"), ("IY", "i_h")]),
            ];
            for (name, vs) in refs.iter() {
                let have: Vec<(&str, &[f32])> = vs.iter().filter_map(|(l, k)| get(k).map(|p| (*l, p))).collect();
                let (v, n) = if have.len() == vs.len() {
                    reference(&have)
                } else {
                    (f64::NAN, 0)
                };
                fields.push(format!("\"{name}\":{},\"{name}_tokens\":{n}", num(v)));
            }
            let is: Vec<&[f32]> = ["i_n", "i_l", "i_h"].iter().filter_map(|k| get(k)).collect();
            if is.len() == 3 {
                fields.push(format!("\"stream_i\":{}", live_run(&join(&is, VOWEL_GAP_S), &lm)));
            }
            if let Some(p) = get("i_n") {
                fields.push(format!("\"stream_in\":{}", live_run(&join(&[p], VOWEL_GAP_S), &lm)));
            }
            let _ = tx.send((i, format!("{{{}}}", fields.join(","))));
            eprintln!("{unit} done");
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
