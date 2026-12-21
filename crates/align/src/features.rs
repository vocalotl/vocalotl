//! Log-mel front-end (mirrored exactly by train/feats.py).
//! 16 kHz, 25 ms periodic Hann (400 samples), hop 10 ms, no centring (frame t covers [160 t, 160 t + 400)),
//! 512-point FFT, power spectrum, 40 HTK mel bands 60-7600 Hz (triangular, unnormalised), natural log of (power + 1e-6).
//! Then (as Whisper does) the dynamic range is limited: values are clamped to at least `range` nats below the
//! 99.9th percentile of all values of the recording, so dead bands (band-limited phones, codec holes) become constant.
//! Finally each band's mean over the recording is removed (gain and channel invariance) and the result is divided by one
//! global `scale` that was fitted on the training features (a single number stored in the model file).
//! Frame t is centred at 10 ms * t + 12.5 ms.
use std::f32::consts::PI;

pub const NMEL: usize = 40;
pub const NFFT: usize = 512;
pub const WIN: usize = 400;
pub const HOP: usize = 160;
const PCTL: f64 = 0.999;

pub struct FrontEnd {
    fb: Vec<f32>,
    hann: Vec<f32>,
    twid: Vec<(f32, f32)>,
}

pub fn n_frames(n_samples: usize) -> usize {
    if n_samples < WIN {
        0
    } else {
        1 + (n_samples - WIN) / HOP
    }
}

fn mel_fb() -> Vec<f32> {
    let mel = |f: f64| 2595.0 * (1.0 + f / 700.0).log10();
    let inv = |m: f64| 700.0 * (10f64.powf(m / 2595.0) - 1.0);
    let (lo, hi) = (mel(60.0), mel(7600.0));
    let pts: Vec<f64> = (0..NMEL + 2).map(|i| inv(lo + (hi - lo) * i as f64 / (NMEL + 1) as f64)).collect();
    let nb = NFFT / 2 + 1;
    let mut fb = vec![0f32; NMEL * nb];
    for i in 0..NMEL {
        let (l, c, r) = (pts[i], pts[i + 1], pts[i + 2]);
        for j in 0..nb {
            let f = j as f64 * 16000.0 / NFFT as f64;
            let v = ((f - l) / (c - l)).min((r - f) / (r - c)).max(0.0);
            fb[i * nb + j] = v as f32;
        }
    }
    fb
}

fn fft(re: &mut [f32], im: &mut [f32], tw: &[(f32, f32)]) {
    let n = re.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut len = 2;
    while len <= n {
        let step = n / len;
        for s in (0..n).step_by(len) {
            for k in 0..len / 2 {
                let (c, sn) = tw[k * step];
                let (a, b) = (s + k, s + k + len / 2);
                let (tr, ti) = (re[b] * c - im[b] * sn, re[b] * sn + im[b] * c);
                re[b] = re[a] - tr;
                im[b] = im[a] - ti;
                re[a] += tr;
                im[a] += ti;
            }
        }
        len <<= 1;
    }
}

impl Default for FrontEnd {
    fn default() -> Self {
        Self::new()
    }
}

impl FrontEnd {
    pub fn new() -> Self {
        let hann = (0..WIN).map(|i| 0.5 - 0.5 * (2.0 * PI * i as f32 / WIN as f32).cos()).collect();
        let twid = (0..NFFT / 2)
            .map(|i| {
                let a = -2.0 * PI * i as f32 / NFFT as f32;
                (a.cos(), a.sin())
            })
            .collect();
        FrontEnd { fb: mel_fb(), hann, twid }
    }

    /// Raw log-mel (T x NMEL), no normalisation.
    pub fn raw_logmel(&self, x: &[f32]) -> Vec<f32> {
        let t = n_frames(x.len());
        let nb = NFFT / 2 + 1;
        let mut feat = vec![0f32; t * NMEL];
        let (mut re, mut im) = (vec![0f32; NFFT], vec![0f32; NFFT]);
        for ti in 0..t {
            re.iter_mut().for_each(|v| *v = 0.0);
            im.iter_mut().for_each(|v| *v = 0.0);
            for i in 0..WIN {
                re[i] = x[ti * HOP + i] * self.hann[i];
            }
            fft(&mut re, &mut im, &self.twid);
            for b in 0..NMEL {
                let f = &self.fb[b * nb..(b + 1) * nb];
                let mut s = 0f32;
                for j in 0..nb {
                    s += f[j] * (re[j] * re[j] + im[j] * im[j]);
                }
                feat[ti * NMEL + b] = (s + 1e-6).ln();
            }
        }
        feat
    }

