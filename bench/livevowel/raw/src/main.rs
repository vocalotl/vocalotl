//! vocalotl-resoraw: one resonance value per vowel the shipped labeller finds (exploratory, `docs/research/live-resonance-raw.md`).
//! usage: vocalotl-resoraw --manifest M.tsv --cmudict D --labeller livevowel.bin --out OUT.jsonl [--threads N] [--n-a 0]
//! Manifest: corpus, unit, utterance, wav, text ("-" = no text: nothing is aligned; "=IY" = one held IY), meta (`sex=F`). The utterances of a unit are joined
//! with 0.3 s of silence, as `vocalotl-livevowel`; F0 as the app's `PitchStream` releases it, labels as the labeller releases them
//! (100 ms blocks, posterior at least 0.5). The first `--n-a` utterances of a unit without `~` are left out of the stream.
//! One JSON line per unit: `saved` (ln of the saved-take scale of the same utterances), `dur_s`, `voiced_s`, `utts` (start of
//! each utterance in the stream), and rows of dots
//!   [start, end, on screen, label, true vowel, share of frames that are it, posterior, F0, value, formant half, harmonic half, frames]
//! (times in s; labels index AA AE AH AO EH ER IH IY UH UW, -1 = no vowel of the ten; values ln) in these cuttings:
//! - `closed`: one dot per vowel, once it has ended (how `livereso.rs` measures today);
//! - `open`: one dot per 150 ms from the vowel's start, while it still sounds;
//! - `oracle`: as `closed`, with the labels of the forced alignment (or the held vowel); `oracle_open`: the same as `open`.
//! The value is that of `Kind::Labelled` (half formants against the vowel's norm, half harmonics against its template), so it is already
//! corrected for the labelled vowel; no calibration.
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{mpsc, Arc};
use vocalotl_align::cnn::Model;
use vocalotl_align::livevowel::{groups, label, LiveVowel, VOWELS};
use vocalotl_dsp::f0::{track_f0, F0Track, F0_CENSOR_HZ};
use vocalotl_dsp::formants::Tracker;
use vocalotl_dsp::hstw::HarmonicScratch;
use vocalotl_dsp::json::{num, parse, string, Value};
use vocalotl_dsp::live::{chunk_token, fit_curve, grid_len, hstw_curve, labelled_chunks, LiveModels};
use vocalotl_dsp::m3b::m0avg;
use vocalotl_dsp::tokens::Token;
use vocalotl_pipeline::process::{process_speaker, process_utt, Config, UttIn};
use vocalotl_pipeline::text;

static ALIGNER: &[u8] = include_bytes!("../../../../crates/align/models/align.bin");
const FS: u32 = 16000;
const HOP: f64 = 0.01;
const LAB_T0: f64 = 0.0125;
const BLOCK: usize = 1600;
const GAP_S: f64 = 0.3;
const THETA: f32 = 0.5;
const PIECE_S: f64 = 0.15;
const MIN_S: f64 = 0.05;

fn arg(a: &[String], k: &str) -> Option<String> {
    a.iter().position(|x| x == k).and_then(|i| a.get(i + 1).cloned())
}

/// F0 frames as the app's `PitchStream` releases them (copy of `vocalotl-livevowel` `app_f0`): (samples arrived at release, Hz).
fn app_f0(x: &[f32]) -> Vec<(usize, f64)> {
    let rate = FS as f64;
    let (mut next, mut total, mut out) = (0usize, 0usize, vec![]);
    for q in x.chunks(128) {
        total += q.len();
        let k_max = ((total as f64 / rate - 0.045) / HOP).floor() as i64;
        if k_max - next as i64 + 1 < 4 {
            continue;
        }
        let k0 = next.saturating_sub(25);
        let s0 = (k0 as f64 * HOP * rate).round() as usize;
        let win: Vec<f64> = x[s0..total].iter().map(|&v| v as f64).collect();
        let t = track_f0(&win, FS);
        for k in next..=k_max as usize {
            out.push((total, t.f0.get(k - k0).copied().unwrap_or(0.0) as f32 as f64));
        }
        next = k_max as usize + 1;
    }
    out
}

