//! Raw C ABI for WebAssembly (single-threaded; state lives in statics). Called from web/align.js.
//! Typical call order: load_model, set_graph, posteriors, align, result_len / result_copy.
#![allow(static_mut_refs)]
use crate::{cnn::Model, decode, live, livevowel, vowelseg};

static mut MODEL: Option<Model> = None;
static mut GRAPH: Option<decode::Compiled> = None;
static mut GRAPH_D: usize = 0;
static mut RESULT: Option<decode::Alignment> = None;
static mut LAST_WORK: usize = 0;
static mut LIVE: Option<live::Tracker> = None;
static mut LV: Option<livevowel::LiveVowel> = None;
static mut LV_BUF: Vec<f32> = Vec::new();
static mut LV_SEARCH: Option<vowelseg::VowelStream> = None;
static mut LV_PIECES: Vec<vowelseg::Piece> = Vec::new();

#[no_mangle]
pub extern "C" fn alloc(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}
/// # Safety
/// `p` must come from `alloc(n)` with the same `n`.
#[no_mangle]
pub unsafe extern "C" fn dealloc(p: *mut u8, n: usize) {
    drop(Vec::from_raw_parts(p, 0, n.max(1)));
}

/// # Safety
/// `p..p+len` must be readable.
#[no_mangle]
pub unsafe extern "C" fn load_model(p: *const u8, len: usize) -> i32 {
    match Model::load(std::slice::from_raw_parts(p, len)) {
        Ok(m) => {
            let n = m.ncls as i32;
            MODEL = Some(m);
            n
        }
        Err(_) => -1,
    }
}
#[no_mangle]
pub unsafe extern "C" fn n_classes() -> i32 {
    MODEL.as_ref().map_or(0, |m| m.ncls as i32)
}
#[no_mangle]
pub extern "C" fn n_frames(n_samples: usize) -> usize {
    crate::features::n_frames(n_samples)
}
/// Copies the model's log prior (n_classes f32) to `out`.
#[no_mangle]
pub unsafe extern "C" fn log_prior(out: *mut f32) {
    let m = MODEL.as_ref().unwrap();
    std::slice::from_raw_parts_mut(out, m.ncls).copy_from_slice(&m.log_prior);
}

/// audio (n f32) -> out (T x n_classes log posteriors). Returns T.
#[no_mangle]
pub unsafe extern "C" fn posteriors(audio: *const f32, n: usize, out: *mut f32) -> usize {
    let m = MODEL.as_ref().unwrap();
    let (t, lp) = m.posteriors(std::slice::from_raw_parts(audio, n));
    std::slice::from_raw_parts_mut(out, lp.len()).copy_from_slice(&lp);
    t
}

/// Graph as u16 array: n_words, then per word n_variants, then per variant n_phones followed by class ids.
/// `d` = states per phone (min duration in frames, at least 2). Returns the number of HMM states, or -1.
fn parse_u16_graph(a: &[u16]) -> Option<decode::Words> {
    let mut o = 1usize;
    let mut words: decode::Words = vec![];
    let nw = *a.first().unwrap_or(&0) as usize;
    for _ in 0..nw {
        let nv = *a.get(o)?;
        o += 1;
        let mut vars = vec![];
        for _ in 0..nv {
            let n = *a.get(o)? as usize;
            o += 1;
            let ph = a.get(o..o + n)?;
            if n == 0 {
                return None;
            }
            vars.push(ph.to_vec());
            o += n;
        }
        words.push(vars);
    }
    Some(words)
}

/// Live passage tracking (`live::Tracker`, docs/research/live-passage-tracking-results.md, live-tracking-round2-results.md). Graph as
/// in `set_graph`; `starts`: the first word of every sentence (u16). loud: band means over loud frames; jump: sentence jump cost
/// (>= 1e8 off); hyst: frames that must agree before the shown sentence changes (round 1). lag >= 0 selects the round-2 decision
/// (`live::LagRule`: lag frames, margin, fwd_hyst, next_only != 0) in place of the hysteresis; lag < 0: hysteresis.
/// Returns the number of HMM states, or -1. Replaces any running tracker.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn live_start(
    p: *const u16,
    len: usize,
    starts: *const u16,
    n_starts: usize,
    loud: i32,
    jump: f32,
    hyst: usize,
    lag: i32,
    margin: f32,
    fwd_hyst: usize,
    next_only: i32,
) -> i32 {
    let Some(m) = MODEL.as_ref() else { return -1 };
    let Some(words) = parse_u16_graph(std::slice::from_raw_parts(p, len)) else { return -1 };
    let st: Vec<usize> = std::slice::from_raw_parts(starts, n_starts).iter().map(|&x| x as usize).collect();
    if words.is_empty() || st.first() != Some(&0) || st.windows(2).any(|w| w[0] >= w[1]) || st.iter().any(|&x| x >= words.len()) {
        return -1;
    }
    let rule = (lag >= 0).then(|| live::LagRule { lag: lag as usize, margin, fwd_hyst, next_only: next_only != 0 });
    let cfg = live::LiveConfig { loud: loud != 0, jump, hyst, rule, ..Default::default() };
    let t = live::Tracker::new(m, &words, &st, cfg);
    let n = t.n_states() as i32;
    LIVE = Some(t);
    n
}

