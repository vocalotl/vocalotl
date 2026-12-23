use vocalotl_align::cnn::{Model, MAGIC3, MAGIC4};
use vocalotl_align::features::{features_causal, features_causal2, n_frames, FrontEnd, NMEL};
use vocalotl_align::livevowel::*;

fn read_f32(name: &str) -> Vec<f32> {
    let b = std::fs::read(format!("{}/tests/golden/{}", env!("CARGO_MANIFEST_DIR"), name)).unwrap();
    b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()
}

/// The golden audio three times: as is, 26 dB quieter, as is (the gate and the decaying peak both act). `feat_causal_scale3.f32` was
/// written by `train/feats.py` `features_causal(y, 3.0)` for the same y.
fn audio_causal() -> Vec<f32> {
    let x = read_f32("audio.f32");
    let mut y = x.clone();
    y.extend(x.iter().map(|v| 0.05 * v));
    y.extend_from_slice(&x);
    y
}

#[test]
fn causal_features_match_python_mirror() {
    let x = audio_causal();
    let want = read_f32("feat_causal_scale3.f32");
    let got = features_causal(&FrontEnd::new(), &x, 18.42, 3.0);
    assert_eq!(got.len(), n_frames(x.len()) * NMEL);
    assert_eq!(got.len(), want.len());
    let worst = got.iter().zip(&want).map(|(a, b)| (a - b).abs()).fold(0f32, f32::max);
    assert!(worst < 2e-3, "max abs difference {}", worst);
}

/// `feat_causal2_scale3.f32`: `train/feats3.py` `features2(y, np.linspace(1, -1, 40), 3.0)` for the same y.
#[test]
fn causal_features_with_a_prior_match_python_mirror() {
    let shape: Vec<f32> = (0..NMEL).map(|b| 1.0 - 2.0 * b as f32 / 39.0).collect();
    let want = read_f32("feat_causal2_scale3.f32");
    let got = features_causal2(&FrontEnd::new(), &audio_causal(), &shape, 18.42, 3.0);
    assert_eq!(got.len(), want.len());
    let worst = got.iter().zip(&want).map(|(a, b)| (a - b).abs()).fold(0f32, f32::max);
    assert!(worst < 2e-3, "max abs difference {}", worst);
}

/// A sound held for 5 s keeps its shape under `CausalNorm2` and fades under `CausalNorm`.
#[test]
fn a_held_sound_keeps_its_features() {
    let x: Vec<f32> = (0..80000).map(|i| 0.1 * ((i % 123) as f32 / 61.5 - 1.0)).collect();
    let fe = FrontEnd::new();
    let mean_abs = |f: &[f32], a: usize| f[a * NMEL..(a + 50) * NMEL].iter().map(|v| v.abs()).sum::<f32>() / (50 * NMEL) as f32;
    let two = features_causal2(&fe, &x, &[0.0; NMEL], 18.42, 3.0);
    assert!(mean_abs(&two, 440) > 0.8 * mean_abs(&two, 5));
    let one = features_causal(&fe, &x, 18.42, 3.0);
    assert!(mean_abs(&one, 440) < 0.1 * mean_abs(&two, 440));
}

/// A small CNN4 model: input conv, a separable layer (k = 5, d = 2, look-ahead 4), output; normalisation 2.
fn tiny_model4() -> Vec<u8> {
    let w = 8usize;
    let mut b: Vec<u8> = vec![];
    for v in [MAGIC4, 3, w as i32, NMEL as i32, 3, 1, 0, 1, w as i32, w as i32, 5, 2, 3, 4, 40, w as i32, 1, 1, 2, 0, 40, 2] {
        b.extend(v.to_le_bytes());
    }
    let f = |b: &mut Vec<u8>, v: f32, n: usize| (0..n).for_each(|_| b.extend(v.to_le_bytes()));
    f(&mut b, 18.42, 1);
    f(&mut b, 3.0, 1);
    f(&mut b, -3.7, 40);
    f(&mut b, 0.1, 40);
    let mut s = 7u32;
    let mut q = |b: &mut Vec<u8>, n: usize| {
        (0..n).for_each(|_| {
            s = s.wrapping_mul(1664525).wrapping_add(1013904223);
            b.push((s >> 24) as u8)
        })
    };
    f(&mut b, 0.01, w); // input: scales, biases, weights
    f(&mut b, 0.05, w);
    q(&mut b, 3 * NMEL * w);
    f(&mut b, 0.01, w); // depthwise scales and weights, then the pointwise part
    q(&mut b, 5 * w);
    f(&mut b, 0.01, w);
    f(&mut b, 0.05, w);
    q(&mut b, w * w);
    f(&mut b, 0.01, 40);
    f(&mut b, 0.05, 40);
    q(&mut b, w * 40);
    b
}

#[test]
fn separable_model_streams_and_looks_ahead() {
    let m = Model::load(&tiny_model4()).unwrap();
    assert_eq!((m.norm, m.lookahead(), m.shape.len()), (2, 5, NMEL));
    let x = audio_causal();
    let (t, batch) = m.posteriors(&x);
    let mut lv = LiveVowel::new(&m);
    let mut out = vec![];
    x.chunks(777).for_each(|c| out.extend(lv.push(&m, c)));
    assert_eq!(lv.frames_out(), n_frames(x.len()) - 5);
    out.extend(lv.finish(&m));
    assert_eq!(out.len(), t * 40);
    assert!(out.iter().zip(&batch).all(|(a, b)| a == b));
    let l = &m.layers[1];
    assert_eq!((l.dw.len(), l.w.len()), (5 * 8, 8 * 8));
    let mut short = tiny_model4();
    short.pop();
    assert!(Model::load(&short).is_err());
}