/// Labeller output per 10 ms frame: (label or None, its posterior, 100 ms block that released it).
fn labels_of(x: &[f32], m: &Model) -> Vec<(Option<usize>, f32, usize)> {
    let mut lv = LiveVowel::new(m);
    let mut out = vec![];
    for (b, blk) in x.chunks(BLOCK).enumerate() {
        for r in lv.push(m, blk).chunks(m.ncls) {
            let l = label(r, THETA);
            out.push((l, l.map_or(0.0, |v| groups(r)[v]), b));
        }
    }
    out
}

/// Pieces of `PIECE_S` from the start of a run (the last one shorter, dropped under `MIN_S`).
fn open_pieces(a: f64, b: f64) -> Vec<(f64, f64)> {
    let (mut out, mut t) = (vec![], a);
    while b - t >= MIN_S - 1e-9 {
        let e = if b - t < PIECE_S + 1e-9 { b } else { t + PIECE_S };
        out.push((t, e));
        t = e;
    }
    out
}

/// The labelled chunks of a stream joined into runs: (start, end, vowel, its chunks).
type Run = (f64, f64, usize, Vec<(f64, f64)>);
fn runs_of(ch: &[(f64, f64, Option<usize>)]) -> Vec<Run> {
    let mut out: Vec<Run> = vec![];
    for &(a, b, v) in ch {
        let v = v.expect("labelled");
        match out.last_mut() {
            Some(r) if r.2 == v && (r.1 - a).abs() < 1e-9 => {
                r.1 = b;
                r.3.push((a, b));
            }
            _ => out.push((a, b, v, vec![(a, b)])),
        }
    }
    out
}

struct Meter<'a> {
    x: &'a [f64],
    f0: &'a F0Track,
    lm: &'a LiveModels,
    tr: Tracker,
    hs: HarmonicScratch,
}

impl Meter<'_> {
    /// (value, formant half, harmonic half, harmonic frames, median F0) of one vowel given as pieces; None with nothing to measure.
    fn value(&mut self, pieces: &[(f64, f64)], v: usize) -> Option<(f64, f64, f64, usize, f64)> {
        let tm = &self.lm.models.tmpl;
        let mut toks: Vec<Token> = vec![];
        let (mut curve, mut nf) = (vec![0.0; grid_len()], 0);
        for &p in pieces {
            let Some(t) = chunk_token(self.x, FS, self.f0, p, &tm.names[v], true, &mut self.tr, &mut self.hs) else {
                continue;
            };
            let (c, n) = hstw_curve(&t, tm, Some(v));
            curve.iter_mut().zip(&c).for_each(|(a, b)| *a += b);
            nf += n;
            toks.push(t);
        }
        if toks.is_empty() || nf == 0 {
            return None;
        }
        let hs = fit_curve(&curve, nf);
        // m0avg asks for three tokens; one vowel is one to a few, so they are repeated (the Huber pool of their frames is the same)
        let refs: Vec<&Token> = toks.iter().cycle().take(toks.len() * 3usize.div_ceil(toks.len())).collect();
        let m0 = m0avg(&refs, &self.lm.models.norms, None).map_or(f64::NAN, |e| e.log_s);
        let val = if m0.is_finite() { 0.5 * m0 + 0.5 * hs } else { hs };
        let mut f: Vec<f64> = toks.iter().map(|t| t.f0 as f64).collect();
        Some((val, m0, hs, nf, vocalotl_dsp::scale::median(&mut f)))
    }
}

