//! Dilated residual CNN phone classifier (int8 weights, f32 maths) and the model file format.
//!
//! File `align.bin` (little endian):
//!   i32 magic 0x434e4e32 ("CNN2"), i32 n_layers, n_layers x (cout, cin, k, dilation, kind) as i32,
//!   i32 n_classes, f32 range (nats), f32 scale, n_classes x f32 log prior,
//!   per layer: cout x f32 scale, cout x f32 bias, then int8 weights laid out (K, Cin, Cout).
//! Layer kinds: 0 = conv + ReLU, 1 = residual (h = h + ReLU(conv h)), 2 = linear output (log-softmax follows).
//! Format CNN3 (live vowel labeller, `train/train_live.py`): magic 0x434e4e33, each layer has a sixth i32 `right` (look-ahead frames of the
//! layer; left padding dil (k-1) - right), and an i32 normalisation kind follows n_classes (0 = whole recording, 1 = causal,
//! `features::CausalNorm`). CNN2 layers are centred (right = dil (k-1) / 2) with normalisation 0.
//! Format CNN4 (whole-vowel labeller, `train/train_vowel3.py`): as CNN3 plus layer kind 3 = separable residual (h = h + ReLU(P (D h)), D one
//! dilated filter of k taps per channel, P a full matrix; its depthwise part, cin x f32 scale and int8 (K, C), comes before the usual scale, bias
//! and weights of P with k = 1), and normalisation 2 (`features::CausalNorm2`), whose 40 x f32 prior shape follows the log prior.
use crate::features::{FrontEnd, NMEL};

pub const MAGIC: i32 = 0x434e4e32;
pub const MAGIC3: i32 = 0x434e4e33;
pub const MAGIC4: i32 = 0x434e4e34;

pub struct Layer {
    pub cout: usize,
    pub cin: usize,
    pub k: usize,
    pub dil: usize,
    pub kind: i32,
    /// Look-ahead frames (inputs after the output frame); the layer uses dil (k-1) - right frames before it.
    pub right: usize,
    pub bias: Vec<f32>,
    pub w: Vec<f32>, // (K, Cin, Cout), dequantised once at load
    /// Depthwise filters (K, C) of a separable layer (kind 3; `w` is then (1, Cin, Cout)), else empty.
    pub dw: Vec<f32>,
}

pub struct Model {
    pub layers: Vec<Layer>,
    pub ncls: usize,
    pub range: f32,
    pub scale: f32,
    pub log_prior: Vec<f32>,
    /// Feature normalisation: 0 = over the whole recording (`FrontEnd::features`), 1 = causal (`CausalNorm`), 2 = causal with a prior
    /// (`CausalNorm2`).
    pub norm: i32,
    /// Prior spectral shape of normalisation 2 (NMEL values), else empty.
    pub shape: Vec<f32>,
    pub fe: FrontEnd,
}

fn rd_i(b: &[u8], o: usize) -> Result<i32, String> {
    b.get(o..o + 4).map(|s| i32::from_le_bytes([s[0], s[1], s[2], s[3]])).ok_or_else(|| "model file truncated".to_string())
}
fn rd_f(b: &[u8], o: usize) -> Result<f32, String> {
    b.get(o..o + 4).map(|s| f32::from_le_bytes([s[0], s[1], s[2], s[3]])).ok_or_else(|| "model file truncated".to_string())
}

