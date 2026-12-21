//! WASM exports for the cost bench (criterion 9 of `docs/research/prereg-live-vq.md`): `vq_alloc(n)` gives a buffer for n f32 samples
//! (16 kHz); `vq_start(n, cand, ceiling)` tracks F0 over the buffer and finds the voiced chunks (untimed: the live pitch tracker already
//! runs); each `vq_tick()` is one 100 ms update of candidate `cand` (index into `livevq::candidates`) with windows 1, 3 and 6 s and
//! returns 1, or 0 after the end of the stream. The bench times every tick from JavaScript.
use std::cell::RefCell;
use vocalotl_dsp::f0::{track_f0, F0Track};
use vocalotl_dsp::livevq::{candidates, Stepper};

const FS: u32 = 16000;

struct State {
    buf: Vec<f32>,
    f0: Option<&'static F0Track>,
    run: Option<Stepper<'static>>,
}

thread_local! {
    static S: RefCell<State> = RefCell::new(State { buf: vec![], f0: None, run: None });
}

#[no_mangle]
pub extern "C" fn vq_alloc(n: usize) -> *mut f32 {
    S.with(|s| {
        let mut s = s.borrow_mut();
        s.run = None;
        s.buf = vec![0.0; n];
        s.buf.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn vq_start(n: usize, cand: usize, ceiling: f64) -> i32 {
    S.with(|s| {
        let mut s = s.borrow_mut();
        s.run = None;
        let n = n.min(s.buf.len());
        let x: Vec<f64> = s.buf[..n].iter().map(|&v| v as f64).collect();
        // leaked once per start: the bench runs a handful of times
        let f0: &'static F0Track = Box::leak(Box::new(track_f0(&x, FS)));
        s.f0 = Some(f0);
        let Some((_, spec)) = candidates(ceiling).into_iter().nth(cand) else {
            return 0;
        };
        let pcm = s.buf[..n].to_vec();
        s.run = Some(Stepper::new(&pcm, FS, f0, spec, &[1.0, 3.0, 6.0], 0.1));
        1
    })
}

#[no_mangle]
pub extern "C" fn vq_tick() -> i32 {
    S.with(|s| match s.borrow_mut().run.as_mut().and_then(|r| r.step()) {
        Some(_) => 1,
        None => 0,
    })
}

#[no_mangle]
pub extern "C" fn vq_candidates() -> i32 {
    candidates(5000.0).len() as i32
}