fn round(v: f64, d: usize) -> String {
    if v.is_finite() {
        format!("{v:.d$}")
    } else {
        "null".into()
    }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (Some(man), Some(cm), Some(lab), Some(out)) =
        (arg(&a, "--manifest"), arg(&a, "--cmudict"), arg(&a, "--labeller"), arg(&a, "--out"))
    else {
        eprintln!("usage: vocalotl-resoraw --manifest M.tsv --cmudict D --labeller livevowel.bin --out OUT.jsonl [--threads N] [--n-a N]");
        std::process::exit(2)
    };
    let n_a: usize = arg(&a, "--n-a").and_then(|v| v.parse().ok()).unwrap_or(0);
    let threads: usize = arg(&a, "--threads").and_then(|v| v.parse().ok()).unwrap_or(4);
    let dir = std::path::Path::new(&man).parent().unwrap_or(std::path::Path::new(".")).to_path_buf();
    let mut units: Vec<(String, String, Vec<UttIn>)> = vec![];
    for l in std::fs::read_to_string(&man).expect("manifest").lines().filter(|l| !l.trim().is_empty()) {
        let f: Vec<&str> = l.split('\t').collect();
        let sex = f.get(5).and_then(|m| m.split(';').find_map(|k| k.strip_prefix("sex="))).unwrap_or("?").to_string();
        let u = UttIn { corpus: f[0].into(), speaker: f[1].into(), utt: f[2].into(), wav: dir.join(f[3]), text: f[4].into(), meta: vec![] };
        match units.iter_mut().find(|x| x.0 == f[1]) {
            Some(x) => x.2.push(u),
            None => units.push((f[1].to_string(), sex, vec![u])),
        }
    }
    let dict = Arc::new(text::load_cmudict(&std::fs::read(cm).expect("cmudict")));
    let aligner = Arc::new(Model::load(ALIGNER).expect("aligner"));
    let labeller = Arc::new(Model::load(&std::fs::read(lab).expect("labeller")).expect("labeller format"));
    let lm = Arc::new(LiveModels::frozen());
    for (i, v) in VOWELS.iter().enumerate() {
        assert_eq!(lm.models.tmpl.index(&v.to_uppercase()), Some(i), "vowel order");
    }
    let (units, next) = (Arc::new(units), Arc::new(AtomicUsize::new(0)));
    let (tx, rx) = mpsc::channel::<(usize, String)>();
    let hs: Vec<_> = (0..threads.max(1))
        .map(|_| {
            let (units, next, tx) = (units.clone(), next.clone(), tx.clone());
            let (dict, aligner, labeller, lm) = (dict.clone(), aligner.clone(), labeller.clone(), lm.clone());
            std::thread::spawn(move || loop {
                let i = next.fetch_add(1, Ordering::SeqCst);
                let Some((unit, sex, uts)) = units.get(i) else { break };
                let uts = if unit.contains('~') { &uts[..] } else { &uts[n_a.min(uts.len())..] };
                let _ = tx.send((i, run_unit(unit, sex, uts, &dict, &aligner, &labeller, &lm)));
            })
        })
        .collect();
    drop(tx);
    let mut res: Vec<(usize, String)> = rx.iter().collect();
    for h in hs {
        h.join().expect("a unit failed");
    }
    res.sort_by_key(|r| r.0);
    let mut f = std::io::BufWriter::new(std::fs::File::create(out).expect("out"));
    for (_, l) in &res {
        writeln!(f, "{l}").expect("write");
    }
    eprintln!("{} units", res.len());
}