impl Model {
    pub fn load(b: &[u8]) -> Result<Model, String> {
        let magic = rd_i(b, 0)?;
        if magic != MAGIC && magic != MAGIC3 && magic != MAGIC4 {
            return Err("bad magic".into());
        }
        let v3 = magic != MAGIC;
        let n = rd_i(b, 4)? as usize;
        if n == 0 || n > 64 {
            return Err("bad layer count".into());
        }
        let mut dims = vec![];
        let mut o = 8;
        for _ in 0..n {
            let g = |i: usize| rd_i(b, o + 4 * i).map(|v| v as usize);
            let (k, d) = (g(2)?, g(3)?);
            let right = if v3 { g(5)? } else { d * k.saturating_sub(1) / 2 };
            if k == 0 || right > d * (k - 1) {
                return Err("bad layer padding".into());
            }
            let kind = rd_i(b, o + 16)?;
            if kind == 3 && (magic != MAGIC4 || g(0)? != g(1)?) {
                return Err("bad separable layer".into());
            }
            dims.push((g(0)?, g(1)?, k, d, kind, right));
            o += if v3 { 24 } else { 20 };
        }
        let ncls = rd_i(b, o)? as usize;
        o += 4;
        let norm = if v3 {
            o += 4;
            rd_i(b, o - 4)?
        } else {
            0
        };
        let range = rd_f(b, o)?;
        let scale = rd_f(b, o + 4)?;
        o += 8;
        let mut log_prior = Vec::with_capacity(ncls);
        for i in 0..ncls {
            log_prior.push(rd_f(b, o + 4 * i)?);
        }
        o += 4 * ncls;
        let shape = if norm == 2 { (0..NMEL).map(|i| rd_f(b, o + 4 * i)).collect::<Result<Vec<f32>, _>>()? } else { vec![] };
        o += 4 * shape.len();
        let mut layers = vec![];
        for &(cout, cin, k, dil, kind, right) in &dims {
            let mut dw = vec![];
            if kind == 3 {
                let sc: Vec<f32> = (0..cin).map(|i| rd_f(b, o + 4 * i)).collect::<Result<_, _>>()?;
                o += 4 * cin;
                let raw = b.get(o..o + k * cin).ok_or("model file truncated")?;
                dw = raw.iter().enumerate().map(|(i, &q)| (q as i8) as f32 * sc[i % cin]).collect();
                o += k * cin;
            }
            let sc: Vec<f32> = (0..cout).map(|i| rd_f(b, o + 4 * i)).collect::<Result<_, _>>()?;
            o += 4 * cout;
            let bias: Vec<f32> = (0..cout).map(|i| rd_f(b, o + 4 * i)).collect::<Result<_, _>>()?;
            o += 4 * cout;
            let nw = if kind == 3 { 1 } else { k } * cin * cout;
            let raw = b.get(o..o + nw).ok_or("model file truncated")?;
            let w: Vec<f32> = raw.iter().enumerate().map(|(i, &q)| (q as i8) as f32 * sc[i % cout]).collect();
            o += nw;
            layers.push(Layer { cout, cin, k, dil, kind, right, bias, w, dw });
        }
        if layers[0].cin != NMEL || layers[n - 1].cout != ncls {
            return Err("model dimensions do not match the front-end".into());
        }
        Ok(Model { layers, ncls, range, scale, log_prior, norm, shape, fe: FrontEnd::new() })
    }

    /// Look-ahead of the whole network in frames (sum over layers).
    pub fn lookahead(&self) -> usize {
        self.layers.iter().map(|l| l.right).sum()
    }

    /// Convolution, same length (left padding dil (k-1) - right, right padding `right`), dilation d, optional ReLU and residual add. x, y: (T, C) row-major.
    /// For each frame the non-zero inputs of the kernel window are listed once (in tap, then channel order); each tile of output channels
    /// then runs through that list with its accumulators in registers. Every output channel still adds the same products to the bias in the
    /// same order (taps ascending, channels ascending, zeros skipped), so the result is the same as the plain loop nest.
    fn conv(l: &Layer, x: &[f32], t: usize, relu: bool, resid: Option<&[f32]>, y: &mut [f32]) {
        let pad = (l.dil * (l.k - 1) - l.right) as isize;
        let mut nz: Vec<(usize, f32)> = Vec::with_capacity(l.k * l.cin);
        for ti in 0..t {
            nz.clear();
            for kk in 0..l.k {
                let src = ti as isize + (kk * l.dil) as isize - pad;
                if src < 0 || src >= t as isize {
                    continue;
                }
                let xs = &x[src as usize * l.cin..(src as usize + 1) * l.cin];
                for (ci, &xv) in xs.iter().enumerate() {
                    if xv == 0.0 {
                        continue;
                    }
                    nz.push(((kk * l.cin + ci) * l.cout, xv));
                }
            }
            let row = &mut y[ti * l.cout..(ti + 1) * l.cout];
            let mut co0 = 0;
            while co0 < l.cout {
                let left = l.cout - co0;
                if left >= 32 {
                    Self::tile::<32>(l, &nz, co0, row);
                    co0 += 32;
                } else if left >= 8 {
                    Self::tile::<8>(l, &nz, co0, row);
                    co0 += 8;
                } else {
                    Self::tile::<1>(l, &nz, co0, row);
                    co0 += 1;
                }
            }
            if relu {
                for v in row.iter_mut() {
                    if *v < 0.0 {
                        *v = 0.0;
                    }
                }
            }
            if let Some(r) = resid {
                for co in 0..l.cout {
                    row[co] += r[ti * l.cout + co];
                }
            }
        }
    }

