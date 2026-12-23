//! vocalotl-wholevowel: the resonance value of given vowel intervals under each of the ten vowels
//! (`docs/research/prereg-live-vowels-3.md`). Whoever finds the intervals (a labeller, the forced alignment) is outside.
//! usage: vocalotl-wholevowel LIST.tsv [--threads N] [--min-piece 0.05]
//!        vocalotl-wholevowel LIST.tsv --recorded CMUDICT [--threads N]
//! With --recorded: per line `utterance.wav<TAB>text<TAB>out.f32`; out: the vowels the recorded path (known text, `process_utt`) finds, rows of
//! (start, end, vowel index).
//!        vocalotl-wholevowel LIST.tsv --follow CMUDICT --prior MODEL.bin [--lag 30] [--threads N]
//!        vocalotl-wholevowel LIST.tsv --segments MODEL.bin [--lag 20] [--kappa 1] [--lm 1] [--alpha 0.5] [--threads N]
//! With --segments: per line `posteriors.lp<TAB>out.f32`: the shipped search and its vowels
//! as they are measured (`vowelseg::VowelStream`), rows of (first frame, end frame, class, first frame of
//! the held vowel it belongs to or -1).
//! With --follow: per line `posteriors.lp<TAB>sentence|sentence|...<TAB>out.f32`: the known text followed live over a labeller's posteriors (the
//! passage tracker's graph with skips, repeats, jumps between sentences and garbage), each frame decided `--lag` frames later; rows of
//! (first frame, end frame, phone class; -2 = speech that is not the text). Words missing from the dictionary are left to garbage.
//! LIST.tsv: per line `audio.f32<TAB>intervals.f32<TAB>out.f32[<TAB>f0.f32]`; audio 16 kHz mono; intervals rows of (start, end) in s; `f0.f32` is
//! read when it exists and written otherwise (F0 frames as the app's `PitchStream` releases them, 10 ms, frame k centred at 10 ms k).
//! Out: per interval `COLS` f32: frames, voiced frames, frames voiced and within 25 dB of the recent level, analysed harmonic frames, median F0,
//! then for the vowels AA AE AH AO EH ER IH IY UH UW the formant half and the harmonic half (ln, NaN = none).
//! The value of an interval under a vowel is 1/2 formant + 1/2 harmonic (the harmonic half alone without formants), as `Kind::Labelled` of
//! `crates/dsp/src/live.rs` on that interval's pieces: runs of voiced, loud frames cut to at most 0.15 s, runs under `--min-piece` dropped.
use std::sync::atomic::{AtomicUsize, Ordering};
use vocalotl_align::decode::{self, Online};
use vocalotl_align::live::{live_params, LagRing};
use vocalotl_align::livevowel::VOWEL_IDS;
use vocalotl_align::vowelseg::{SegParams, VowelStream};
use vocalotl_dsp::f0::{track_f0, F0Track, F0_CENSOR_HZ};
use vocalotl_dsp::formants::Tracker;
use vocalotl_dsp::hstw::HarmonicScratch;
use vocalotl_dsp::live::{chunk_token, fit_curve, grid_len, hstw_curve, voiced_runs_mask, LiveModels, CHUNK_MAX_S, LEVEL_DROP_DB};
use vocalotl_dsp::m3b::m0avg;
use vocalotl_dsp::tokens::Token;
use vocalotl_pipeline::process::{process_utt, Config, UttIn};

static ALIGNER: &[u8] = include_bytes!("../../../../crates/align/models/align.bin");
const VOWELS: [&str; 10] = ["AA", "AE", "AH", "AO", "EH", "ER", "IH", "IY", "UH", "UW"];

const FS: u32 = 16000;
const HOP: f64 = 0.01;
const COLS: usize = 5 + 20;

fn read_f32(p: &str) -> Vec<f32> {
    let b = std::fs::read(p).unwrap_or_else(|e| panic!("read: {e}"));
    b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()
}

fn write_f32(p: &str, v: &[f32]) {
    let b: Vec<u8> = v.iter().flat_map(|x| x.to_le_bytes()).collect();
    std::fs::write(p, b).unwrap_or_else(|e| panic!("write: {e}"));
}

/// F0 frames as the app's `PitchStream` releases them (as `vocalotl-livevowel` `app_f0`), Hz, 0 = unvoiced.
fn app_f0(x: &[f32]) -> Vec<f32> {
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
        out.extend((next..=k_max as usize).map(|k| t.f0.get(k - k0).copied().unwrap_or(0.0) as f32));
        next = k_max as usize + 1;
    }
    out
}

