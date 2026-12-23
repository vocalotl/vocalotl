//! Is the room too noisy for a live measure? One unit for every live display that needs the answer; it takes the levels of the
//! microphone's 20 ms frames (`checks::frame_db`) and knows nothing of the measure. Round 5's rules, a superset of round 4's
//! (`../livebreath4/src/room.rs`, frozen): the names of round 4 give the same states here (test `round_4s_rules_are_the_same`).
//!
//! Every 0.2 s: the figure is the loud level of the last minute (95th percentile) minus its floor (median of the pauses of at least 0.6 s,
//! `checks::voice_over_floor`). Recent pauses may raise or lower the floor ([`Recent`]), a raise only when the quietest frames of the last
//! seconds rose too ([`Quiet`]): a louder room lifts every frame, a breath only its own. The state then has a band around the limit, and
//! may ask that a side be held for some time ([`Rule::dwell_s`], [`Rule::clear_s`]).

use std::collections::VecDeque;
use vocalotl_dsp::checks::{voice_over_floor, DIGITAL_SILENCE_DB, PAUSE_FRACTION};

pub const FRAME_S: f64 = 0.02;
pub const SET_DB: f64 = 28.0;
/// Frames between two evaluations (0.2 s, the live displays' update).
pub const STEP: usize = 10;

/// The floor may move to the last `k` pauses of at least `min_pause_s` (found against the quietest frames of the last `tail_s` seconds),
/// each of them more than `raise_db` over (then to the quietest of them) or `lower_db` under the minute's floor (then to the loudest).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Recent {
    pub k: usize,
    pub min_pause_s: f64,
    pub tail_s: f64,
    pub raise_db: f64,
    pub lower_db: Option<f64>,
}

/// A raise also needs the `pct` quantile of the frames of the last `tail_s` seconds to be more than `over_db` over the minute's floor, or,
/// `own`, over the same quantile of the minute.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Quiet {
    pub tail_s: f64,
    pub pct: f64,
    pub over_db: f64,
    pub own: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rule {
    pub window_s: f64,
    pub recent: Option<Recent>,
    pub quiet: Option<Quiet>,
    /// The limit (dB), and the band: noisy under `limit - under`, no longer from `limit + over` on.
    pub limit_db: f64,
    pub under_db: f64,
    pub over_db: f64,
    /// Inside the band the state changes all the same once the figure has been on the other side of the limit for this long.
    pub dwell_s: Option<f64>,
    /// "Too noisy" goes only after the figure has been at or over the band's upper edge for this long.
    pub clear_s: f64,
}

/// The app's rule: the minute's figure against 28 dB.
pub const V60: Rule = Rule { window_s: 60.0, recent: None, quiet: None, limit_db: SET_DB, under_db: 0.0, over_db: 0.0, dwell_s: None, clear_s: 0.0 };

/// Round 4's rule, which failed there: `P3:0.3:4:j6:l6:q12/0.01/3:s1:h2`.
pub const N2: Rule = Rule {
    recent: Some(Recent { k: 3, min_pause_s: 0.3, tail_s: 4.0, raise_db: 6.0, lower_db: Some(6.0) }),
    quiet: Some(Quiet { tail_s: 12.0, pct: 0.01, over_db: 3.0, own: false }),
    under_db: 1.0,
    over_db: 1.0,
    ..V60
};