    /// Normalised features (T x NMEL): range clamp, per-band mean removal, global scale.
    pub fn features(&self, x: &[f32], range: f32, scale: f32) -> Vec<f32> {
        let mut feat = self.raw_logmel(x);
        let t = feat.len() / NMEL;
        if t == 0 {
            return feat;
        }
        let mut sorted = feat.clone();
        let k = ((sorted.len() - 1) as f64 * PCTL).floor() as usize;
        let (_, kth, _) = sorted.select_nth_unstable_by(k, |a, b| a.partial_cmp(b).unwrap());
        let floor = *kth - range;
        for v in feat.iter_mut() {
            if *v < floor {
                *v = floor;
            }
        }
        for b in 0..NMEL {
            let mut mu = 0f64;
            for ti in 0..t {
                mu += feat[ti * NMEL + b] as f64;
            }
            mu /= t as f64;
            for ti in 0..t {
                feat[ti * NMEL + b] = (feat[ti * NMEL + b] - mu as f32) / scale;
            }
        }
        feat
    }
}

/// Log-mel features as audio arrives (live tracking). The raw log-mel frames are kept; each new frame is normalised once, when it
/// is taken, with the statistics of all frames so far: the clamp floor `range` below their 99.9th percentile (a 0.01-nat
/// histogram) and the band means of the clamped values, over all frames or (`loud`) only over frames whose mean log-mel is
/// within 30 dB (6.91 nats) of the loudest frame so far.
pub struct FeatStream {
    pend: Vec<f32>,   // samples not yet consumed (a frame needs WIN, the hop is HOP)
    raw: Vec<f32>,    // raw log-mel of every frame so far
    level: Vec<f32>,  // mean raw log-mel per frame
    hist: Vec<u32>,
    taken: usize,
    pub loud: bool,
}

const H_LO: f32 = -30.0;
const H_STEP: f32 = 0.01;
const H_N: usize = 6000;

impl FeatStream {
    pub fn new(loud: bool) -> FeatStream {
        FeatStream { pend: vec![], raw: vec![], level: vec![], hist: vec![0; H_N], taken: 0, loud }
    }

    pub fn frames(&self) -> usize {
        self.level.len()
    }

    pub fn taken(&self) -> usize {
        self.taken
    }

    /// Append audio; computes the raw log-mel of every frame that is now complete.
    pub fn push(&mut self, fe: &FrontEnd, x: &[f32]) {
        self.pend.extend_from_slice(x);
        let n = n_frames(self.pend.len());
        if n == 0 {
            return;
        }
        let used = n * HOP;
        let need = (n - 1) * HOP + WIN;
        let r = fe.raw_logmel(&self.pend[..need]);
        for f in r.chunks(NMEL) {
            for &v in f {
                let b = (((v - H_LO) / H_STEP) as isize).clamp(0, H_N as isize - 1) as usize;
                self.hist[b] += 1;
            }
            self.level.push(f.iter().sum::<f32>() / NMEL as f32);
        }
        self.raw.extend_from_slice(&r);
        self.pend.drain(..used);
    }

    /// Normalise and return the frames not yet taken (n x NMEL), with the statistics of all frames so far.
    pub fn take(&mut self, range: f32, scale: f32) -> Vec<f32> {
        let t = self.frames();
        if t == self.taken {
            return vec![];
        }
        let total = (t * NMEL) as u64;
        let k = ((total - 1) as f64 * PCTL).floor() as u64;
        let (mut acc, mut bin) = (0u64, 0usize);
        for (i, &c) in self.hist.iter().enumerate() {
            acc += c as u64;
            if acc > k {
                bin = i;
                break;
            }
        }
        let floor = H_LO + (bin as f32 + 0.5) * H_STEP - range;
        let top = self.level.iter().cloned().fold(f32::MIN, f32::max);
        let mut mu = [0f64; NMEL];
        let mut cnt = 0f64;
        for (ti, f) in self.raw.chunks(NMEL).enumerate() {
            if self.loud && self.level[ti] < top - 6.91 {
                continue;
            }
            cnt += 1.0;
            for b in 0..NMEL {
                mu[b] += f[b].max(floor) as f64;
            }
        }
        let mut out = Vec::with_capacity((t - self.taken) * NMEL);
        for ti in self.taken..t {
            for b in 0..NMEL {
                out.push((self.raw[ti * NMEL + b].max(floor) - (mu[b] / cnt) as f32) / scale);
            }
        }
        self.taken = t;
        out
    }
}
