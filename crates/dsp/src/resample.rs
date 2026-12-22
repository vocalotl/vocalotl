//! Rational polyphase resampler that reproduces `scipy.signal.resample_poly` (Kaiser beta 5, 10 zero crossings).

fn gcd(a: u64, b: u64) -> u64 {
    if b == 0 {
        a
    } else {
        gcd(b, a % b)
    }
}

/// Modified Bessel function I0 (series).
fn i0(x: f64) -> f64 {
    let mut sum = 1.0;
    let mut term = 1.0;
    let q = x * x / 4.0;
    for k in 1..200 {
        term *= q / (k as f64 * k as f64);
        sum += term;
        if term < 1e-17 * sum {
            break;
        }
    }
    sum
}

/// `scipy.signal.firwin(n, 1/max_rate, window=('kaiser', 5.0))`, DC gain 1.
fn firwin_kaiser(n: usize, cutoff: f64, beta: f64) -> Vec<f64> {
    let alpha = 0.5 * (n as f64 - 1.0);
    let mut h = vec![0.0; n];
    let i0b = i0(beta);
    for (i, hv) in h.iter_mut().enumerate() {
        let m = i as f64 - alpha;
        let arg = std::f64::consts::PI * cutoff * m;
        let sinc = if arg == 0.0 { 1.0 } else { arg.sin() / arg };
        let r = if alpha == 0.0 { 0.0 } else { m / alpha };
        let win = i0(beta * (1.0 - r * r).max(0.0).sqrt()) / i0b;
        *hv = cutoff * sinc * win;
    }
    let s: f64 = h.iter().sum();
    for v in &mut h {
        *v /= s;
    }
    h
}

/// Resample `x` by `up/down` (zero-phase, zero padded edges, output length ceil(n*up/down)).
pub fn resample_poly(x: &[f64], up: usize, down: usize) -> Vec<f64> {
    if up == down {
        return x.to_vec();
    }
    resample_poly_h(x, up, down, &poly_h(up, down))
}

/// The filter of [`resample_poly`] by `up/down` (`up != down`).
fn poly_h(up: usize, down: usize) -> Vec<f64> {
    let half = 10 * up.max(down);
    let mut h = firwin_kaiser(2 * half + 1, 1.0 / up.max(down) as f64, 5.0);
    for v in &mut h {
        *v *= up as f64;
    }
    h
}

/// (up, down, filter) of [`resample_to`] from `fs_in` to `fs_out` (different rates), for [`resample_poly_h`]: the filter designed once.
pub fn poly_filter(fs_in: u32, fs_out: u32) -> (usize, usize, Vec<f64>) {
    let g = gcd(fs_in as u64, fs_out as u64) as usize;
    let (up, down) = (fs_out as usize / g, fs_in as usize / g);
    (up, down, poly_h(up, down))
}

/// [`resample_poly`] with its filter `h` (from [`poly_filter`]).
pub fn resample_poly_h(x: &[f64], up: usize, down: usize, h: &[f64]) -> Vec<f64> {
    let half = 10 * up.max(down);
    let n = x.len();
    let n_out = (n * up).div_ceil(down);
    let mut y = vec![0.0; n_out];
    for (m, ym) in y.iter_mut().enumerate() {
        let center = m * down + half; // index in the upsampled, full convolution
        let mut acc = 0.0;
        let mut k = center % up;
        // a tap past `center` would reach input before the start (zero padding); taps longer than `center` exist near the start
        while k < h.len() && k <= center {
            let idx = (center - k) / up;
            if idx < n {
                acc += h[k] * x[idx];
            }
            k += up;
        }
        *ym = acc;
    }
    y
}

/// [`resample_to`] on a stream: samples go in by `push` in blocks of any size, and the output is the same as `resample_to` of
/// everything pushed so far, except that each output sample waits for the input its filter reaches (under 1 ms of look-ahead).
pub struct StreamResampler {
    up: usize,
    down: usize,
    half: usize,
    h: Vec<f64>,
    /// Input kept, from absolute index `x0`.
    buf: Vec<f64>,
    x0: usize,
    /// Next output index.
    m: usize,
}