/// Names: `V60` or `N2`, or `P<k>:<pause s>:<tail s>` with `j<raise>`, `l<lower>`; then `q<tail>/<quantile>/<over>`, `r` the same against the
/// minute's own quantile, `w<window s>`, `c<limit>`, `b<under>/<over>`, `d<dwell s>`, `e<clear s>`; round 4's `s<under>:h<width>`.
pub fn rule(name: &str) -> Option<Rule> {
    let mut r = V60;
    let mut f = name.split(':');
    let head = f.next()?;
    if let Some(k) = head.strip_prefix('P') {
        r.recent = Some(Recent { k: k.parse().ok()?, min_pause_s: f.next()?.parse().ok()?, tail_s: f.next()?.parse().ok()?, raise_db: 0.0, lower_db: None });
    } else if head == "N2" {
        r = N2;
    } else if head != "V60" {
        return None;
    }
    for x in f {
        let (key, v) = x.split_at_checked(1)?;
        let p: Vec<f64> = v.split('/').map(|x| x.parse().ok()).collect::<Option<_>>()?;
        match (key, &p[..]) {
            ("j", &[v]) => r.recent.as_mut()?.raise_db = v,
            ("l", &[v]) => r.recent.as_mut()?.lower_db = Some(v),
            ("q" | "r", &[tail_s, pct, over_db]) => r.quiet = Some(Quiet { tail_s, pct, over_db, own: key == "r" }),
            ("w", &[v]) => r.window_s = v,
            ("c", &[v]) => r.limit_db = v,
            ("b", &[u, o]) => (r.under_db, r.over_db) = (u, o),
            ("s", &[v]) => r.under_db = v,
            ("h", &[v]) => r.over_db = v - r.under_db,
            ("d", &[v]) => r.dwell_s = Some(v),
            ("e", &[v]) => r.clear_s = v,
            _ => return None,
        }
    }
    Some(r)
}

/// As `checks::pct`.
fn pct(a: &[f64], p: f64) -> f64 {
    let mut s = a.to_vec();
    let i = ((p * s.len() as f64).floor() as usize).min(s.len() - 1);
    *s.select_nth_unstable_by(i, f64::total_cmp).1
}

fn frames(s: f64) -> usize {
    (s / FRAME_S).round() as usize
}

fn updates(s: f64) -> usize {
    (s / (FRAME_S * STEP as f64)).round() as usize
}

/// The levels of a window without digital silence (as `LiveBreath`), their figure and their loud level.
#[derive(Clone)]
struct Window {
    lv: Vec<f64>,
    figure: Option<f64>,
    peak: f64,
}

fn window(lv: &VecDeque<f64>, secs: f64) -> Window {
    let v: Vec<f64> = lv.iter().skip(lv.len().saturating_sub(frames(secs))).copied().filter(|&d| d > DIGITAL_SILENCE_DB).collect();
    let peak = if v.is_empty() { 0.0 } else { pct(&v, 0.95) };
    Window { figure: voice_over_floor(&v), peak, lv: v }
}

pub struct RoomNoise {
    rule: Rule,
    /// Levels of the window's audio, and how many frames so far were not digital silence.
    lv: VecDeque<f64>,
    n: usize,
    pushed: usize,
    /// Pauses found against the recent quiet: first frame, end, median level (dB).
    pauses: VecDeque<(usize, usize, f64)>,
    figure: Option<f64>,
    noisy: bool,
    /// Evaluations the figure has been on the other side of the limit than the state, and at or over the band's upper edge.
    other: usize,
    clear: usize,
}

impl RoomNoise {
    pub fn new(rule: Rule) -> RoomNoise {
        RoomNoise { rule, lv: VecDeque::new(), n: 0, pushed: 0, pauses: VecDeque::new(), figure: None, noisy: false, other: 0, clear: 0 }
    }

    /// The level (dB, `checks::frame_db`) of the next 20 ms frame of the microphone.
    pub fn push(&mut self, level_db: f64) {
        self.pushed += 1;
        self.n += (level_db > DIGITAL_SILENCE_DB) as usize;
        self.lv.push_back(level_db);
        if self.lv.len() > frames(self.rule.window_s) {
            self.lv.pop_front();
        }
        if self.pushed % STEP == 0 {
            let w = window(&self.lv, self.rule.window_s);
            self.step(&w);
        }
    }

    /// Voice over noise (dB) at the last evaluation; None without a pause of 0.6 s in the window.
    pub fn figure(&self) -> Option<f64> {
        self.figure
    }

    /// Too noisy to show a reading; None when the noise cannot be judged (show nothing).
    pub fn too_noisy(&self) -> Option<bool> {
        self.figure.map(|_| self.noisy)
    }

