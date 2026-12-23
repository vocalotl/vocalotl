//! The resonance dots the app would show on a stream (`app/src/lib/livevowel.ts` `LiveVowels`, `isShown`): the served labeller with its phone
//! search finds whole vowels, `VowelMeter` gives each one value, held vowels pass the display rule. Everything as it comes in the app: audio in
//! blocks, the pitch frames `PitchStream` has released by then, a dot at the end of the block that completed it.

use breath4::study::FS;
use vocalotl_align::cnn::Model;
use vocalotl_align::livevowel::{LiveVowel, VOWELS};
use vocalotl_align::vowelseg::{SegParams, VowelStream};
use vocalotl_dsp::f0::track_f0;
use vocalotl_dsp::livevowel::{VowelMeter, VowelValue};

/// Samples per push.
const BLOCK: usize = 1600;
const HOP: f64 = 0.01;
/// How far the halves of a held vowel's value may lie apart (`HALVES` of livevowel.ts).
const HALVES: f64 = 1.15;

/// A shown dot: start and end of its piece of vowel and when it appears (s), and its value (ln).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Dot {
    pub start: f64,
    pub end: f64,
    pub at: f64,
    pub value: f64,
}

/// `isShown` of livevowel.ts.
pub fn is_shown(held: bool, vowel: usize, v: &VowelValue) -> bool {
    !held || (VOWELS[vowel] != "ao" && v.formants.is_some_and(|f| (f - v.harmonics).abs() <= HALVES.ln()))
}

/// F0 frames as the app's `PitchStream` releases them (as `bench/livevowel/whole` `app_f0`), Hz, 0 = unvoiced.
#[derive(Default)]
struct Pitch {
    next: usize,
}

impl Pitch {
    /// The frames released while samples `from..to` of `x` came in.
    fn push(&mut self, x: &[f32], from: usize, to: usize) -> Vec<f32> {
        let rate = FS as f64;
        let mut out = vec![];
        let mut total = from;
        while total < to {
            total = (total + 128).min(to);
            let k_max = ((total as f64 / rate - 0.045) / HOP).floor() as i64;
            if k_max - self.next as i64 + 1 < 4 {
                continue;
            }
            let k0 = self.next.saturating_sub(25);
            let s0 = (k0 as f64 * HOP * rate).round() as usize;
            let win: Vec<f64> = x[s0..total].iter().map(|&v| v as f64).collect();
            let t = track_f0(&win, FS);
            out.extend((self.next..=k_max as usize).map(|k| t.f0.get(k - k0).copied().unwrap_or(0.0) as f32));
            self.next = k_max as usize + 1;
        }
        out
    }
}

/// The dots shown on `x` by the labeller `m`, before any noise gate.
pub fn dots(x: &[f32], m: &Model) -> Vec<Dot> {
    let (mut lab, mut search, mut meter, mut pitch) = (LiveVowel::new(m), VowelStream::new(SegParams::default()), VowelMeter::new(), Pitch::default());
    // left edge of label frame j
    let edge = |j: usize| 0.0075 + HOP * j as f64;
    let (mut pieces, mut out) = (vec![], vec![]);
    for (i, b) in x.chunks(BLOCK).enumerate() {
        let end = i * BLOCK + b.len();
        let f0 = pitch.push(x, i * BLOCK, end);
        pieces.clear();
        search.push(&lab.push(m, b), &m.log_prior, &mut pieces);
        meter.push(b, &f0);
        for p in &pieces {
            if let Some(v) = meter.value(p.vowel, p.start, p.end).filter(|v| is_shown(p.hold.is_some(), p.vowel, v)) {
                out.push(Dot { start: edge(p.start), end: edge(p.end), at: end as f64 / FS as f64, value: v.value });
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn held_vowels_need_halves_that_agree() {
        let v = |f: Option<f64>, h: f64| VowelValue { value: 0.0, formants: f, harmonics: h, f0: 100.0, frames: 10 };
        let ao = VOWELS.iter().position(|v| *v == "ao").unwrap();
        assert!(is_shown(false, ao, &v(None, 0.0)));
        assert!(is_shown(true, 0, &v(Some(0.13), 0.0)));
        assert!(!is_shown(true, 0, &v(Some(0.15), 0.0)));
        assert!(!is_shown(true, 0, &v(None, 0.0)));
        assert!(!is_shown(true, ao, &v(Some(0.0), 0.0)));
    }

    /// Syllables of a buzz through two resonances (an /AA/ and an /IY/ in turn), 0.25 s with 0.15 s between them.
    fn vowels(secs: f64) -> Vec<f32> {
        let (mut z, mut ph) = ([[0.0f64; 2]; 3], 0.0f64);
        (0..(secs * FS as f64) as usize)
            .map(|i| {
                let t = i as f64 / FS as f64;
                ph += 130.0 / FS as f64;
                let mut e = if ph >= 1.0 { 1.0 } else { 0.0 };
                ph = ph.fract();
                let k = (t / 0.4) as usize % 2;
                for (z, f) in z.iter_mut().zip([[700.0, 1150.0, 2500.0], [290.0, 2250.0, 3000.0]][k]) {
                    let r = (-std::f64::consts::PI * 80.0 / FS as f64).exp();
                    let y = e + 2.0 * r * (2.0 * std::f64::consts::PI * f / FS as f64).cos() * z[0] - r * r * z[1];
                    *z = [y, z[0]];
                    e = y;
                }
                if t % 0.4 < 0.25 { (e * 0.01) as f32 } else { 0.0 }
            })
            .collect()
    }

    #[test]
    fn a_dot_appears_after_its_vowel() {
        let m = Model::load(include_bytes!("../../../crates/align/models/livevowel3.bin")).unwrap();
        let d = dots(&vowels(12.0), &m);
        assert!(d.len() > 10, "{}", d.len());
        for x in &d {
            assert!(x.end > x.start && (0.25..0.8).contains(&(x.at - x.end)), "{x:?}");
            assert!(x.value.is_finite() && x.value.abs() < 0.5);
        }
        assert_eq!(dots(&vec![0.0; 48000], &m), vec![]);
    }
}