/// Feed audio (16 kHz mono f32) to the live tracker. Returns the sentence shown (0-based), or -1 without a tracker.
/// The word and the frames decided so far: `live_word`, `live_frames`.
#[no_mangle]
pub unsafe extern "C" fn live_push(audio: *const f32, n: usize) -> i32 {
    let (Some(m), Some(t)) = (MODEL.as_ref(), LIVE.as_mut()) else { return -1 };
    let pos = t.push(m, std::slice::from_raw_parts(audio, n));
    t.frames.clear();
    pos.sentence
}
#[no_mangle]
pub unsafe extern "C" fn live_word() -> i32 {
    LIVE.as_ref().map_or(-1, |t| t.pos.word)
}
#[no_mangle]
pub unsafe extern "C" fn live_frames() -> usize {
    LIVE.as_ref().map_or(0, |t| t.pos.frames)
}
#[no_mangle]
pub unsafe extern "C" fn live_stop() {
    LIVE = None;
}

#[no_mangle]
pub unsafe extern "C" fn set_graph(p: *const u16, len: usize, d: usize) -> i32 {
    let a = std::slice::from_raw_parts(p, len);
    let mut o = 1usize;
    let mut words: decode::Words = vec![];
    let nw = *a.first().unwrap_or(&0) as usize;
    for _ in 0..nw {
        let Some(&nv) = a.get(o) else { return -1 };
        o += 1;
        let mut vars = vec![];
        for _ in 0..nv {
            let Some(&n) = a.get(o) else { return -1 };
            o += 1;
            let Some(ph) = a.get(o..o + n as usize) else { return -1 };
            if n == 0 {
                return -1;
            }
            vars.push(ph.to_vec());
            o += n as usize;
        }
        words.push(vars);
    }
    if d < 2 {
        return -1;
    }
    let g = decode::compile(&words, d);
    let s = g.n_states() as i32;
    GRAPH = Some(g);
    GRAPH_D = d;
    s
}

/// params (8 f32): alpha, d, skip_pen, rep_pen, rep_back, garb_pen, garb_enter, garb_on. `d` must equal the set_graph d.
/// lp = T x n_classes log posteriors. Returns the number of segments, or -1.
#[no_mangle]
pub unsafe extern "C" fn align(lp: *const f32, t: usize, params: *const f32) -> i32 {
    let (Some(m), Some(g)) = (MODEL.as_ref(), GRAPH.as_ref()) else { return -1 };
    let q = std::slice::from_raw_parts(params, 8);
    if q[1] as usize != GRAPH_D || t == 0 {
        return -1;
    }
    let p = decode::Params { alpha: q[0], d: q[1] as usize, skip_pen: q[2], rep_pen: q[3], rep_back: q[4] as usize, garb_pen: q[5], garb_enter: q[6], garb_on: q[7] != 0.0, jump_pen: 1e9 };
    let c = m.ncls;
    let r = decode::align(g, &p, std::slice::from_raw_parts(lp, t * c), t, c, &m.log_prior);
    LAST_WORK = g.working_bytes(t, decode::default_block(t));
    let n = r.segs.len() as i32;
    RESULT = Some(r);
    n
}

/// Bytes held by the last decode (checkpoints plus one block of backpointers).
#[no_mangle]
pub unsafe extern "C" fn last_decode_bytes() -> usize {
    LAST_WORK
}