    #[inline(always)]
    fn tile<const B: usize>(l: &Layer, nz: &[(usize, f32)], co0: usize, row: &mut [f32]) {
        let mut acc = [0f32; B];
        acc.copy_from_slice(&l.bias[co0..co0 + B]);
        for &(off, xv) in nz {
            let w = &l.w[off + co0..off + co0 + B];
            for j in 0..B {
                acc[j] += xv * w[j];
            }
        }
        row[co0..co0 + B].copy_from_slice(&acc);
    }

    /// Features (T x NMEL) -> log posteriors (T x ncls).
    pub fn forward(&self, feat: &[f32]) -> Vec<f32> {
        if self.layers.iter().any(|l| l.kind == 3) {
            let mut s = CnnStream::new(self);
            let mut out = s.push(self, feat);
            out.extend(s.finish(self));
            return out;
        }
        let t = feat.len() / NMEL;
        let w = self.layers[0].cout;
        let mut h = vec![0f32; t * w];
        let mut tmp = vec![0f32; t * w];
        let mut out = vec![0f32; t * self.ncls];
        let mut first = true;
        for l in &self.layers {
            match l.kind {
                0 => {
                    if first {
                        Self::conv(l, feat, t, true, None, &mut h);
                    } else {
                        Self::conv(l, &h, t, true, None, &mut tmp);
                        std::mem::swap(&mut h, &mut tmp);
                    }
                }
                1 => {
                    Self::conv(l, &h, t, true, Some(&h), &mut tmp);
                    std::mem::swap(&mut h, &mut tmp);
                }
                _ => Self::conv(l, &h, t, false, None, &mut out),
            }
            first = false;
        }
        for ti in 0..t {
            let r = &mut out[ti * self.ncls..(ti + 1) * self.ncls];
            let mx = r.iter().cloned().fold(f32::MIN, f32::max);
            let s: f32 = r.iter().map(|v| (v - mx).exp()).sum();
            let ls = s.ln() + mx;
            for v in r.iter_mut() {
                *v -= ls;
            }
        }
        out
    }

    /// Audio (16 kHz mono) -> (T, log posteriors T x ncls).
    pub fn posteriors(&self, audio: &[f32]) -> (usize, Vec<f32>) {
        let feat = match self.norm {
            1 => crate::features::features_causal(&self.fe, audio, self.range, self.scale),
            2 => crate::features::features_causal2(&self.fe, audio, &self.shape, self.range, self.scale),
            _ => self.fe.features(audio, self.range, self.scale),
        };
        let t = feat.len() / NMEL;
        if t == 0 {
            return (0, vec![]);
        }
        (t, self.forward(&feat))
    }
}

/// The CNN run incrementally (live tracking): feature frames are pushed as they arrive and each layer computes the frames whose
/// inputs are complete (a layer of half-width h waits for h more input frames). Every output frame is computed with the same
/// products in the same order as `Model::forward`, so for the same features the log posteriors are identical; `finish` pads
/// the end with zeros as the batch CNN does. Only the input frames a layer still needs are kept.
pub struct CnnStream {
    bufs: Vec<Vec<f32>>, // input rows of layer l, frames base[l]..n_in[l]
    base: Vec<usize>,
    n_in: Vec<usize>,
    n_out: Vec<usize>,
    nz: Vec<(usize, f32)>,
    z: Vec<f32>, // depthwise output of one frame (separable layers)
}

impl CnnStream {
    pub fn new(m: &Model) -> CnnStream {
        let n = m.layers.len();
        CnnStream { bufs: vec![vec![]; n], base: vec![0; n], n_in: vec![0; n], n_out: vec![0; n], nz: vec![], z: vec![] }
    }

    /// Frames of log posteriors produced so far.
    pub fn frames_out(&self) -> usize {
        *self.n_out.last().unwrap()
    }

