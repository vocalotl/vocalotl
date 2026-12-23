//! Plain C ABI for WASM (no wasm-bindgen): allocate buffers in linear memory, call `vl_analyze`, read the result.
//!
//! JS: `p = vl_alloc(n*4)`; write Float32 PCM at p; `q = vl_alloc(len)`; write the request UTF-8 JSON at q;
//! `r = vl_analyze(p, n, sampleRate, q, len)`; the result is `[u32 little-endian length][UTF-8 JSON]` at r;
//! free with `vl_free(p, n*4)`, `vl_free(q, len)`, `vl_free_result(r)`.

use crate::analysis::analyze_json;

#[no_mangle]
pub extern "C" fn vl_alloc(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// # Safety
/// `p` must come from `vl_alloc(n)` with the same `n`.
#[no_mangle]
pub unsafe extern "C" fn vl_free(p: *mut u8, n: usize) {
    drop(Vec::from_raw_parts(p, 0, n.max(1)));
}

/// # Safety
/// `pcm` must point to `n` f32 values (4-byte aligned, as returned by `vl_alloc`), `req` to `req_len` UTF-8 bytes.
#[no_mangle]
pub unsafe extern "C" fn vl_analyze(
    pcm: *const f32,
    n: usize,
    sample_rate: u32,
    req: *const u8,
    req_len: usize,
) -> *mut u8 {
    let pcm = std::slice::from_raw_parts(pcm, n);
    let req = std::str::from_utf8(std::slice::from_raw_parts(req, req_len)).unwrap_or("{}");
    let out = analyze_json(pcm, sample_rate, req);
    let mut buf = Vec::with_capacity(4 + out.len());
    buf.extend_from_slice(&(out.len() as u32).to_le_bytes());
    buf.extend_from_slice(out.as_bytes());
    let boxed = buf.into_boxed_slice();
    Box::into_raw(boxed) as *mut u8
}

/// # Safety
/// `p` must be a pointer returned by `vl_analyze` (not yet freed).
#[no_mangle]
pub unsafe extern "C" fn vl_free_result(p: *mut u8) {
    let len = u32::from_le_bytes([*p, *p.add(1), *p.add(2), *p.add(3)]) as usize + 4;
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, len)));
}

fn pack(out: String) -> *mut u8 {
    let mut buf = Vec::with_capacity(4 + out.len());
    buf.extend_from_slice(&(out.len() as u32).to_le_bytes());
    buf.extend_from_slice(out.as_bytes());
    Box::into_raw(buf.into_boxed_slice()) as *mut u8
}

/// Audio checks of a recording at its native rate (`checks::check_json`); result as `vl_analyze`.
///
/// # Safety
/// `pcm` must point to `n` f32 values (4-byte aligned, as returned by `vl_alloc`).
#[no_mangle]
pub unsafe extern "C" fn vl_check(pcm: *const f32, n: usize, sample_rate: u32) -> *mut u8 {
    pack(crate::checks::check_json(
        std::slice::from_raw_parts(pcm, n),
        sample_rate,
    ))
}

/// Passage quality (SNR from the aligner's silence, clipping, peak): request `{"speech":[[a,b]],"noise":[[a,b]]}`.
///
/// # Safety
/// As `vl_analyze`.
#[no_mangle]
pub unsafe extern "C" fn vl_quality(
    pcm: *const f32,
    n: usize,
    sample_rate: u32,
    req: *const u8,
    req_len: usize,
) -> *mut u8 {
    let req = std::str::from_utf8(std::slice::from_raw_parts(req, req_len)).unwrap_or("{}");
    pack(crate::checks::quality_json(
        std::slice::from_raw_parts(pcm, n),
        sample_rate,
        req,
    ))
}

