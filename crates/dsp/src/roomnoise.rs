//! Is the room too noisy for a live measure? The rule `N2:r12/0.01/6` of `docs/research/prereg-live-breath5.md`, which passed its
//! confirm run (`docs/research/live-breath5-results.md`): it takes the levels of the microphone's 20 ms frames (`checks::frame_db`) and
//! knows nothing of the measure.
//!
//! Every 0.2 s of audio: voice over noise is the loud level of the last minute (95th percentile) minus its floor (the median of the
//! pauses of at least 0.6 s, `checks::voice_over_floor`). That floor sees a louder room only after about 50 s, so the last
//! [`PAUSES`] shorter pauses may move it: up, to the quietest of them, when each is over it by more than [`MOVE_DB`] and the quietest
//! frames of the last [`QUIET_S`] rose as much (a room lifts every frame, a breath only its own); down, to the loudest of them, when
//! each is under it by more than that.

use crate::checks::{pct, voice_over_floor, DIGITAL_SILENCE_DB, FRAME_S, PAUSE_FRACTION};
use std::collections::VecDeque;

/// Audio the voice level and the floor are read over (s).
pub const MINUTE_S: f64 = 60.0;
/// Too noisy under this voice over noise (dB), and no longer from [`CLEAR_DB`] on: 1 dB either side of the 28 dB of the gate study.
pub const SET_DB: f64 = 27.0;
pub const CLEAR_DB: f64 = 29.0;
/// Frames between two evaluations (0.2 s).
const STEP: usize = 10;
const PAUSES: usize = 3;
const MIN_PAUSE_S: f64 = 0.3;
/// A short pause is told from speech against the quietest frames of the last this many seconds.
const TAIL_S: f64 = 4.0;
const MOVE_DB: f64 = 6.0;
const QUIET_S: f64 = 12.0;
const QUIET_PCT: f64 = 0.01;

fn frames(s: f64) -> usize {
    (s / FRAME_S).round() as usize
}

struct Pause {
    /// First frame and end, counted without digital silence.
    start: usize,
    end: usize,
    level_db: f64,
}

#[derive(Default)]
pub struct RoomNoise {
    /// Levels of the last minute.
    lv: VecDeque<f64>,
    pushed: usize,
    /// Frames so far that were not digital silence.
    heard: usize,
    pauses: VecDeque<Pause>,
    minute_db: Option<f64>,
    noisy: bool,
}

impl RoomNoise {
    /// The level (dB, `checks::frame_db`) of the next 20 ms frame of the microphone.
    pub fn push(&mut self, level_db: f64) {
        self.pushed += 1;
        self.heard += (level_db > DIGITAL_SILENCE_DB) as usize;
        self.lv.push_back(level_db);
        if self.lv.len() > frames(MINUTE_S) {
            self.lv.pop_front();
        }
        // after 9, 19, ... frames: the resampler holds back less than one, so these are the frames in at 0.2, 0.4, ... s, as in the study
        if (self.pushed + 1) % STEP == 0 {
            self.evaluate();
        }
    }

    /// Too noisy to show a reading, at the last evaluation; None without a pause of 0.6 s in the last minute (nothing can be judged).
    pub fn too_noisy(&self) -> Option<bool> {
        self.minute_db.map(|_| self.noisy)
    }

    /// Voice over noise (dB) at the last evaluation with the minute's own floor, `checks::check_audio`'s figure of that audio.
    pub fn minute_db(&self) -> Option<f64> {
        self.minute_db
    }

    /// The levels of the last minute without digital silence: a microphone's first blocks can be exact zeros.
    pub(crate) fn levels(&self) -> Vec<f64> {
        self.lv.iter().copied().filter(|&d| d > DIGITAL_SILENCE_DB).collect()
    }

    fn evaluate(&mut self) {
        let lv = self.levels();
        self.minute_db = voice_over_floor(&lv);
        if lv.len() < 10 {
            return;
        }
        let loud = pct(&lv, 0.95);
        self.find_pauses(&lv, loud);
        let Some(minute) = self.minute_db else { return };
        let v = self.moved_floor(&lv, loud - minute).map_or(minute, |floor| loud - floor);
        self.noisy = v < if self.noisy { CLEAR_DB } else { SET_DB };
    }

    fn moved_floor(&self, lv: &[f64], floor: f64) -> Option<f64> {
        if self.pauses.len() < PAUSES {
            return None;
        }
        let last = || self.pauses.iter().rev().take(PAUSES).map(|p| p.level_db);
        let (quietest, loudest) = (last().fold(f64::INFINITY, f64::min), last().fold(f64::NEG_INFINITY, f64::max));
        if quietest > floor + MOVE_DB && quiet_rose(lv) {
            Some(quietest)
        } else if loudest < floor - MOVE_DB {
            Some(loudest)
        } else {
            None
        }
    }

    fn find_pauses(&mut self, lv: &[f64], loud: f64) {
        while self.pauses.front().is_some_and(|p| p.start + frames(MINUTE_S) < self.heard) {
            self.pauses.pop_front();
        }
        let tail = &lv[lv.len().saturating_sub(frames(TAIL_S))..];
        let quiet = pct(tail, 0.05);
        let below = quiet + PAUSE_FRACTION * (loud - quiet);
        let at = self.heard - tail.len();
        let mut from = None;
        for i in 0..=tail.len() {
            if i < tail.len() && tail[i] < below {
                from.get_or_insert(i);
            } else if let Some(a) = from.take().filter(|a| i - a >= frames(MIN_PAUSE_S)) {
                let new = Pause { start: at + a, end: at + i, level_db: pct(&tail[a..i], 0.5) };
                // the same pause is found again as it goes on and passes: the version that saw most of it counts
                match self.pauses.iter_mut().find(|p| p.start < new.end && new.start < p.end) {
                    Some(old) if new.end - new.start >= old.end - old.start => *old = new,
                    Some(_) => {}
                    None => self.pauses.push_back(new),
                }
            }
        }
    }
}

/// Whether the quietest frames of the last [`QUIET_S`] are over those of the whole minute by more than [`MOVE_DB`].
fn quiet_rose(lv: &[f64]) -> bool {
    let t = frames(QUIET_S);
    lv.len() >= t && pct(&lv[lv.len() - t..], QUIET_PCT) > pct(lv, QUIET_PCT) + MOVE_DB
}