/// kind 0: phone/silence/garbage segments, kind 1: word visits. Rows of 8 f32.
/// kind 0: [type (0 sil, 1 garbage, 2 phone), word, variant, phone, start_frame, end_frame, conf_post, conf_gop]
/// kind 1: [word, variant, n_phones, start_frame, end_frame, conf_mean, conf_min, 0]
#[no_mangle]
pub unsafe extern "C" fn result_len(kind: i32) -> usize {
    RESULT.as_ref().map_or(0, |r| if kind == 0 { r.segs.len() } else { r.visits.len() })
}
#[no_mangle]
pub unsafe extern "C" fn result_copy(kind: i32, out: *mut f32) {
    let r = RESULT.as_ref().unwrap();
    let o = std::slice::from_raw_parts_mut(out, 8 * result_len(kind));
    if kind == 0 {
        for (i, s) in r.segs.iter().enumerate() {
            o[8 * i..8 * i + 8].copy_from_slice(&[s.kind as f32, s.word as f32, s.var as f32, s.phone as f32, s.start as f32, s.end as f32, s.conf_post, s.conf_gop]);
        }
    } else {
        for (i, v) in r.visits.iter().enumerate() {
            o[8 * i..8 * i + 8].copy_from_slice(&[v.word as f32, v.var as f32, v.n_phones as f32, v.start as f32, v.end as f32, v.conf_mean, v.conf_min, 0.0]);
        }
    }
}

/// Start the live vowel labeller (`livevowel.rs`) with the loaded model. Returns its look-ahead in frames, or -1 (no model, or not a
/// live (causal) model).
#[no_mangle]
pub unsafe extern "C" fn lv_start() -> i32 {
    let Some(m) = MODEL.as_ref() else { return -1 };
    if m.norm < 1 {
        return -1;
    }
    LV = Some(livevowel::LiveVowel::new(m));
    LV_SEARCH = (m.ncls == vowelseg::NC).then(|| vowelseg::VowelStream::new(Default::default()));
    LV_PIECES.clear();
    LV_BUF.clear();
    m.lookahead() as i32
}

/// Feed audio (16 kHz mono f32). Returns the number of new frames, or -1 without a labeller; their group posteriors (11 f32 per frame:
/// AA AE AH AO EH ER IH IY UH UW, other) are read with `lv_copy`.
#[no_mangle]
pub unsafe extern "C" fn lv_push(audio: *const f32, n: usize) -> i32 {
    let (Some(m), Some(l)) = (MODEL.as_ref(), LV.as_mut()) else { return -1 };
    let lp = l.push(m, std::slice::from_raw_parts(audio, n));
    LV_PIECES.clear();
    if let Some(q) = LV_SEARCH.as_mut() {
        q.push(&lp, &m.log_prior, &mut LV_PIECES);
    }
    LV_BUF.clear();
    for r in lp.chunks(m.ncls) {
        LV_BUF.extend_from_slice(&livevowel::groups(r));
    }
    (LV_BUF.len() / 11) as i32
}

/// Copies the group posteriors of the last `lv_push` (frames x 11 f32) to `out`.
#[no_mangle]
pub unsafe extern "C" fn lv_copy(out: *mut f32) {
    std::slice::from_raw_parts_mut(out, LV_BUF.len()).copy_from_slice(&LV_BUF);
}

/// Number of whole vowels the last `lv_push` finished (`vowelseg::VowelStream`); each is read with `lv_pieces_copy`.
#[no_mangle]
pub unsafe extern "C" fn lv_pieces() -> i32 {
    LV_PIECES.len() as i32
}

/// Copies them to `out`: 5 i32 each: vowel (0-9, the order of `lv_push`), first frame, end frame (frame j centred at 12.5 ms + 10 ms j), and
/// which piece of a long vowel it is (0 = the first or only one), and the first frame of the held vowel it belongs to (-1: not held).
///
/// # Safety
/// `out` must have room for 5 x `lv_pieces()` i32.
#[no_mangle]
pub unsafe extern "C" fn lv_pieces_copy(out: *mut i32) {
    for (i, p) in LV_PIECES.iter().enumerate() {
        let hold = p.hold.map_or(-1, |h| h as i32);
        for (k, v) in [p.vowel as i32, p.start as i32, p.end as i32, p.part as i32, hold].into_iter().enumerate() {
            *out.add(5 * i + k) = v;
        }
    }
}

#[no_mangle]
pub unsafe extern "C" fn lv_stop() {
    LV_SEARCH = None;
    LV_PIECES.clear();
    LV = None;
    LV_BUF.clear();
}