    /// Push feature frames (n x NMEL); returns the new log-posterior rows (n_new x ncls).
    pub fn push(&mut self, m: &Model, feat: &[f32]) -> Vec<f32> {
        self.run(m, feat, false)
    }

    /// End of audio: the remaining frames, zero-padded on the right as in the batch CNN.
    pub fn finish(&mut self, m: &Model) -> Vec<f32> {
        self.run(m, &[], true)
    }

    fn run(&mut self, m: &Model, feat: &[f32], fin: bool) -> Vec<f32> {
        let nl = m.layers.len();
        self.bufs[0].extend_from_slice(feat);
        self.n_in[0] += feat.len() / NMEL;
        let mut out = vec![];
        for li in 0..nl {
            let l = &m.layers[li];
            let h = l.right;
            let left = l.dil * (l.k - 1) - l.right;
            let upto = if fin { self.n_in[li] } else { self.n_in[li].saturating_sub(h) };
            let from = self.n_out[li];
            if upto <= from {
                continue;
            }
            let mut y = vec![0f32; (upto - from) * l.cout];
            {
                let (buf, base, n_in) = (&self.bufs[li], self.base[li], self.n_in[li]);
                let pad = left as isize;
                for t in from..upto {
                    self.nz.clear();
                    if l.kind == 3 {
                        self.z.clear();
                        self.z.resize(l.cin, 0.0);
                        for kk in 0..l.k {
                            let src = t as isize + (kk * l.dil) as isize - pad;
                            if src < 0 || src >= n_in as isize {
                                continue;
                            }
                            let o = (src as usize - base) * l.cin;
                            let (xs, ws) = (&buf[o..o + l.cin], &l.dw[kk * l.cin..(kk + 1) * l.cin]);
                            for ((z, x), w) in self.z.iter_mut().zip(xs).zip(ws) {
                                *z += x * w;
                            }
                        }
                        self.nz.extend(self.z.iter().enumerate().map(|(ci, &v)| (ci * l.cout, v)));
                    }
                    for kk in 0..if l.kind == 3 { 0 } else { l.k } {
                        let src = t as isize + (kk * l.dil) as isize - pad;
                        if src < 0 || src >= n_in as isize {
                            continue;
                        }
                        let o = (src as usize - base) * l.cin;
                        for (ci, &xv) in buf[o..o + l.cin].iter().enumerate() {
                            if xv == 0.0 {
                                continue;
                            }
                            self.nz.push(((kk * l.cin + ci) * l.cout, xv));
                        }
                    }
                    let row = &mut y[(t - from) * l.cout..(t - from + 1) * l.cout];
                    let mut co0 = 0;
                    while co0 < l.cout {
                        let left = l.cout - co0;
                        if left >= 32 {
                            Model::tile::<32>(l, &self.nz, co0, row);
                            co0 += 32;
                        } else if left >= 8 {
                            Model::tile::<8>(l, &self.nz, co0, row);
                            co0 += 8;
                        } else {
                            Model::tile::<1>(l, &self.nz, co0, row);
                            co0 += 1;
                        }
                    }
                    if l.kind != 2 {
                        for v in row.iter_mut() {
                            if *v < 0.0 {
                                *v = 0.0;
                            }
                        }
                    }
                    if l.kind == 1 || l.kind == 3 {
                        let o = (t - base) * l.cin;
                        for co in 0..l.cout {
                            row[co] += buf[o + co];
                        }
                    }
                }
            }
            self.n_out[li] = upto;
            // drop input rows no later output of this layer needs
            let keep_from = upto.saturating_sub(left);
            if keep_from > self.base[li] + 256 {
                let drop = keep_from - self.base[li];
                self.bufs[li].drain(..drop * l.cin);
                self.base[li] = keep_from;
            }
            if li + 1 < nl {
                self.bufs[li + 1].extend_from_slice(&y);
                self.n_in[li + 1] = upto;
            } else {
                out = y;
            }
        }
        for r in out.chunks_mut(m.ncls) {
            let mx = r.iter().cloned().fold(f32::MIN, f32::max);
            let s: f32 = r.iter().map(|v| (v - mx).exp()).sum();
            let ls = s.ln() + mx;
            for v in r.iter_mut() {
                *v -= ls;
            }
        }
        out
    }
}