/// Pieces of the voiced, loud frames `ok` inside frames `a..b`.
fn pieces(ok: &[bool], a: usize, b: usize, min_piece: f64) -> Vec<(f64, f64)> {
    let mut out = vec![];
    let mut i = a;
    while i < b {
        if !ok[i] {
            i += 1;
            continue;
        }
        let s = i;
        while i < b && ok[i] {
            i += 1;
        }
        let (t0, t1) = ((s as f64 * HOP - HOP / 2.0).max(0.0), (i - 1) as f64 * HOP + HOP / 2.0);
        let k = ((t1 - t0) / CHUNK_MAX_S).ceil().max(1.0);
        let p = (t1 - t0) / k;
        if p >= min_piece - 1e-9 {
            out.extend((0..k as usize).map(|j| (t0 + j as f64 * p, t0 + (j + 1) as f64 * p)));
        }
    }
    out
}

fn measure(x: &[f32], f0: Vec<f32>, iv: &[f32], min_piece: f64, lm: &LiveModels) -> Vec<f32> {
    let n = f0.len();
    let f0 = F0Track { hop: HOP, voiced_prob: vec![1.0; n], f0: f0.iter().map(|&v| v as f64).collect() };
    let mut ok = vec![false; n];
    for (a, b) in voiced_runs_mask(x, FS, &f0, LEVEL_DROP_DB, Some(&vec![true; n])) {
        ok[a..b].fill(true);
    }
    let x64: Vec<f64> = x.iter().map(|&v| v as f64).collect();
    let (mut tr, mut hs) = (Tracker::default(), HarmonicScratch::default());
    let tm = &lm.models.tmpl;
    let mut out = Vec::with_capacity(iv.len() / 2 * COLS);
    for r in iv.chunks_exact(2) {
        // the F0 frames whose centres lie in [start, end)
        let f = |t: f32| (((t as f64 - 1e-6) / HOP).ceil().max(0.0) as usize).min(n);
        let (a, b) = (f(r[0]), f(r[1]));
        let mut toks: Vec<Token> = vec![];
        let mut row = vec![f32::NAN; COLS];
        row[0] = (b.max(a) - a) as f32;
        row[1] = (a..b).filter(|&k| f0.f0[k] > F0_CENSOR_HZ).count() as f32;
        row[2] = (a..b).filter(|&k| ok[k]).count() as f32;
        for p in pieces(&ok, a, b, min_piece) {
            toks.extend(chunk_token(&x64, FS, &f0, p, "", true, &mut tr, &mut hs));
        }
        row[3] = toks.iter().map(|t| t.frames.len()).sum::<usize>() as f32;
        if !toks.is_empty() {
            let mut hz: Vec<f64> = toks.iter().map(|t| t.f0 as f64).collect();
            row[4] = vocalotl_dsp::scale::median(&mut hz) as f32;
            for (v, name) in tm.names.iter().enumerate() {
                let (mut curve, mut nf) = (vec![0.0; grid_len()], 0);
                for t in toks.iter_mut() {
                    t.label = name.clone();
                    let (c, k) = hstw_curve(t, tm, Some(v));
                    curve.iter_mut().zip(&c).for_each(|(p, q)| *p += q);
                    nf += k;
                }
                // m0avg asks for three tokens; the few of one vowel are repeated (the pool of their frames is the same)
                let refs: Vec<&Token> = toks.iter().cycle().take(toks.len() * 3usize.div_ceil(toks.len())).collect();
                row[5 + v] = m0avg(&refs, &lm.models.norms, None).map_or(f32::NAN, |e| e.log_s as f32);
                if nf > 0 {
                    row[15 + v] = fit_curve(&curve, nf) as f32;
                }
            }
        }
        out.extend(row);
    }
    out
}

fn recorded(rows: &[Vec<&str>], cmudict: &str, threads: usize) {
    let dict = vocalotl_pipeline::text::load_cmudict(&std::fs::read(cmudict).expect("cmudict"));
    let model = vocalotl_align::cnn::Model::load(ALIGNER).expect("aligner");
    let cfg = Config { n_boot: 100, seed: 1, synth: None, scale_method: 2, f0_track: false, weight_frames: false };
    let next = AtomicUsize::new(0);
    std::thread::scope(|s| {
        for _ in 0..threads.max(1) {
            s.spawn(|| loop {
                let Some(r) = rows.get(next.fetch_add(1, Ordering::SeqCst)) else { break };
                let u = UttIn { corpus: "x".into(), speaker: "x".into(), utt: "x".into(), wav: r[0].into(), text: r[1].into(), meta: vec![] };
                let o = process_utt(&model, &dict, &u, &cfg);
                let v = o.audio_and_vowels().map_or(vec![], |(_, v)| v);
                let out: Vec<f32> = v
                    .iter()
                    .filter_map(|(l, a, b)| VOWELS.iter().position(|x| x == l).map(|i| [*a as f32, *b as f32, i as f32]))
                    .flatten()
                    .collect();
                write_f32(r[2], &out);
            });
        }
    });
}

