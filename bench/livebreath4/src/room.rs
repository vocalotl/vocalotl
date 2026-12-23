//! Is the room too noisy for a live measure? One unit for every live display that needs the answer (breathiness now, resonance next):
//! it takes the levels of the microphone's 20 ms frames (`checks::frame_db`) and knows nothing of the measure.
//!
//! Voice over noise is `checks::check_audio`'s figure over the last minute: the 95th percentile frame level minus the median level of
//! the pauses of at least 0.6 s. When a room gets louder its pauses sit above the minute's pause threshold until the louder room fills
//! most of the minute, so that figure alone ([`Recent::None`], the app's rule `V60`) sees it about 50 s late. A recent floor may
//! therefore raise the minute's floor, and only when it has enough evidence:
//! - [`Recent::Pauses`]: each of the last `k` pauses, found against the quietest frames of the last `tail_s` seconds, was louder than the
//!   minute's floor by at least `jump_db`; the floor is then the quietest of them. The next quiet pause takes the raise away. With
//!   `lower_db` they may also lower it, by the same evidence the other way;
//! - [`Recent::Quiet`]: the quietest frames (5th percentile) of the last `tail_s` seconds are, without needing a pause.
//!
//! Pauses are not always quiet: people breathe in, and a breath of 0.3 to 0.6 s is a pause by its level. A louder room lifts every frame, a
//! breath only its own, so a raise may also ask ([`Rule::quiet`]) that even the quietest frames of the last seconds are louder than the
//! minute's floor, that a pause is level ([`Rule::steady_db`]) and that the pauses agree ([`Rule::agree_db`]).
//!
//! The state then has hysteresis: too noisy below `SET_DB - set_under_db`, and no longer from `hyst_db` above that on.

use std::collections::VecDeque;
use vocalotl_dsp::checks::{voice_over_floor, DIGITAL_SILENCE_DB, PAUSE_FRACTION};

/// Seconds of a frame, and of audio the minute's figure is read over (`livebreath::VON_S`).
pub const FRAME_S: f64 = 0.02;
pub const MINUTE_S: f64 = 60.0;
/// Too noisy below this voice over noise (dB): the app's threshold (`TOO_NOISY_DB`).
pub const SET_DB: f64 = 28.0;
/// Frames between two evaluations of the state (0.2 s, the live displays' update).
pub const STEP: usize = 10;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Recent {
    /// The minute's floor only.
    None,
    Pauses { k: usize, min_pause_s: f64, tail_s: f64 },
    Quiet { tail_s: f64 },
}

/// The `pct` quantile of the frame levels of the last `tail_s` seconds must be over the minute's floor by `over_db`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct QuietTail {
    pub tail_s: f64,
    pub pct: f64,
    pub over_db: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rule {
    pub recent: Recent,
    pub jump_db: f64,
    /// Pauses may also lower the floor, when each of the last `k` was quieter than the minute's floor by at least this (dB): the floor
    /// is then the loudest of them. None: never (the minute's figure alone sees the quieter room).
    pub lower_db: Option<f64>,
    /// A raise also needs the quietest frames of the last seconds to be louder than the minute's floor.
    pub quiet: Option<QuietTail>,
    /// Only pauses whose levels lie within this (dB, 10th to 90th percentile) count.
    pub steady_db: Option<f64>,
    /// A raise also needs the last `k` pauses to lie within this (dB).
    pub agree_db: Option<f64>,
    pub set_under_db: f64,
    pub hyst_db: f64,
}

/// The app's rule: the minute's figure against 28 dB.
pub const V60: Rule = Rule {
    recent: Recent::None,
    jump_db: 0.0,
    lower_db: None,
    quiet: None,
    steady_db: None,
    agree_db: None,
    set_under_db: 0.0,
    hyst_db: 0.0,
};

/// The rule under test (`docs/research/prereg-live-breath4.md`): each of the last 3 pauses of 0.3 s more than 6 dB louder than the
/// minute's floor, and all but the quietest 1 % of the last 12 s more than 3 dB louder; the same 3 pauses may lower the floor.
pub const N: Rule = Rule {
    recent: Recent::Pauses { k: 3, min_pause_s: 0.3, tail_s: 4.0 },
    jump_db: 6.0,
    lower_db: Some(6.0),
    quiet: Some(QuietTail { tail_s: 12.0, pct: 0.01, over_db: 3.0 }),
    steady_db: None,
    agree_db: None,
    set_under_db: 1.0,
    hyst_db: 2.0,
};

/// As `checks::pct`.
fn pct(a: &[f64], p: f64) -> f64 {
    let mut s = a.to_vec();
    s.sort_by(f64::total_cmp);
    s[((p * s.len() as f64).floor() as usize).min(s.len() - 1)]
}