/// Resample to `to` Hz with the crate's polyphase resampler; the result is `[u32 LE sample count][f32 LE samples]`
/// (free with `vl_free_result`'s sibling `vl_free_samples`, or read and call `vl_free_result` with the same layout:
/// the length prefix there counts bytes, so use `vl_free_result` only for JSON results).
///
/// # Safety
/// As `vl_analyze`.
#[no_mangle]
pub unsafe extern "C" fn vl_resample(pcm: *const f32, n: usize, from: u32, to: u32) -> *mut u8 {
    let x: Vec<f64> = std::slice::from_raw_parts(pcm, n).iter().map(|&v| v as f64).collect();
    let y = crate::resample::resample_to(&x, from, to);
    let mut buf = Vec::with_capacity(4 + 4 * y.len());
    buf.extend_from_slice(&(4 * y.len() as u32).to_le_bytes()); // byte count, as the JSON results: vl_free_result frees it
    for v in y {
        buf.extend_from_slice(&(v as f32).to_le_bytes());
    }
    Box::into_raw(buf.into_boxed_slice()) as *mut u8
}

/// The F0 track of the recording (the one `vl_analyze` summarises): `[u32 LE byte count][f32 LE per 10 ms frame]`,
/// 0 = unvoiced. Free with `vl_free_result`. Lets the app compute an interval for the median by resampling.
///
/// # Safety
/// As `vl_analyze`.
#[no_mangle]
pub unsafe extern "C" fn vl_f0_track(pcm: *const f32, n: usize, sample_rate: u32) -> *mut u8 {
    let x: Vec<f64> = std::slice::from_raw_parts(pcm, n).iter().map(|&v| v as f64).collect();
    let t = crate::f0::track_f0(&x, sample_rate);
    let mut buf = Vec::with_capacity(4 + 4 * t.f0.len());
    buf.extend_from_slice(&(4 * t.f0.len() as u32).to_le_bytes());
    for v in t.f0 {
        buf.extend_from_slice(&(v as f32).to_le_bytes());
    }
    Box::into_raw(buf.into_boxed_slice()) as *mut u8
}

/// The F0 track and pYIN's voicing probability per 10 ms frame, for live pitch: `[u32 LE byte count][f32 LE F0 per frame][f32 LE
/// voicing probability per frame]` (both halves the same length; F0 0 = unvoiced). Free with `vl_free_result`.
///
/// # Safety
/// As `vl_analyze`.
#[no_mangle]
pub unsafe extern "C" fn vl_f0_track_vp(pcm: *const f32, n: usize, sample_rate: u32) -> *mut u8 {
    let x: Vec<f64> = std::slice::from_raw_parts(pcm, n).iter().map(|&v| v as f64).collect();
    let t = crate::f0::track_f0(&x, sample_rate);
    let mut buf = Vec::with_capacity(4 + 8 * t.f0.len());
    buf.extend_from_slice(&(8 * t.f0.len() as u32).to_le_bytes());
    for v in t.f0.iter().chain(t.voiced_prob.iter()) {
        buf.extend_from_slice(&(*v as f32).to_le_bytes());
    }
    Box::into_raw(buf.into_boxed_slice()) as *mut u8
}

thread_local! {
    static BREATH: std::cell::RefCell<Option<crate::livebreath::LiveBreath>> = const { std::cell::RefCell::new(None) };
}

/// Start (or restart) the live breathiness of one microphone stream at `sample_rate`.
#[no_mangle]
pub extern "C" fn vl_breath_open(sample_rate: u32) {
    BREATH.with(|b| *b.borrow_mut() = Some(crate::livebreath::LiveBreath::new(sample_rate)));
}

/// Stop it and free its memory.
#[no_mangle]
pub extern "C" fn vl_breath_close() {
    BREATH.with(|b| *b.borrow_mut() = None);
}