fn follow(rows: &[Vec<&str>], cmudict: &str, prior: &str, lag: usize, threads: usize) {
    let dict = vocalotl_pipeline::text::load_cmudict(&std::fs::read(cmudict).expect("cmudict"));
    let model = vocalotl_align::cnn::Model::load(&std::fs::read(prior).expect("model")).expect("model");
    let nc = model.ncls;
    let p = live_params(40.0);
    let next = AtomicUsize::new(0);
    std::thread::scope(|s| {
        for _ in 0..threads.max(1) {
            s.spawn(|| loop {
                let Some(r) = rows.get(next.fetch_add(1, Ordering::SeqCst)) else { break };
                let lp = read_f32(r[0]);
                let (mut words, mut starts) = (vec![], vec![]);
                for q in r[1].split('|') {
                    starts.push(words.len());
                    words.extend(vocalotl_pipeline::text::build_graph(q, &dict).graph);
                }
                let mut g = decode::compile(&words, p.d);
                g.set_sentence_starts(&starts);
                let (mut on, mut ring) = (Online::new(&g), LagRing::new(g.n_states(), lag));
                let mut units: Vec<(usize, i32)> = vec![];
                let mut em = vec![0.0; nc];
                for row in lp.chunks_exact(nc) {
                    (0..nc).for_each(|k| em[k] = row[k] - p.alpha * model.log_prior[k]);
                    let last = on.step_bp(&g, &p, &em, Some(ring.next_row()));
                    ring.commit();
                    if on.frames > lag {
                        let st = ring.trace(last);
                        units.push(if st < g.n_states() { g.state_unit(st) } else { (usize::MAX, 0) });
                    }
                }
                let mut out = vec![];
                let mut a = 0;
                for i in 1..=units.len() {
                    if i == units.len() || units[i] != units[a] {
                        out.extend([a as f32, i as f32, units[a].1 as f32]);
                        a = i;
                    }
                }
                write_f32(r[2], &out);
            });
        }
    });
}