/// A small random CNN3 model: input conv k=3 (look-ahead 1), residual d=1,2 centred, d=4,8 causal, output 40 classes.
fn tiny_model() -> Vec<u8> {
    let w = 8usize;
    let spec: Vec<(usize, usize, usize, usize, i32, usize)> = vec![
        (w, NMEL, 3, 1, 0, 1),
        (w, w, 3, 1, 1, 1),
        (w, w, 3, 2, 1, 2),
        (w, w, 3, 4, 1, 0),
        (w, w, 3, 8, 1, 0),
        (40, w, 1, 1, 2, 0),
    ];
    let mut b: Vec<u8> = vec![];
    let i = |b: &mut Vec<u8>, v: i32| b.extend_from_slice(&v.to_le_bytes());
    let f = |b: &mut Vec<u8>, v: f32| b.extend_from_slice(&v.to_le_bytes());
    i(&mut b, MAGIC3);
    i(&mut b, spec.len() as i32);
    for &(co, ci, k, d, kind, r) in &spec {
        for v in [co as i32, ci as i32, k as i32, d as i32, kind, r as i32] {
            i(&mut b, v);
        }
    }
    i(&mut b, 40);
    i(&mut b, 1);
    f(&mut b, 18.42);
    f(&mut b, 3.0);
    for _ in 0..40 {
        f(&mut b, (1.0f32 / 40.0).ln());
    }
    let mut s = 12345u32;
    let mut rnd = || {
        s = s.wrapping_mul(1664525).wrapping_add(1013904223);
        (s >> 24) as u8
    };
    for &(co, ci, k, _, _, _) in &spec {
        for _ in 0..co {
            f(&mut b, 0.01);
        }
        for _ in 0..co {
            f(&mut b, 0.05);
        }
        for _ in 0..k * ci * co {
            b.push(rnd());
        }
    }
    b
}

#[test]
fn streaming_labeller_equals_batch_and_lags_by_the_lookahead() {
    let m = Model::load(&tiny_model()).unwrap();
    assert_eq!(m.norm, 1);
    assert_eq!(m.lookahead(), 4);
    let x = audio_causal();
    let (t, batch) = m.posteriors(&x);
    let mut lv = LiveVowel::new(&m);
    let mut out = vec![];
    let mut pos = 0;
    for n in [160usize, 1600, 333, 4000, 1].iter().cycle() {
        if pos >= x.len() {
            break;
        }
        let e = (pos + n).min(x.len());
        out.extend(lv.push(&m, &x[pos..e]));
        pos = e;
        assert_eq!(lv.frames_out(), n_frames(pos).saturating_sub(4));
    }
    out.extend(lv.finish(&m));
    assert_eq!(out.len(), t * 40);
    assert!(out.iter().zip(&batch).all(|(a, b)| a == b), "streaming and batch posteriors differ");
}

#[test]
fn groups_and_labels() {
    let mut row = vec![(0.001f32).ln(); 40];
    row[18] = (0.9f32).ln(); // iy
    let g = groups(&row);
    assert!((g[7] - 0.9).abs() < 1e-6);
    assert!((g[10] - 0.001 * 30.0).abs() < 1e-4); // 30 classes are not one of the ten vowels
    assert_eq!(label(&row, 0.5), Some(7));
    assert_eq!(label(&row, 0.95), None);
    row[18] = (0.0001f32).ln();
    row[29] = (0.9f32).ln(); // s
    assert_eq!(label(&row, 0.0), None);
}

#[test]
fn shipped_aligner_model_still_loads_as_centred() {
    let m = Model::load(&std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/models/align.bin")).unwrap()).unwrap();
    assert_eq!(m.norm, 0);
    assert_eq!(m.lookahead(), 33);
}

/// The shipped models give what they gave before the engine learned the whole-vowel labeller (layer kind 3, second normalisation, search):
/// `post_livevowel.f32` and `post_align.f32` were written by `livevowel_cli` built from commit 7295175 on `audio.f32` (log posteriors, frames x 40).
#[test]
fn shipped_models_are_unchanged() {
    let x = read_f32("audio.f32");
    let load = |b: &[u8]| Model::load(b).unwrap();
    let m = load(include_bytes!("../models/livevowel.bin"));
    let mut lv = LiveVowel::new(&m);
    let mut got: Vec<f32> = x.chunks(1600).flat_map(|b| lv.push(&m, b)).collect();
    got.extend(lv.finish(&m));
    let whole = load(include_bytes!("../models/align.bin")).posteriors(&x).1;
    same_as_golden("post_livevowel.f32", &got);
    same_as_golden("post_align.f32", &whole);
}

/// The labeller the app ships since 2026-12-23: `post_livevowel3.f32` was written by `livevowel_cli` from the code that was scored (w3_frozen.json).
#[test]
fn the_whole_vowel_labeller_gives_what_was_scored() {
    let x = read_f32("audio.f32");
    let m = Model::load(include_bytes!("../models/livevowel3.bin")).unwrap();
    assert_eq!(m.lookahead(), 29);
    let mut lv = LiveVowel::new(&m);
    let mut got: Vec<f32> = x.chunks(1600).flat_map(|b| lv.push(&m, b)).collect();
    got.extend(lv.finish(&m));
    same_as_golden("post_livevowel3.f32", &got);
}

fn same_as_golden(name: &str, got: &[f32]) {
    let want = read_f32(name);
    assert_eq!(got.len(), want.len(), "{name}");
    let worst = got.iter().zip(&want).map(|(a, b)| (a - b).abs()).fold(0f32, f32::max);
    assert!(worst < 1e-4, "{name}: max abs difference {worst}");
}