/// Feed `n` microphone samples, then read. The app passes `nf` = 0 and the session tracks F0 itself; tests and research may give
/// `nf` pitch frames (F0 and voicing probability, 10 ms) instead. The result is the JSON
/// `{"value":dB|null,"too_noisy":bool|null,"speech_s":s}` as `vl_analyze` (free with `vl_free_result`); `null` before `vl_breath_open`.
///
/// # Safety
/// `pcm` points to `n` f32 values, `f0` and `vp` to `nf` f32 values each (all 4-byte aligned, as returned by `vl_alloc`).
#[no_mangle]
pub unsafe extern "C" fn vl_breath_push(pcm: *const f32, n: usize, f0: *const f32, vp: *const f32, nf: usize) -> *mut u8 {
    let out = BREATH.with(|b| {
        let mut b = b.borrow_mut();
        let Some(live) = b.as_mut() else {
            return "null".to_string();
        };
        live.push_audio(std::slice::from_raw_parts(pcm, n));
        // The app sends no frames (nf = 0): the session tracks F0 itself on its 16 kHz audio, as the study's offline track.
        if nf > 0 {
            live.push_frames(std::slice::from_raw_parts(f0, nf), std::slice::from_raw_parts(vp, nf));
        }
        let r = live.update();
        format!(
            "{{\"value\":{},\"too_noisy\":{},\"speech_s\":{}}}",
            r.value.map_or("null".to_string(), |x| x.to_string()),
            r.too_noisy.map_or("null", |x| if x { "true" } else { "false" }),
            r.speech_s
        )
    });
    pack(out)
}

/// Feed `n` microphone samples between readings (no reading): the session measures ahead what it can of the voiced run that was
/// open at the last reading (`LiveBreath::push_audio_ahead`), so that the reading itself (`vl_breath_push` with `n` = 0) has less to
/// do. The readings are the same as feeding everything to `vl_breath_push`.
///
/// # Safety
/// `pcm` points to `n` f32 values (4-byte aligned, as returned by `vl_alloc`).
#[no_mangle]
pub unsafe extern "C" fn vl_breath_audio(pcm: *const f32, n: usize) {
    BREATH.with(|b| {
        if let Some(live) = b.borrow_mut().as_mut() {
            live.push_audio_ahead(std::slice::from_raw_parts(pcm, n));
        }
    });
}

thread_local! {
    static RESO: std::cell::RefCell<Option<crate::livereso::LiveReso>> = const { std::cell::RefCell::new(None) };
}

/// Start (or restart) live resonance (`livereso`) of one stream (16 kHz).
#[no_mangle]
pub extern "C" fn vl_reso_open() {
    RESO.with(|r| *r.borrow_mut() = Some(crate::livereso::LiveReso::new()));
}

/// As `vl_reso_open` with another window (s) and no calibration (research: cost of 10, 20 and 30 s windows).
#[no_mangle]
pub extern "C" fn vl_reso_open_window(window_s: f64) {
    RESO.with(|r| *r.borrow_mut() = Some(crate::livereso::LiveReso::with_window(window_s, 0.0)));
}

/// Stop it and free its memory.
#[no_mangle]
pub extern "C" fn vl_reso_close() {
    RESO.with(|r| *r.borrow_mut() = None);
}

/// Feed `n` 16 kHz samples, `nf` finished pitch frames (F0 Hz, 10 ms) and `nl` finished vowel labels (fuse template index 0-9 in the
/// order AA AE AH AO EH ER IH IY UH UW, or -1), then read: JSON `{"scale":s|null,"chunks":n}` as `vl_analyze` (free with
/// `vl_free_result`); `null` before `vl_reso_open`.
///
/// # Safety
/// `pcm` points to `n` f32 values, `f0` to `nf` f32 values, `labels` to `nl` i32 values (4-byte aligned, as returned by `vl_alloc`).
#[no_mangle]
pub unsafe extern "C" fn vl_reso_push(
    pcm: *const f32,
    n: usize,
    f0: *const f32,
    nf: usize,
    labels: *const i32,
    nl: usize,
) -> *mut u8 {
    let out = RESO.with(|r| {
        let mut r = r.borrow_mut();
        let Some(live) = r.as_mut() else {
            return "null".to_string();
        };
        live.push_audio(std::slice::from_raw_parts(pcm, n));
        live.push_f0(std::slice::from_raw_parts(f0, nf));
        let lab: Vec<Option<usize>> = std::slice::from_raw_parts(labels, nl)
            .iter()
            .map(|&v| (0..10).contains(&v).then_some(v as usize))
            .collect();
        live.push_labels(&lab);
        let rd = live.update();
        let scale = rd.scale.map_or("null".to_string(), |x| format!("{x}"));
        format!("{{\"scale\":{},\"chunks\":{}}}", scale, rd.chunks)
    });
    pack(out)
}

