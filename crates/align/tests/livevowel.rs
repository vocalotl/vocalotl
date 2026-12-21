use vocalotl_align::cnn::{Model, MAGIC3};
use vocalotl_align::features::{features_causal, n_frames, FrontEnd, NMEL};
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
