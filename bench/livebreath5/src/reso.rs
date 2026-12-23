//! What noise does to live resonance (`docs/design/live-resonance.md`): the value of the same vowels with and without noise, and the dots the
//! shipped labeller gives. Reported only. The measurement is that of `Kind::Labelled` on one vowel, as `bench/livevowel/raw`.

use crate::study::{gain, local, noise_for, scaled, sum, KINDS};
use breath4::study::{join, FS, GAP_S};
use vocalotl_align::cnn::Model;
use vocalotl_align::livevowel::{label, LiveVowel};
use vocalotl_dsp::f0::{track_f0, F0Track};
use vocalotl_dsp::formants::Tracker;
use vocalotl_dsp::hstw::HarmonicScratch;
use vocalotl_dsp::live::{chunk_token, fit_curve, grid_len, hstw_curve, labelled_chunks, LiveModels};
use vocalotl_dsp::livereso::{HOP, LAB_T0};
use vocalotl_dsp::m3b::m0avg;
use vocalotl_dsp::tokens::Token;

pub const SNRS: [f64; 7] = [40.0, 35.0, 30.0, 25.0, 20.0, 15.0, 10.0];
const THETA: f32 = 0.5;

/// A vowel: start, end (s) and its index in the templates.
pub type Vowel = (f64, f64, usize);

/// Per vowel the local voice over noise (dB) and its value (ln); `dots`: the vowels the shipped labeller finds in the same audio.
pub struct Dots {
    pub name: String,
    pub rec: String,
    pub same: Vec<(f64, f64)>,
    pub dots: Vec<(f64, f64)>,
}

/// The value (ln) of one vowel given as chunks: half formants against the vowel's norm, half harmonics against its template.
fn value(x: &[f64], f0: &F0Track, chunks: &[(f64, f64)], v: usize, lm: &LiveModels, tr: &mut Tracker, hs: &mut HarmonicScratch) -> f64 {
    let tm = &lm.models.tmpl;
    let (mut toks, mut curve, mut nf): (Vec<Token>, _, _) = (vec![], vec![0.0; grid_len()], 0);
    for &p in chunks {
        let Some(t) = chunk_token(x, FS, f0, p, &tm.names[v], true, tr, hs) else { continue };
        let (c, n) = hstw_curve(&t, tm, Some(v));
        curve.iter_mut().zip(&c).for_each(|(a, b)| *a += b);
        nf += n;
        toks.push(t);
    }
    if nf == 0 {
        return f64::NAN;
    }
    let h = fit_curve(&curve, nf);
    // m0avg asks for three tokens; the few of one vowel are repeated (the pool of their frames is the same)
    let refs: Vec<&Token> = toks.iter().cycle().take(toks.len() * 3usize.div_ceil(toks.len())).collect();
    m0avg(&refs, &lm.models.norms, None).map_or(h, |e| 0.5 * e.log_s + 0.5 * h)
}

/// The value of every vowel: chunks with the same label that touch are one vowel.
fn values(x: &[f32], f0: &F0Track, labels: &[Option<usize>], lm: &LiveModels) -> Vec<(Vowel, f64)> {
    let mut runs: Vec<(Vowel, Vec<(f64, f64)>)> = vec![];
    for (a, b, v) in labelled_chunks(x, FS, f0, labels, LAB_T0, HOP) {
        let v = v.expect("labelled");
        match runs.last_mut() {
            Some((r, c)) if r.2 == v && (r.1 - a).abs() < 1e-9 => {
                r.1 = b;
                c.push((a, b));
            }
            _ => runs.push(((a, b, v), vec![(a, b)])),
        }
    }
    let x64: Vec<f64> = x.iter().map(|&v| v as f64).collect();
    let (mut tr, mut hs) = (Tracker::default(), HarmonicScratch::default());
    runs.into_iter().map(|(r, c)| (r, value(&x64, f0, &c, r.2, lm, &mut tr, &mut hs))).filter(|r| r.1.is_finite()).collect()
}

fn known(vowels: &[Vowel], n: usize) -> Vec<Option<usize>> {
    let mut out = vec![None; n];
    for &(a, b, v) in vowels {
        let k = |t: f64| (((t - LAB_T0) / HOP).ceil().max(0.0) as usize).min(n);
        out[k(a)..k(b)].fill(Some(v));
    }
    out
}

fn found(x: &[f32], m: &Model) -> Vec<Option<usize>> {
    let mut lv = LiveVowel::new(m);
    let mut out: Vec<Option<usize>> = vec![];
    for b in x.chunks(1600) {
        out.extend(lv.push(m, b).chunks(m.ncls).map(|r| label(r, THETA)));
    }
    out
}

/// `clips` with their vowels (clip time) in quiet and in every noise. A vowel's value in noise is taken over the clean one's own times:
/// what is lost or moved by the noise in finding vowels shows only in `dots`. `same` holds value in noise minus value in quiet.
pub fn dots(clips: &[(&[f32], Vec<Vowel>)], noises: &[(String, Vec<f32>)], id: &str, m: &Model, lm: &LiveModels) -> Vec<Dots> {
    let s = join(&clips.iter().map(|c| c.0).collect::<Vec<_>>(), GAP_S);
    let (mut at, mut vowels) = (GAP_S, vec![]);
    for (x, v) in clips {
        vowels.extend(v.iter().map(|w| (w.0 + at, w.1 + at, w.2)));
        at += x.len() as f64 / FS as f64 + GAP_S;
    }
    let labels = known(&vowels, (s.len() as f64 / FS as f64 / HOP) as usize);
    let track = |y: &[f32]| track_f0(&y.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS);
    let quiet_f0 = track(&s);
    let quiet = values(&s, &quiet_f0, &labels, lm);
    let mean_at = |near: &[f64], t: f64| near.get((t / 0.2) as usize).copied().unwrap_or(f64::NAN);
    let one = |name: String, rec: String, y: &[f32], noise: &[f32]| {
        let near = local(&s, noise, (s.len() as f64 / FS as f64 / 0.2) as usize);
        let f0 = track(y);
        let noisy = values(y, &f0, &labels, lm);
        // the same vowel: more than half of the shorter one in common
        let same = |a: &Vowel, b: &Vowel| a.2 == b.2 && a.1.min(b.1) - a.0.max(b.0) > 0.5 * (a.1 - a.0).min(b.1 - b.0);
        let pairs = noisy.iter().filter_map(|(w, v)| quiet.iter().find(|q| same(&q.0, w)).map(|q| (mean_at(&near, w.1), v - q.1))).collect();
        let dots = values(y, &f0, &found(y, m), lm).iter().map(|(w, v)| (mean_at(&near, w.1), *v)).collect();
        Dots { name, rec, same: pairs, dots }
    };
    let mut out = vec![one("clean".into(), String::new(), &s, &vec![0.0; s.len()])];
    for kind in KINDS {
        let (rec, n) = noise_for(kind, noises, id, s.len());
        for snr in SNRS {
            let g = gain(&s, &n, snr);
            let n = scaled(&n, |_| g);
            out.push(one(format!("{kind} {snr}"), rec.clone(), &sum(&s, &n), &n));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_cover_their_vowels() {
        let l = known(&[(0.1, 0.2, 3)], 30);
        assert_eq!(l.iter().filter(|v| **v == Some(3)).count(), 10);
        assert_eq!((l[8], l[9], l[18], l[19]), (None, Some(3), Some(3), None));
    }
}