thread_local! {
    static VOWELS: std::cell::RefCell<Option<crate::livevowel::VowelMeter>> = const { std::cell::RefCell::new(None) };
}

/// Start (or restart) single-vowel resonance (`livevowel`) of one stream (16 kHz).
#[no_mangle]
pub extern "C" fn vl_vowel_open() {
    VOWELS.with(|r| *r.borrow_mut() = Some(crate::livevowel::VowelMeter::new()));
}

/// Stop it and free its memory.
#[no_mangle]
pub extern "C" fn vl_vowel_close() {
    VOWELS.with(|r| *r.borrow_mut() = None);
}

/// Feed `n` 16 kHz samples and `nf` finished pitch frames (F0 Hz, 10 ms), then measure `np` pieces of vowels (`lv_pieces_copy` of crates/align:
/// vowel index, first label frame, end frame, piece, hold): JSON array, per piece `{"value":ln,"formants":ln|null,"harmonics":ln,"f0":Hz}` or `null`
/// (too little of it voiced), as `vl_analyze` (free with `vl_free_result`); `null` before `vl_vowel_open`.
///
/// # Safety
/// `pcm` points to `n` f32 values, `f0` to `nf` f32 values, `pieces` to `5 np` i32 values (4-byte aligned, as returned by `vl_alloc`).
#[no_mangle]
pub unsafe extern "C" fn vl_vowel_push(pcm: *const f32, n: usize, f0: *const f32, nf: usize, pieces: *const i32, np: usize) -> *mut u8 {
    let out = VOWELS.with(|r| {
        let mut r = r.borrow_mut();
        let Some(m) = r.as_mut() else { return "null".to_string() };
        m.push(std::slice::from_raw_parts(pcm, n), std::slice::from_raw_parts(f0, nf));
        let v: Vec<String> = std::slice::from_raw_parts(pieces, 5 * np)
            .chunks_exact(5)
            .map(|p| {
                let ok = (0..10).contains(&p[0]) && p[1] >= 0 && p[2] > p[1];
                match ok.then(|| m.value(p[0] as usize, p[1] as usize, p[2] as usize)).flatten() {
                    Some(v) => {
                        let f = v.formants.map_or("null".to_string(), |x| format!("{x}"));
                        format!("{{\"value\":{},\"formants\":{f},\"harmonics\":{},\"f0\":{}}}", v.value, v.harmonics, v.f0)
                    }
                    None => "null".into(),
                }
            })
            .collect();
        format!("[{}]", v.join(","))
    });
    pack(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn f0_track_vp_returns_the_same_f0_and_a_probability_per_frame() {
        let fs = 16000u32;
        let x: Vec<f32> = (0..fs as usize)
            .map(|i| ((2.0 * std::f64::consts::PI * 150.0 * i as f64 / fs as f64).sin() * 0.1) as f32)
            .collect();
        let read = |r: *mut u8| {
            let n = u32::from_le_bytes(unsafe { [*r, *r.add(1), *r.add(2), *r.add(3)] }) as usize / 4;
            let v: Vec<f32> = (0..n)
                .map(|i| f32::from_le_bytes(unsafe { [*r.add(4 + 4 * i), *r.add(5 + 4 * i), *r.add(6 + 4 * i), *r.add(7 + 4 * i)] }))
                .collect();
            unsafe { vl_free_result(r) };
            v
        };
        let f0 = read(unsafe { vl_f0_track(x.as_ptr(), x.len(), fs) });
        let both = read(unsafe { vl_f0_track_vp(x.as_ptr(), x.len(), fs) });
        assert_eq!(both.len(), 2 * f0.len());
        assert_eq!(&both[..f0.len()], &f0[..]);
        assert!(both[f0.len()..].iter().all(|p| (0.0..=1.0).contains(p)));
        assert!(both[f0.len() + 50] > 0.5, "{}", both[f0.len() + 50]);
    }

    #[test]
    fn f0_track_median_matches_the_analysis_summary() {
        let fs = 16000u32;
        let x: Vec<f32> = (0..fs as usize * 2)
            .map(|i| {
                let t = i as f64 / fs as f64;
                (0..10)
                    .map(|k| (2.0 * std::f64::consts::PI * 180.0 * (k + 1) as f64 * t).sin() / (k + 1) as f64)
                    .sum::<f64>() as f32
                    * 0.1
            })
            .collect();
        let r = unsafe { vl_f0_track(x.as_ptr(), x.len(), fs) };
        let n = u32::from_le_bytes(unsafe { [*r, *r.add(1), *r.add(2), *r.add(3)] }) as usize / 4;
        let v: Vec<f32> = (0..n)
            .map(|i| {
                f32::from_le_bytes(unsafe {
                    [
                        *r.add(4 + 4 * i),
                        *r.add(5 + 4 * i),
                        *r.add(6 + 4 * i),
                        *r.add(7 + 4 * i),
                    ]
                })
            })
            .collect();
        unsafe { vl_free_result(r) };
        let mut voiced: Vec<f64> = v.iter().filter(|f| **f > 0.0).map(|f| *f as f64).collect();
        voiced.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let med = voiced[voiced.len() / 2];
        let a = crate::analysis::analyze_json(&x, fs, "{\"cpps\":false,\"bootstrap\":0}");
        let j = crate::json::parse(&a).unwrap();
        let m = j
            .get("f0")
            .and_then(|f| f.get("median_hz"))
            .and_then(crate::json::Value::as_f64)
            .unwrap();
        assert!((med - m).abs() < 1.0, "{med} vs {m}");
        assert!((m - 180.0).abs() < 3.0, "{m}");
    }

    /// As the app calls it (`app/src/lib/dsp.ts`, `breathPush`: null frame pointers, `nf` = 0): the session keeps tracking F0 itself
    /// and reads a vowel. Fails if the empty frames are pushed (that turns the session's own tracking off).
    #[test]
    fn a_breath_push_with_no_frames_leaves_the_session_tracking_itself() {
        let fs = 16000usize;
        // 1 s of faint noise (the pause the noise figure needs), then 3 s of a 150 Hz harmonic vowel over it
        let mut st: u64 = 5;
        let x: Vec<f32> = (0..4 * fs)
            .map(|i| {
                st ^= st << 13;
                st ^= st >> 7;
                st ^= st << 17;
                let t = i as f64 / fs as f64;
                let v: f64 = (1..=10).map(|h| (2.0 * std::f64::consts::PI * 150.0 * h as f64 * t).sin() / h as f64).sum();
                ((st % 2001) as f64 / 1000.0 - 1.0) as f32 * 0.001 + if i >= fs { (v * 0.05) as f32 } else { 0.0 }
            })
            .collect();
        vl_breath_open(fs as u32);
        let mut last = String::new();
        for b in x.chunks(fs / 5) {
            // SAFETY: `b` holds `b.len()` f32 values; no frames are read with `nf` = 0; the result is freed once read
            last = unsafe {
                let p = vl_breath_push(b.as_ptr(), b.len(), std::ptr::null(), std::ptr::null(), 0);
                let len = u32::from_le_bytes(*(p as *const [u8; 4])) as usize;
                let s = String::from_utf8(std::slice::from_raw_parts(p.add(4), len).to_vec()).unwrap();
                vl_free_result(p);
                s
            };
        }
        vl_breath_close();
        assert!(last.starts_with("{\"value\":") && !last.contains("\"value\":null"), "{last}");
    }
}