impl StreamResampler {
    pub fn new(fs_in: u32, fs_out: u32) -> StreamResampler {
        let g = gcd(fs_in as u64, fs_out as u64) as usize;
        let (up, down) = (fs_out as usize / g, fs_in as usize / g);
        let half = 10 * up.max(down);
        let mut h = if up == down { vec![1.0] } else { firwin_kaiser(2 * half + 1, 1.0 / up.max(down) as f64, 5.0) };
        for v in &mut h {
            *v *= up as f64;
        }
        let half = if up == down { 0 } else { half };
        StreamResampler { up, down, half, h, buf: vec![], x0: 0, m: 0 }
    }

    /// Add input; returns the output samples that are now complete.
    pub fn push(&mut self, x: &[f32]) -> Vec<f32> {
        if self.up == self.down {
            return x.to_vec();
        }
        self.buf.extend(x.iter().map(|&v| v as f64));
        let n = self.x0 + self.buf.len();
        let mut out = vec![];
        loop {
            let center = self.m * self.down + self.half;
            if center / self.up >= n {
                break;
            }
            let k0 = center % self.up;
            let mut acc = 0.0;
            let mut k = k0;
            while k < self.h.len() && k <= center {
                let idx = (center - k) / self.up;
                if idx >= self.x0 {
                    acc += self.h[k] * self.buf[idx - self.x0];
                }
                k += self.up;
            }
            out.push(acc as f32);
            self.m += 1;
        }
        // the next output reaches back to index (center - (len - 1)) / up
        let low = (self.m * self.down + self.half).saturating_sub(self.h.len() - 1) / self.up;
        if low > self.x0 + 4096 {
            self.buf.drain(..low - self.x0);
            self.x0 = low;
        }
        out
    }
}

/// Resample from `fs_in` to `fs_out` (both integer Hz).
pub fn resample_to(x: &[f64], fs_in: u32, fs_out: u32) -> Vec<f64> {
    let g = gcd(fs_in as u64, fs_out as u64) as usize;
    resample_poly(x, fs_out as usize / g, fs_in as usize / g)
}

#[cfg(test)]
mod stream_tests {
    use super::*;

    #[test]
    fn resample_poly_is_the_filtered_zero_stuffed_input_from_the_first_sample_to_the_last() {
        for (up, down) in [(1usize, 3usize), (3, 1), (2, 3), (160, 441), (441, 160)] {
            let half = 10 * up.max(down);
            let h = firwin_kaiser(2 * half + 1, 1.0 / up.max(down) as f64, 5.0);
            for n in [0usize, 1, 7, 500] {
                let x: Vec<f64> = (0..n).map(|i| (i as f64 * 0.7).sin() + 0.25).collect();
                let y = resample_poly(&x, up, down);
                assert_eq!(y.len(), (n * up).div_ceil(down));
                for (m, &got) in y.iter().enumerate() {
                    // input i sits at i * up after zero stuffing; the filter is centred on m * down
                    let want: f64 = x.iter().enumerate().filter_map(|(i, &v)| h.get((m * down + half).checked_sub(i * up)?).map(|&t| t * up as f64 * v)).sum();
                    assert!((got - want).abs() < 1e-12, "{up}/{down}, n {n}, m {m}: {got} != {want}");
                }
            }
        }
    }

    #[test]
    fn stream_resampler_gives_resample_to_in_any_blocks() {
        for (fi, fo) in [(48000u32, 16000u32), (44100, 16000), (16000, 16000), (32000, 16000)] {
            let x: Vec<f32> = (0..fi as usize * 2).map(|i| ((i as f64 * 0.013).sin() * 0.5 + (i as f64 * 0.31).sin() * 0.2) as f32).collect();
            let want = resample_to(&x.iter().map(|&v| v as f64).collect::<Vec<_>>(), fi, fo);
            let mut r = StreamResampler::new(fi, fo);
            let mut got = vec![];
            for b in x.chunks(128) {
                got.extend(r.push(b));
            }
            // all but the last millisecond (the filter's look-ahead) is out
            assert!(got.len() <= want.len() && want.len() - got.len() <= fo as usize / 1000, "{fi}: {} of {}", got.len(), want.len());
            let worst = got.iter().zip(&want).fold(0f64, |m, (a, b)| m.max((*a as f64 - b).abs()));
            assert!(worst < 1e-6, "{fi}: {worst}");
        }
    }
}