fn segments(rows: &[Vec<&str>], prior: &str, p: SegParams, threads: usize) {
    let m = vocalotl_align::cnn::Model::load(&std::fs::read(prior).expect("model")).expect("model");
    let next = AtomicUsize::new(0);
    std::thread::scope(|s| {
        for _ in 0..threads.max(1) {
            s.spawn(|| loop {
                let Some(r) = rows.get(next.fetch_add(1, Ordering::SeqCst)) else { break };
                let (mut q, mut out) = (VowelStream::new(p), vec![]);
                q.push(&read_f32(r[0]), &m.log_prior, &mut out);
                q.finish(&mut out);
                write_f32(r[1], &out.iter().flat_map(|g| [g.start as f32, g.end as f32, VOWEL_IDS[g.vowel] as f32, g.hold.map_or(-1.0, |h| h as f32)]).collect::<Vec<f32>>());
            });
        }
    });
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let arg = |k: &str, d: f64| a.iter().position(|x| x == k).and_then(|i| a.get(i + 1)?.parse().ok()).unwrap_or(d);
    let (threads, min_piece) = (arg("--threads", 4.0) as usize, arg("--min-piece", 0.05));
    let list = std::fs::read_to_string(a.get(1).expect("usage: vocalotl-wholevowel LIST.tsv [--threads N] [--min-piece S]")).expect("list");
    let rows: Vec<Vec<&str>> = list.lines().filter(|l| !l.is_empty()).map(|l| l.split('\t').collect()).collect();
    if let Some(d) = a.iter().position(|x| x == "--recorded").map(|i| &a[i + 1]) {
        return recorded(&rows, d, threads);
    }
    if let Some(d) = a.iter().position(|x| x == "--follow").map(|i| &a[i + 1]) {
        let m = a.iter().position(|x| x == "--prior").map(|i| &a[i + 1]).expect("--prior MODEL.bin");
        return follow(&rows, d, m, arg("--lag", 30.0) as usize, threads);
    }
    if let Some(m) = a.iter().position(|x| x == "--segments").map(|i| &a[i + 1]) {
        let d = SegParams::default();
        let p = SegParams {
            kappa: arg("--kappa", d.kappa as f64) as f32,
            lm: arg("--lm", d.lm as f64) as f32,
            alpha: arg("--alpha", d.alpha as f64) as f32,
            lag: arg("--lag", d.lag as f64) as usize,
            ..d
        };
        return segments(&rows, m, p, threads);
    }
    let lm = LiveModels::frozen();
    for (i, v) in VOWELS.iter().enumerate() {
        assert_eq!(lm.models.tmpl.index(v), Some(i), "vowel order");
        assert_eq!(lm.models.norms.index(v), Some(i), "vowel order");
    }
    let next = AtomicUsize::new(0);
    std::thread::scope(|s| {
        for _ in 0..threads.max(1) {
            s.spawn(|| loop {
                let Some(r) = rows.get(next.fetch_add(1, Ordering::SeqCst)) else { break };
                let x = read_f32(r[0]);
                let f0 = match r.get(3) {
                    Some(p) if std::path::Path::new(p).exists() => read_f32(p),
                    p => {
                        let f = app_f0(&x);
                        if let Some(p) = p {
                            write_f32(p, &f);
                        }
                        f
                    }
                };
                write_f32(r[2], &measure(&x, f0, &read_f32(r[1]), min_piece, &lm));
            });
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pieces_cut_long_runs_and_drop_short_ones() {
        let mut ok = vec![true; 60];
        ok[20..24].fill(false);
        let p = pieces(&ok, 0, 27, 0.05);
        assert_eq!(p.len(), 2, "0-0.195 s in two pieces, 24-27 too short");
        assert!((p[1].1 - 0.195).abs() < 1e-9);
        assert_eq!(pieces(&ok, 18, 30, 0.03).len(), 1);
    }

    #[test]
    fn a_vowel_measured_as_its_neighbour_differs_by_the_norms() {
        // a 130 Hz buzz through resonances at 700 and 1200 Hz (an /AA/)
        let n = 16000;
        let (mut z1, mut z2, mut x) = ([0.0f64; 2], [0.0f64; 2], vec![0f32; n]);
        let mut ph = 0.0;
        for v in x.iter_mut() {
            ph += 130.0 / 16000.0;
            let mut e = 0.0;
            if ph >= 1.0 {
                ph -= 1.0;
                e = 1.0;
            }
            for (z, f, bw) in [(&mut z1, 700.0, 80.0), (&mut z2, 1200.0, 100.0)] {
                let r = (-std::f64::consts::PI * bw / 16000.0f64).exp();
                let y = e + 2.0 * r * (2.0 * std::f64::consts::PI * f / 16000.0f64).cos() * z[0] - r * r * z[1];
                *z = [y, z[0]];
                e = y;
            }
            *v = (e * 0.01) as f32;
        }
        let f0 = app_f0(&x);
        let r = measure(&x, f0, &[0.2, 0.35, 0.2, 0.22], 0.05, &LiveModels::frozen());
        assert_eq!(r.len(), 2 * COLS);
        assert!((r[4] - 130.0).abs() < 3.0, "F0 {}", r[4]);
        assert!(r[5].is_finite() && r[15].is_finite());
        // the formant halves differ by the vowels' norms: /IY/ (norm F1 lower, F2 higher) moves the value by their mean difference or less
        assert!((r[5 + 7] - r[5]).abs() > 0.01, "another vowel, another value");
        assert!(r[COLS + 5].is_nan(), "20 ms is too short to measure");
    }

    #[test]
    fn the_apps_meter_gives_the_studys_values() {
        let mut x: Vec<f32> = vec![];
        for (i, amp) in [(0, 0.2f32), (1, 0.1), (2, 0.002), (3, 0.3)].repeat(6) {
            let f = 110.0 + 20.0 * i as f64;
            x.extend((0..3200).map(|k| amp * (((k as f64 / 16000.0 * f).fract() * 2.0 - 1.0) as f32)));
            x.extend([0f32; 800]);
        }
        let f0 = app_f0(&x);
        let lm = LiveModels::frozen();
        let mut m = vocalotl_dsp::livevowel::VowelMeter::new();
        let (mut sf, mut seen) = (0, 0);
        for (b, c) in x.chunks(1600).enumerate() {
            let e = ((b + 1) * 10).min(f0.len());
            m.push(c, &f0[sf..e]);
            sf = e;
            let j = (b * 10).saturating_sub(45); // label frames known by now
            for (v, a, z) in [(1usize, j, j + 9), (7, j + 1, j + 4)] {
                let iv = [0.01 * (a as f32 + 1.0) - 0.005, 0.01 * z as f32 + 0.005];
                let r = measure(&x, f0.clone(), &iv, 0.03, &lm);
                let (f, h) = (r[5 + v], r[15 + v]);
                let want = if f.is_finite() { 0.5 * f + 0.5 * h } else { h };
                match m.value(v, a, z) {
                    Some(g) => {
                        assert!((g.value as f32 - want).abs() < 1e-5, "{} {want}", g.value);
                        seen += 1;
                    }
                    None => assert!(want.is_nan(), "{want}"),
                }
            }
        }
        assert!(seen > 30, "{seen}");
    }
}