    fn step(&mut self, w: &Window) {
        let recent = self.recent(w);
        self.figure = w.figure.map(|m| {
            let floor = w.peak - m;
            match (recent, self.rule.recent) {
                (Some((r, _)), Some(c)) if r > floor + c.raise_db && self.quiet_rose(w, floor) => w.peak - r,
                (Some((_, r)), Some(c)) if c.lower_db.is_some_and(|d| r < floor - d) => w.peak - r,
                _ => m,
            }
        });
        let Some(v) = self.figure else { return };
        let r = &self.rule;
        self.other = if (v < r.limit_db) != self.noisy { self.other + 1 } else { 0 };
        self.clear = if v >= r.limit_db + r.over_db { self.clear + 1 } else { 0 };
        let held = r.dwell_s.is_some_and(|d| self.other > updates(d));
        let change = if self.noisy { self.clear > updates(r.clear_s) || held } else { v < r.limit_db - r.under_db || held };
        if change {
            self.noisy = !self.noisy;
            self.other = 0;
        }
    }

    fn quiet_rose(&self, w: &Window, floor: f64) -> bool {
        self.rule.quiet.is_none_or(|q| {
            let t = frames(q.tail_s);
            w.lv.len() >= t && pct(&w.lv[w.lv.len() - t..], q.pct) > q.over_db + if q.own { pct(&w.lv, q.pct) } else { floor }
        })
    }

    /// The quietest and the loudest of the last `k` pauses (dB), None with fewer.
    fn recent(&mut self, w: &Window) -> Option<(f64, f64)> {
        let c = self.rule.recent?;
        self.find_pauses(w, frames(c.min_pause_s), frames(c.tail_s));
        let last = self.pauses.iter().rev().take(c.k).map(|p| p.2);
        (self.pauses.len() >= c.k).then(|| last.fold((f64::INFINITY, f64::NEG_INFINITY), |m, d| (m.0.min(d), m.1.max(d))))
    }

    /// Runs of at least `min` frames below the pause threshold of the last `tail` frames; a run that goes on replaces its earlier self.
    fn find_pauses(&mut self, w: &Window, min: usize, tail: usize) {
        while self.pauses.front().is_some_and(|p| p.0 + frames(self.rule.window_s) < self.n) {
            self.pauses.pop_front();
        }
        if w.lv.len() < 10 {
            return;
        }
        let t = &w.lv[w.lv.len().saturating_sub(tail)..];
        let p05 = pct(t, 0.05);
        let thr = p05 + PAUSE_FRACTION * (w.peak - p05);
        let at = self.n - t.len();
        let mut start = None;
        for i in 0..=t.len() {
            if i < t.len() && t[i] < thr {
                start.get_or_insert(i);
            } else if let Some(a) = start.take() {
                if i - a < min {
                    continue;
                }
                let run = (at + a, at + i, pct(&t[a..i], 0.5));
                match self.pauses.iter().position(|p| p.0 < run.1 && run.0 < p.1) {
                    // the same pause: keep the version that saw more of it
                    Some(j) if run.1 - run.0 >= self.pauses[j].1 - self.pauses[j].0 => self.pauses[j] = run,
                    Some(_) => {}
                    None => self.pauses.push_back(run),
                }
            }
        }
    }
}