fn run_unit(unit: &str, sex: &str, uts: &[UttIn], dict: &text::Dict, aligner: &Model, labeller: &Model, lm: &LiveModels) -> String {
    let cfg = Config { n_boot: 100, seed: 1, synth: None, scale_method: 2, f0_track: false, weight_frames: false };
    let gap = vec![0f32; (GAP_S * FS as f64) as usize];
    let mut s = gap.clone();
    let (mut ivs, mut starts, mut outs) = (vec![], vec![], vec![]);
    for u in uts {
        let off = s.len() as f64 / FS as f64;
        if u.text == "-" || u.text.starts_with('=') {
            let w = vocalotl_pipeline::wav::parse(&std::fs::read(&u.wav).expect("wav")).expect("wav format");
            assert_eq!(w.rate, FS);
            starts.push(off);
            if let Some(v) = u.text.strip_prefix('=') {
                ivs.push((lm.models.tmpl.index(v).expect("vowel"), off, off + w.samples.len() as f64 / FS as f64));
            }
            s.extend_from_slice(&w.samples);
            s.extend_from_slice(&gap);
            continue;
        }
        let o = process_utt(aligner, dict, u, &cfg);
        if let Some((p, vs)) = o.audio_and_vowels() {
            starts.push(off);
            ivs.extend(vs.iter().filter_map(|(l, a, b)| lm.models.tmpl.index(l).map(|v| (v, a + off, b + off))));
            s.extend_from_slice(p);
            s.extend_from_slice(&gap);
        }
        outs.push(o);
    }
    let saved = uts
        .first()
        .filter(|_| !outs.is_empty())
        .and_then(|u| parse(&process_speaker(u, &outs, &cfg)).ok())
        .and_then(|v| v.get("cues").and_then(|c| c.get("scale")).and_then(Value::as_f64))
        .map_or(f64::NAN, f64::ln);
    let rel = app_f0(&s);
    let f0 = F0Track { hop: HOP, voiced_prob: vec![1.0; rel.len()], f0: rel.iter().map(|r| r.1).collect() };
    let labs = labels_of(&s, labeller);
    let x: Vec<f64> = s.iter().map(|&v| v as f64).collect();
    let truth: Vec<i32> = (0..rel.len())
        .map(|k| ivs.iter().find(|(_, a, b)| k as f64 * HOP >= *a && (k as f64 * HOP) < *b).map_or(-1, |v| v.0 as i32))
        .collect();
    // the 100 ms block at whose end F0 frame k and the label it takes are both known
    let known = |k: usize| -> usize {
        let j = ((k as f64 * HOP - LAB_T0) / HOP).round().max(0.0) as usize;
        let last = s.len().div_ceil(BLOCK) - 1;
        let f = rel.get(k).map_or(last, |r| (r.0 - 1) / BLOCK);
        f.max(labs.get(j).map_or(last, |l| l.2))
    };
    let mut m = Meter { x: &x, f0: &f0, lm, tr: Tracker::default(), hs: HarmonicScratch::default() };
    let mut dot = |pieces: &[(f64, f64)], v: usize, closed: bool| -> Option<String> {
        let (a, b) = (pieces[0].0, pieces[pieces.len() - 1].1);
        let (val, m0, hs, nf, hz) = m.value(pieces, v)?;
        let (ka, kb) = ((a / HOP).round() as usize, ((b / HOP).round() as usize).min(truth.len()).max(1));
        // a closed run is known to have ended with the frame after it; a piece with its last frame
        let seen = (known(if closed { kb } else { kb - 1 }) + 1) as f64 * 0.1;
        let n = (kb - ka).max(1) as f64;
        let (mut best, mut cnt) = (-1, 0);
        for c in -1..10 {
            let q = truth[ka.min(kb)..kb].iter().filter(|&&t| t == c).count();
            if q > cnt {
                (best, cnt) = (c, q);
            }
        }
        let post: f64 = (ka..kb).map(|k| labs.get(k.saturating_sub(1)).map_or(0.0, |l| l.1 as f64)).sum::<f64>() / n;
        Some(format!(
            "[{a:.3},{b:.3},{seen:.1},{v},{best},{:.2},{post:.2},{},{},{},{},{nf}]",
            cnt as f64 / n,
            round(hz, 1),
            round(val, 4),
            round(m0, 4),
            round(hs, 4)
        ))
    };
    let live: Vec<Option<usize>> = labs.iter().map(|l| l.0).collect();
    let orc: Vec<Option<usize>> = (0..labs.len())
        .map(|j| ivs.iter().find(|(_, a, b)| LAB_T0 + HOP * j as f64 >= *a && LAB_T0 + HOP * (j as f64) < *b).map(|v| v.0))
        .collect();
    let runs = runs_of(&labelled_chunks(&s, FS, &f0, &live, LAB_T0, HOP));
    let closed: Vec<String> = runs.iter().filter_map(|r| dot(&r.3, r.2, true)).collect();
    let mut pieces = |runs: &[Run]| -> Vec<String> {
        let ps = runs.iter().flat_map(|r| open_pieces(r.0, r.1).into_iter().map(|p| (p, r.2)));
        ps.filter_map(|(p, v)| dot(&[p], v, false)).collect()
    };
    let known_runs = runs_of(&labelled_chunks(&s, FS, &f0, &orc, LAB_T0, HOP));
    let (open, oracle_open) = (pieces(&runs), pieces(&known_runs));
    let oracle: Vec<String> = known_runs.iter().filter_map(|r| dot(&r.3, r.2, true)).collect();
    let voiced = rel.iter().filter(|r| r.1 > F0_CENSOR_HZ).count() as f64 * HOP;
    let (id, var) = unit.split_once('~').unwrap_or((unit, ""));
    format!(
        "{{\"id\":{},\"variant\":{},\"sex\":{},\"saved\":{},\"dur_s\":{},\"voiced_s\":{},\"utts\":[{}],\"closed\":[{}],\"open\":[{}],\"oracle\":[{}],\"oracle_open\":[{}]}}",
        string(id),
        string(var),
        string(sex),
        num(saved),
        num(s.len() as f64 / FS as f64),
        num(voiced),
        starts.iter().map(|t| format!("{t:.2}")).collect::<Vec<_>>().join(","),
        closed.join(","),
        open.join(","),
        oracle.join(","),
        oracle_open.join(",")
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pieces_start_at_the_run_and_drop_a_short_tail() {
        let p = open_pieces(1.0, 1.33);
        assert_eq!(p.len(), 2);
        assert!((p[0].1 - 1.15).abs() < 1e-9 && (p[1].1 - 1.30).abs() < 1e-9);
        assert!(open_pieces(0.0, 0.04).is_empty());
        assert_eq!(open_pieces(0.0, 0.15).len(), 1);
    }

    #[test]
    fn chunks_of_one_vowel_become_one_run() {
        let r = runs_of(&[(0.0, 0.1, Some(1)), (0.1, 0.2, Some(1)), (0.2, 0.3, Some(2)), (0.5, 0.6, Some(2))]);
        assert_eq!(r.iter().map(|r| (r.2, r.3.len())).collect::<Vec<_>>(), [(1, 2), (2, 1), (2, 1)]);
    }

    #[test]
    fn the_synthetic_fixture_gives_dots_around_its_saved_take() {
        let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../");
        let u = UttIn {
            corpus: "fixture".into(),
            speaker: "fixture".into(),
            utt: "0".into(),
            wav: format!("{root}app/tests/fixtures/fixture.wav").into(),
            text: "-".into(),
            meta: vec![],
        };
        let lab = Model::load(&std::fs::read(format!("{root}crates/align/models/livevowel.bin")).unwrap()).unwrap();
        let j = run_unit("fixture", "F", &[u], &text::load_cmudict(b""), &Model::load(ALIGNER).unwrap(), &lab, &LiveModels::frozen());
        let v = parse(&j).expect("valid JSON");
        let Some(Value::Arr(c)) = v.get("closed") else { panic!("no dots") };
        assert!(c.len() > 40, "{} dots", c.len());
        for d in c {
            let Value::Arr(d) = d else { panic!() };
            let g = |i: usize| d[i].as_f64().unwrap();
            assert!(g(2) >= g(1) && g(2) - g(1) < 0.35, "on screen {} after a vowel ending {}", g(2), g(1));
        }
    }
}