fn frames(s: f64) -> usize {
    (s / FRAME_S).round() as usize
}

pub struct RoomNoise {
    rule: Rule,
    /// Levels of the last minute of audio, and how many frames so far were not digital silence.
    lv: VecDeque<f64>,
    n: usize,
    /// Pauses found against the recent quiet: first frame, end, median level (dB).
    pauses: VecDeque<(usize, usize, f64)>,
    /// Frames pushed, digital silence too.
    pushed: usize,
    figure: Option<f64>,
    noisy: bool,
}

impl RoomNoise {
    pub fn new(rule: Rule) -> RoomNoise {
        RoomNoise { rule, lv: VecDeque::new(), n: 0, pauses: VecDeque::new(), pushed: 0, figure: None, noisy: false }
    }

    /// The level (dB, `checks::frame_db`) of the next 20 ms frame of the microphone.
    pub fn push(&mut self, level_db: f64) {
        self.pushed += 1;
        self.n += keep(&mut self.lv, level_db);
        if self.pushed % STEP == 0 {
            self.step();
        }
    }

    /// Voice over noise (dB) at the last evaluation; None without a pause of 0.6 s in the last minute.
    pub fn figure(&self) -> Option<f64> {
        self.figure
    }

    /// Too noisy to show a reading; None when the noise cannot be judged (show nothing).
    pub fn too_noisy(&self) -> Option<bool> {
        self.figure.map(|_| self.noisy)
    }

    fn step(&mut self) {
        let (lv, minute, peak) = minute_of(&self.lv);
        self.step_with(&lv, minute, peak);
    }

    /// One evaluation, given the minute's levels, its figure and its loud level (research: shared by the rules compared).
    pub(crate) fn step_with(&mut self, lv: &[f64], minute: Option<f64>, peak: f64) {
        self.figure = minute.map(|m| {
            let floor = peak - m;
            match self.recent(lv, peak) {
                Some((r, loud)) if r > floor + self.rule.jump_db && self.raise_ok(lv, floor, loud - r) => peak - r,
                Some((_, r)) if self.rule.lower_db.is_some_and(|d| r < floor - d) => peak - r,
                _ => m,
            }
        });
        if let Some(v) = self.figure {
            self.noisy = v < SET_DB - self.rule.set_under_db + if self.noisy { self.rule.hyst_db } else { 0.0 };
        }
    }

    /// Whether the further tests of a raise hold; `spread`: between the pauses it rests on (dB).
    fn raise_ok(&self, lv: &[f64], floor: f64, spread: f64) -> bool {
        let quiet = self.rule.quiet.is_none_or(|q| {
            let t = frames(q.tail_s);
            lv.len() >= t && pct(&lv[lv.len() - t..], q.pct) > floor + q.over_db
        });
        quiet && self.rule.agree_db.is_none_or(|a| spread <= a)
    }

    /// The quietest and the loudest recent floor (dB), None without enough evidence.
    fn recent(&mut self, lv: &[f64], peak: f64) -> Option<(f64, f64)> {
        match self.rule.recent {
            Recent::None => None,
            Recent::Quiet { tail_s } => {
                let t = frames(tail_s);
                (lv.len() >= t).then(|| (pct(&lv[lv.len() - t..], 0.05), f64::INFINITY))
            }
            Recent::Pauses { k, min_pause_s, tail_s } => {
                self.find_pauses(lv, peak, frames(min_pause_s), frames(tail_s));
                let last = self.pauses.iter().rev().take(k).map(|p| p.2);
                (self.pauses.len() >= k).then(|| last.fold((f64::INFINITY, f64::NEG_INFINITY), |m, d| (m.0.min(d), m.1.max(d))))
            }
        }
    }