/// The states of several rules on one stream of frame levels: per rule, at each evaluation, `too_noisy`. As [`RoomNoise::push`] of each
/// rule; a window's figure is computed once.
pub fn run_all(levels: &[f64], rules: &[Rule]) -> Vec<Vec<Option<bool>>> {
    let mut units: Vec<RoomNoise> = rules.iter().map(|&r| RoomNoise::new(r)).collect();
    let mut out = vec![vec![]; rules.len()];
    let longest = rules.iter().map(|r| r.window_s).fold(0.0, f64::max);
    let mut lv: VecDeque<f64> = VecDeque::new();
    let mut n = 0;
    for (i, &d) in levels.iter().enumerate() {
        n += (d > DIGITAL_SILENCE_DB) as usize;
        lv.push_back(d);
        if lv.len() > frames(longest) {
            lv.pop_front();
        }
        if (i + 1) % STEP != 0 {
            continue;
        }
        let mut seen: Vec<(f64, Window)> = vec![];
        for (u, o) in units.iter_mut().zip(&mut out) {
            let s = u.rule.window_s;
            if !seen.iter().any(|w| w.0 == s) {
                seen.push((s, window(&lv, s)));
            }
            u.n = n;
            u.step(&seen.iter().find(|w| w.0 == s).expect("just made").1);
            o.push(u.too_noisy());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    struct R(u64);
    impl R {
        fn u(&mut self) -> f64 {
            self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            (self.0 >> 40) as f64 / (1u64 << 24) as f64
        }
    }

    /// Levels of a talker at -20 to -28 dB with a 0.8 s pause every 4 s, in a room at `room(t)` dB with a ripple of +-1 dB.
    fn talk(secs: f64, room: impl Fn(f64) -> f64) -> Vec<f64> {
        let mut z = R(5);
        (0..frames(secs))
            .map(|i| {
                let t = i as f64 * FRAME_S;
                let n = room(t) - 1.0 + 2.0 * z.u();
                if t % 4.0 < 3.2 { (-20.0 - 8.0 * z.u()).max(n) } else { n }
            })
            .collect()
    }

    fn states(lv: &[f64], r: Rule) -> Vec<Option<bool>> {
        run_all(lv, &[r]).remove(0)
    }

    #[test]
    fn round_4s_rules_are_the_same() {
        let lv = talk(200.0, |t| if (60.0..120.0).contains(&t) { -42.0 } else { -60.0 + 4.0 * (t / 9.0).sin() });
        assert_eq!(rule("P3:0.3:4:j6:l6:q12/0.01/3:s1:h2"), Some(N2));
        for (a, b) in [(V60, breath4::room::V60), (N2, breath4::room::N)] {
            let old: Vec<Option<bool>> = breath4::room::run_all(&lv, &[b])[0].iter().map(|x| x.0.map(|_| x.1)).collect();
            assert_eq!(states(&lv, a), old);
            let mut u = RoomNoise::new(a);
            let one: Vec<_> = lv.iter().enumerate().filter_map(|(i, &d)| { u.push(d); ((i + 1) % STEP == 0).then(|| u.too_noisy()) }).collect();
            assert_eq!(one, old);
        }
    }

    #[test]
    fn a_side_held_inside_the_band_counts() {
        // half a dB under the limit for good: the band alone never sees it
        let lv = talk(200.0, |_| -48.1);
        let f = |n: &str| states(&lv, rule(n).unwrap()).iter().filter(|s| **s == Some(true)).count();
        let (plain, band, dwell) = (f("V60"), f("V60:b1/1"), f("V60:b1/1:d10"));
        assert!(plain > 700 && band == 0 && dwell > 700, "{plain} {band} {dwell}");
    }

    #[test]
    fn clearing_can_wait() {
        let lv = talk(200.0, |t| if (60.0..120.0).contains(&t) { -40.0 } else { -60.0 });
        let clear = |n: &str| {
            let s = states(&lv, rule(n).unwrap());
            600 + s[600..].iter().position(|x| *x == Some(false)).unwrap()
        };
        assert_eq!(clear("N2:e10"), clear("N2") + 50);
    }

    #[test]
    fn names() {
        assert_eq!(rule("V60:w30:c25:b1/2:d15:e5"), Some(Rule { window_s: 30.0, limit_db: 25.0, under_db: 1.0, over_db: 2.0, dwell_s: Some(15.0), clear_s: 5.0, ..V60 }));
        assert!(rule("N2:r8/0.05/4").unwrap().quiet.unwrap().own);
        for bad in ["", "P2", "P2:0.6", "R3", "V60:x1", "V60:", "V60:b1", "V60:j3"] {
            assert_eq!(rule(bad), None, "{bad}");
        }
    }
}
