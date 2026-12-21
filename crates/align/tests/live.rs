use vocalotl_align::cnn::{CnnStream, Model};
use vocalotl_align::decode::*;
use vocalotl_align::features::{FeatStream, NMEL};
use vocalotl_align::live::*;

fn model() -> Model {
    Model::load(&std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/models/align.bin")).unwrap()).unwrap()
}

fn audio() -> Vec<f32> {
    let b = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/tests/golden/audio.f32")).unwrap();
    b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()
}

#[test]
fn streaming_cnn_equals_batch_cnn() {
    let m = model();
    let feat = m.fe.features(&audio(), m.range, m.scale);
    let t = feat.len() / NMEL;
    let batch = m.forward(&feat);
    let mut s = CnnStream::new(&m);
    let mut out = vec![];
    let mut i = 0;
    for (k, n) in [1usize, 7, 13, 40, 3, 50].iter().cycle().enumerate() {
        if i >= t || k > 1000 {
            break;
        }
        let n = (*n).min(t - i);
        out.extend(s.push(&m, &feat[i * NMEL..(i + n) * NMEL]));
        i += n;
        // 33 frames of right context: output lags the input by exactly that
        assert_eq!(s.frames_out(), i.saturating_sub(33));
    }
    out.extend(s.finish(&m));
    assert_eq!(out.len(), batch.len());
    assert!(out.iter().zip(&batch).all(|(a, b)| a == b), "streaming and batch posteriors differ");
}

#[test]
fn streaming_features_match_offline_when_taken_at_the_end() {
    let m = model();
    let a = audio();
    let off = m.fe.features(&a, m.range, m.scale);
    let mut fs = FeatStream::new(false);
    for c in a.chunks(1600) {
        fs.push(&m.fe, c);
    }
    let on = fs.take(m.range, m.scale);
    assert_eq!(on.len(), off.len());
    // same statistics up to the 0.01-nat histogram of the percentile
    let worst = on.iter().zip(&off).map(|(x, y)| (x - y).abs()).fold(0f32, f32::max);
    assert!(worst < 0.02, "max difference {}", worst);
}

#[test]
fn sentences_of_words() {
    assert_eq!(sentence_of_words(7, &[0, 3, 5]), vec![0, 0, 0, 1, 1, 2, 2]);
}

#[test]
fn hysteresis_waits_for_agreement() {
    let mut h = Hysteresis::new(0, 2);
    let got: Vec<i32> = [0, 1, 1, 0, 1, 1, 1, 1, 2].iter().map(|&v| h.feed(v)).collect();
    assert_eq!(got, vec![0, 0, 0, 0, 0, 0, 1, 1, 1]);
}

const C: usize = 7;

fn online_words(words: &Words, starts: &[usize], p: &Params, script: &[(usize, usize)]) -> Vec<i32> {
    let mut g = compile(words, p.d);
    g.set_sentence_starts(starts);
    let mut on = Online::new(&g);
    let mut out = vec![];
    for &(c, n) in script {
        for _ in 0..n {
            let mut e = vec![-6.0f32; C];
            e[c] = -0.1;
            out.push(g.state_word(on.step(&g, p, &e)));
        }
    }
    out
}

/// Three sentences of two one-phone words: [1 2] [3 4] [5 6]. The reader reads sentence 1 and 2, then goes back to sentence 1.
#[test]
fn sentence_jump_follows_a_reader_who_goes_back() {
    let words: Words = (1..=6u16).map(|c| vec![vec![c]]).collect();
    let script = [(0, 5), (1, 8), (2, 8), (0, 4), (3, 8), (4, 8), (0, 6), (1, 8), (2, 8), (0, 4)];
    let base = Params { skip_pen: 8.0, rep_pen: 8.0, garb_pen: 2.0, garb_enter: 4.0, rep_back: 1, ..Params::robust(0.0, 3) };
    let with = online_words(&words, &[0, 2, 4], &Params { jump_pen: 6.0, ..base.clone() }, &script);
    let without = online_words(&words, &[0, 2, 4], &base, &script);
    // last word frames of the re-read sentence 1: word 1 with jumps
    let end = with.len() - 6;
    assert_eq!(with[end], 1);
    assert_ne!(without[end], 1);
}

#[test]
fn tracker_reports_positions_on_real_audio() {
    let m = model();
    // any graph: the golden audio is not a passage; the tracker must run and report frames
    let words: Words = vec![vec![vec![1, 2]], vec![vec![3, 4]], vec![vec![5, 6]]];
    let mut tr = Tracker::new(&m, &words, &[0, 2], LiveConfig::default());
    let a = audio();
    let mut last = Position::default();
    for c in a.chunks(1600) {
        last = tr.push(&m, c);
    }
    let t = vocalotl_align::features::n_frames(a.len());
    assert_eq!(last.frames, t - 33);
    assert_eq!(tr.frames.len(), last.frames);
}

#[test]
fn decider_shows_the_next_sentence_at_once_and_a_jump_back_only_with_evidence() {
    let r = LagRule { lag: 3, margin: 10.0, fwd_hyst: 0, next_only: true };
    let mut d = Decider::new(0, r);
    // next sentence: at once
    assert_eq!(d.feed(1, 0, 0.0), 1);
    // back to 0: the lagged path and the margin must both agree
    assert_eq!(d.feed(0, 1, 50.0), 1);
    assert_eq!(d.feed(0, 0, 5.0), 1);
    assert_eq!(d.feed(0, 0, 10.0), 0);
    // a skip forward (0 -> 2) is slow with next_only
    assert_eq!(d.feed(2, 0, 50.0), 0);
    assert_eq!(d.feed(2, 2, 50.0), 2);
    // any forward move is fast without next_only, after fwd_hyst + 1 frames
    let mut d = Decider::new(0, LagRule { lag: 3, margin: 10.0, fwd_hyst: 1, next_only: false });
    assert_eq!(d.feed(2, 0, 0.0), 0);
    assert_eq!(d.feed(2, 0, 0.0), 2);
}

/// The ring traceback in `Tracker` equals a traceback over the full backpointer table (as live_eval does it).
#[test]
fn lag_ring_traces_the_same_path_as_the_full_table() {
    let words: Words = (1..=6u16).map(|c| vec![vec![c]]).collect();
    let starts = [0usize, 2, 4];
    let p = Params { skip_pen: 8.0, rep_pen: 8.0, garb_pen: 2.0, garb_enter: 4.0, rep_back: 1, jump_pen: 6.0, ..Params::robust(0.0, 3) };
    let mut g = compile(&words, p.d);
    g.set_sentence_starts(&starts);
    let ns = g.n_states();
    let script = [(0, 5), (1, 8), (2, 8), (0, 4), (3, 8), (4, 8), (0, 6), (1, 8), (2, 8), (0, 4), (5, 7), (6, 9)];
    for lag in [0usize, 1, 4, 10, 30] {
        let mut on1 = Online::new(&g);
        let mut on2 = Online::new(&g);
        let mut ring = LagRing::new(ns, lag);
        let mut table: Vec<u32> = vec![];
        let mut best = vec![];
        let mut t = 0usize;
        for &(c, n) in &script {
            for _ in 0..n {
                let mut e = vec![-6.0f32; C];
                e[c] = -0.1;
                let b1 = on1.step_bp(&g, &p, &e, Some(ring.next_row()));
                ring.commit();
                let mut row = vec![0u32; ns];
                let b2 = on2.step_bp(&g, &p, &e, Some(&mut row));
                table.extend(row);
                best.push(b2);
                assert_eq!(b1, b2);
                let mut cur = best[t];
                for k in 0..lag {
                    if k > t || cur >= ns {
                        cur = ns;
                        break;
                    }
                    cur = table[(t - k) * ns + cur] as usize;
                }
                assert_eq!(ring.trace(b1), cur, "lag {} frame {}", lag, t);
                t += 1;
            }
        }
    }
}

#[test]
fn margin_is_the_lead_over_other_sentences() {
    let ss = vec![0, 0, 1, 1, 2, 0];
    assert_eq!(sentence_margin(&[0.0, -1.0, -4.0, -7.0, -9.0], &ss, 0), 4.0);
    assert_eq!(sentence_margin(&[-3.0, -1.0, 0.0, -0.5, -9.0], &ss, 2), 1.0);
}

#[test]
fn tracker_with_the_round2_rule_runs_on_real_audio() {
    let m = model();
    let words: Words = vec![vec![vec![1, 2]], vec![vec![3, 4]], vec![vec![5, 6]]];
    let cfg = LiveConfig { rule: Some(LagRule { lag: 50, margin: 20.0, fwd_hyst: 0, next_only: true }), ..LiveConfig::default() };
    let mut tr = Tracker::new(&m, &words, &[0, 2], cfg);
    assert!(tr.ring_bytes() >= 50 * tr.n_states() * 4);
    let a = audio();
    let mut last = Position::default();
    for c in a.chunks(1600) {
        last = tr.push(&m, c);
    }
    assert_eq!(last.frames, vocalotl_align::features::n_frames(a.len()) - 33);
    assert!(last.sentence == 0 || last.sentence == 1);
}