    /// Runs of at least `min` frames below the pause threshold of the last `tail` frames; a run that goes on replaces its earlier self.
    fn find_pauses(&mut self, lv: &[f64], peak: f64, min: usize, tail: usize) {
        while self.pauses.front().is_some_and(|p| p.0 + frames(MINUTE_S) < self.n) {
            self.pauses.pop_front();
        }
        if lv.len() < 10 {
            return;
        }
        let t = &lv[lv.len().saturating_sub(tail)..];
        let p05 = pct(t, 0.05);
        let thr = p05 + PAUSE_FRACTION * (peak - p05);
        let at = self.n - t.len();
        let mut start = None;
        for i in 0..=t.len() {
            if i < t.len() && t[i] < thr {
                start.get_or_insert(i);
            } else if let Some(a) = start.take() {
                if i - a < min || self.rule.steady_db.is_some_and(|d| pct(&t[a..i], 0.9) - pct(&t[a..i], 0.1) > d) {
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

/// Adds a level to the last minute's; returns 1 unless it is digital silence.
fn keep(lv: &mut VecDeque<f64>, level_db: f64) -> usize {
    lv.push_back(level_db);
    if lv.len() > frames(MINUTE_S) {
        lv.pop_front();
    }
    (level_db > DIGITAL_SILENCE_DB) as usize
}

/// The minute's levels without digital silence (as `LiveBreath`), their figure and their loud level.
fn minute_of(lv: &VecDeque<f64>) -> (Vec<f64>, Option<f64>, f64) {
    let v: Vec<f64> = lv.iter().copied().filter(|&d| d > DIGITAL_SILENCE_DB).collect();
    let (m, peak) = (voice_over_floor(&v), if v.is_empty() { 0.0 } else { pct(&v, 0.95) });
    (v, m, peak)
}

/// The states of several rules on one stream of frame levels: per rule, at each evaluation, (figure, too noisy). As
/// [`RoomNoise::push`] of each rule; the minute's figure is computed once (test `shared_run_is_the_unit`).
pub fn run_all(levels: &[f64], rules: &[Rule]) -> Vec<Vec<(Option<f64>, bool)>> {
    let mut units: Vec<RoomNoise> = rules.iter().map(|&r| RoomNoise::new(r)).collect();
    let mut out = vec![vec![]; rules.len()];
    let mut lv: VecDeque<f64> = VecDeque::new();
    let mut n = 0;
    for (i, &d) in levels.iter().enumerate() {
        n += keep(&mut lv, d);
        if (i + 1) % STEP != 0 {
            continue;
        }
        let (v, minute, peak) = minute_of(&lv);
        for (u, o) in units.iter_mut().zip(&mut out) {
            u.n = n;
            u.step_with(&v, minute, peak);
            o.push((u.figure, u.noisy));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const RULE: Rule = Rule { recent: Recent::Pauses { k: 2, min_pause_s: 0.6, tail_s: 4.0 }, jump_db: 3.0, hyst_db: 1.0, ..V60 };

    /// Levels of a talker at -20 dB with a 0.8 s pause every 4 s, in a room at `room(t)` dB with a ripple of +-1 dB.
    fn talk(secs: f64, room: impl Fn(f64) -> f64) -> Vec<f64> {
        (0..frames(secs))
            .map(|i| {
                let t = i as f64 * FRAME_S;
                let n = room(t) + if i % 3 == 0 { 1.0 } else { -1.0 };
                let v = -20.0 - 8.0 * ((i * 7) % 10) as f64 / 10.0;
                if t % 4.0 < 3.2 { v.max(n) } else { n }
            })
            .collect()
    }

    fn states(lv: &[f64], r: Rule) -> Vec<Option<bool>> {
        let mut u = RoomNoise::new(r);
        lv.iter()
            .enumerate()
            .filter_map(|(i, &d)| {
                u.push(d);
                ((i + 1) % STEP == 0).then(|| u.too_noisy())
            })
            .collect()
    }

    /// Seconds from `t0` to the first state `want`.
    fn first(s: &[Option<bool>], t0: f64, want: bool) -> f64 {
        let k = (t0 / 0.2).round() as usize;
        s[k..].iter().position(|&x| x == Some(want)).map_or(f64::INFINITY, |i| (i + 1) as f64 * 0.2)
    }

    #[test]
    fn a_louder_room_shows_after_two_pauses_and_clears_after_a_quiet_one() {
        let lv = talk(180.0, |t| if (60.0..120.0).contains(&t) { -40.0 } else { -60.0 });
        let (new, old) = (states(&lv, RULE), states(&lv, V60));
        let set = first(&new, 60.0, true);
        assert!((4.0..=9.0).contains(&set), "set after {set}");
        assert!(first(&old, 60.0, true) > 40.0);
        assert!(new[..295].iter().all(|&s| s != Some(true)));
        assert!(first(&new, 120.0, false) <= first(&old, 120.0, false) + 0.3);
    }

    #[test]
    fn pauses_that_may_lower_the_floor_clear_sooner() {
        let lv = talk(180.0, |t| if (60.0..120.0).contains(&t) { -40.0 } else { -60.0 });
        let low = Rule { lower_db: Some(3.0), ..RULE };
        let (a, b) = (first(&states(&lv, low), 120.0, false), first(&states(&lv, RULE), 120.0, false));
        assert!(a <= 9.0 && b >= a, "{a} {b}");
    }

    #[test]
    fn a_steady_room_reads_as_the_minute_does() {
        for db in [-60.0, -50.0, -35.0] {
            let lv = talk(90.0, |_| db);
            assert_eq!(states(&lv, RULE), states(&lv, V60), "{db}");
        }
    }

    #[test]
    fn one_loud_pause_does_not_count() {
        let lv = talk(120.0, |t| if (80.0..84.0).contains(&t) { -40.0 } else { -60.0 });
        assert!(states(&lv, RULE).iter().all(|&s| s != Some(true)));
    }

    #[test]
    fn hysteresis_holds_the_state_near_the_threshold() {
        // the figure swings slowly around 28 dB by +-0.5 dB
        let lv = talk(400.0, |t| -48.4 + 0.5 * (t / 40.0).sin());
        let flips = |r| states(&lv, r).windows(2).filter(|w| w[0] != w[1]).count();
        let h = Rule { hyst_db: 2.0, ..V60 };
        assert!(flips(h) <= flips(V60));
        assert!(flips(h) <= 2);
    }

    #[test]
    fn no_pause_means_no_answer() {
        let lv = vec![-20.0; frames(30.0)];
        assert!(states(&lv, RULE).iter().all(|s| s.is_none()));
    }

    /// Levels of phrases of 2.5 to 4.5 s joined by breaths of 0.4 to 0.5 s `under` dB under the voice, with a pause of 0.8 s in the room
    /// (-60 dB) after every `every` phrases; `closures`: a stop closure of 60 ms down to the room about once a second.
    fn breather(under: f64, every: usize, closures: bool, edges: bool) -> Vec<f64> {
        let mut o = vec![];
        let mut z = 12345u64;
        let mut u = || {
            z = z.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            (z >> 40) as f64 / (1u64 << 24) as f64
        };
        for i in 1..=60 {
            for k in 0..frames(2.5 + 2.0 * u()) {
                o.push(if closures && k % 50 > 46 { -60.0 + 2.0 * u() } else { -20.0 - 8.0 * u() });
            }
            if i % every == 0 {
                o.extend((0..frames(0.8)).map(|_| -61.0 + 2.0 * u()));
            } else {
                let e = if edges { 2 } else { 0 };
                o.extend((0..e).map(|_| -60.0));
                o.extend((0..frames(0.4 + 0.1 * u())).map(|_| -23.0 - under + 3.0 * (u() - 0.5)));
                o.extend((0..e).map(|_| -60.0));
            }
        }
        o
    }

    /// Share of the updates with a figure that are noisy.
    fn noisy_share(lv: &[f64], r: Rule) -> f64 {
        let s: Vec<bool> = states(lv, r).into_iter().flatten().collect();
        s.iter().filter(|&&x| x).count() as f64 / s.len() as f64
    }

    /// The review's case (2026-12-22): breaths between phrases in a quiet room pass for pauses of a louder one.
    #[test]
    fn breaths_fool_short_pauses() {
        let first = Rule { recent: Recent::Pauses { k: 2, min_pause_s: 0.3, tail_s: 4.0 }, jump_db: 6.0, lower_db: Some(6.0), set_under_db: 1.0, hyst_db: 2.0, ..V60 };
        for every in [4, 8] {
            let lv = breather(20.0, every, false, false);
            assert_eq!(noisy_share(&lv, V60), 0.0);
            assert!(noisy_share(&lv, first) > 0.3);
            // N: silent edges at the breaths, or closures in the phrases, tell a breath from a room; without either no level can
            assert!(noisy_share(&breather(20.0, every, true, false), N) < 0.01);
            assert!(noisy_share(&breather(20.0, every, false, true), N) < 0.02);
            assert!(noisy_share(&lv, N) > 0.2);
        }
    }

    #[test]
    fn n_sees_a_louder_room_within_20_s() {
        let lv = talk(180.0, |t| if (60.0..120.0).contains(&t) { -40.0 } else { -60.0 });
        let s = states(&lv, N);
        let set = first(&s, 60.0, true);
        assert!((12.0..=20.0).contains(&set), "set after {set}");
        assert!(first(&s, 120.0, false) <= 20.0);
        assert!(s[..300].iter().all(|&x| x != Some(true)));
    }

    #[test]
    fn shared_run_is_the_unit() {
        let lv = talk(150.0, |t| if t > 70.0 { -45.0 } else { -60.0 });
        let q = Rule { recent: Recent::Quiet { tail_s: 5.0 }, jump_db: 3.0, ..V60 };
        let rules = [V60, RULE, q];
        for (r, o) in rules.iter().zip(run_all(&lv, &rules)) {
            let got: Vec<Option<bool>> = o.iter().map(|x| x.0.map(|_| x.1)).collect();
            assert_eq!(got, states(&lv, *r));
        }
    }
}
