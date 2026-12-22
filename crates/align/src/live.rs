//! Live passage tracking: which sentence (and word) of a known passage the reader is on, while they read.
//! Research: docs/research/prereg-live-passage-tracking.md and live-passage-tracking-results.md.
//!
//! `Tracker` (candidate C2, "stream"): streaming log-mel (`FeatStream`), the CNN layer by layer on new frames (`CnnStream`,
//! 33 frames of look-ahead), one forward Viterbi step per frame over the passage graph with sentence jumps (`decode::Online`).
//! The frame's position is the best state; the shown sentence changes after `hyst` + 1 consecutive frames agree.
//! Round 2 (docs/research/prereg-live-tracking-round2.md): the same front end and forward pass, with a different decision layer,
//! `LagRule` / `Decider`: a move to the next sentence is shown at once (after `fwd_hyst` + 1 agreeing frames); any other move only
//! when the best path traced back `lag` frames is already in the new sentence (fixed-lag traceback) and the best state leads the
//! best state of every other sentence by at least `margin`.
use crate::cnn::{CnnStream, Model};
use crate::decode::{self, Compiled, Online, Params};
use crate::features::FeatStream;

#[derive(Clone, Debug)]
pub struct LiveConfig {
    /// band means over loud frames only (else all frames)
    pub loud: bool,
    /// sentence jump cost (1e9 = off)
    pub jump: f32,
    /// frames that must agree before the shown sentence changes (0 = follow every frame)
    pub hyst: usize,
    /// frames of audio before the first decision (before it, sentence 0 is shown)
    pub min_frames: usize,
    /// round-2 decision layer (replaces the hysteresis when set)
    pub rule: Option<LagRule>,
}

impl Default for LiveConfig {
    fn default() -> Self {
        LiveConfig { loud: false, jump: 40.0, hyst: 15, min_frames: 50, rule: None }
    }
}

/// The live decoder parameters: the shipped robust ones plus sentence jumps.
pub fn live_params(jump: f32) -> Params {
    Params { jump_pen: jump, ..Params::robust(0.5, 4) }
}

/// Sentence index of every word from the sentence start words (sorted).
pub fn sentence_of_words(n_words: usize, starts: &[usize]) -> Vec<u16> {
    let mut s = vec![0u16; n_words];
    let mut k = 0u16;
    for (w, v) in s.iter_mut().enumerate() {
        while (k as usize + 1) < starts.len() && starts[k as usize + 1] <= w {
            k += 1;
        }
        *v = k;
    }
    s
}

/// Hysteresis on frame decisions: the shown value changes after `hyst` + 1 consecutive equal decisions.
#[derive(Clone, Debug)]
pub struct Hysteresis {
    pub shown: i32,
    cand: i32,
    run: usize,
    hyst: usize,
}

impl Hysteresis {
    pub fn new(start: i32, hyst: usize) -> Hysteresis {
        Hysteresis { shown: start, cand: start, run: 0, hyst }
    }
    pub fn feed(&mut self, v: i32) -> i32 {
        if v == self.cand {
            self.run += 1;
        } else {
            self.cand = v;
            self.run = 1;
        }
        if self.cand != self.shown && self.run > self.hyst {
            self.shown = self.cand;
        }
        self.shown
    }
}

/// Round-2 decision layer settings.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct LagRule {
    /// frames the best path is traced back: a slow change needs the path's state that many frames ago in the new sentence (0: no check)
    pub lag: usize,
    /// a slow change needs the best state to lead the best state of every other sentence by at least this (log score)
    pub margin: f32,
    /// a fast change is shown after `fwd_hyst` + 1 consecutive frames agree
    pub fwd_hyst: usize,
    /// fast changes: only to the next sentence (true) or any forward change (false); every other change is slow
    pub next_only: bool,
}

/// The round-2 decision: per frame, the best state's sentence `now`, the sentence of the best path `lag` frames back `lagged`,
/// and the best state's lead over every other sentence `margin`; returns the sentence shown.
#[derive(Clone, Debug)]
pub struct Decider {
    pub shown: i32,
    cand: i32,
    run: usize,
    rule: LagRule,
}

impl Decider {
    pub fn new(start: i32, rule: LagRule) -> Decider {
        Decider { shown: start, cand: start, run: 0, rule }
    }
    pub fn feed(&mut self, now: i32, lagged: i32, margin: f32) -> i32 {
        if now == self.shown {
            self.cand = now;
            self.run = 0;
            return self.shown;
        }
        if now == self.cand {
            self.run += 1;
        } else {
            self.cand = now;
            self.run = 1;
        }
        let fast = if self.rule.next_only { now == self.shown + 1 } else { now > self.shown };
        if fast {
            if self.run > self.rule.fwd_hyst {
                self.shown = now;
            }
        } else if (self.rule.lag == 0 || lagged == now) && margin >= self.rule.margin {
            self.shown = now;
        }
        self.shown
    }
}

/// Sentence of every state (`n_states` + 1 entries; the virtual start and the states before the first word: sentence 0).
pub fn state_sentences(g: &Compiled, sent: &[u16]) -> Vec<i32> {
    let mut v: Vec<i32> = (0..g.n_states()).map(|s| {
        let w = g.state_word(s);
        if w < 0 { 0 } else { sent[w as usize] as i32 }
    }).collect();
    v.push(0);
    v
}

/// The best state's lead over the best state of any other sentence (scores shifted so that the best is 0).
pub fn sentence_margin(scores: &[f32], ss: &[i32], best: usize) -> f32 {
    let b = ss[best];
    let mut other = decode::NEG;
    for (s, &v) in scores.iter().enumerate() {
        if ss[s] != b && v > other {
            other = v;
        }
    }
    scores[best] - other
}

/// Fixed-lag traceback over a ring of the newest backpointer rows.
pub struct LagRing {
    n: usize,
    lag: usize,
    rows: Vec<u32>,
    head: usize,
    filled: usize,
}

impl LagRing {
    pub fn new(n_states: usize, lag: usize) -> LagRing {
        LagRing { n: n_states, lag, rows: vec![0; n_states * lag.max(1)], head: 0, filled: 0 }
    }
    /// The row for the next frame's backpointers.
    pub fn next_row(&mut self) -> &mut [u32] {
        let h = self.head;
        &mut self.rows[h * self.n..(h + 1) * self.n]
    }
    /// After the next row is written: advance.
    pub fn commit(&mut self) {
        self.head = (self.head + 1) % self.lag.max(1);
        self.filled = (self.filled + 1).min(self.lag.max(1));
    }
    /// The state `lag` frames before the newest frame on the path that ends in `best` (n_states: before the first frame).
    pub fn trace(&self, best: usize) -> usize {
        self.trace_back(best, self.lag)
    }
    /// The same `n` <= `lag` frames before the newest frame.
    pub fn trace_back(&self, best: usize, n: usize) -> usize {
        let mut cur = best;
        let l = self.lag.max(1);
        for k in 0..n.min(self.lag) {
            if k >= self.filled || cur >= self.n {
                return self.n;
            }
            let r = (self.head + l - 1 - k) % l;
            cur = self.rows[r * self.n + cur] as usize;
        }
        cur
    }
    pub fn bytes(&self) -> usize {
        self.rows.len() * 4
    }
}

/// What the tracker reports after a block of audio.
#[derive(Clone, Copy, Debug, Default)]
pub struct Position {
    /// sentence shown (0-based)
    pub sentence: i32,
    /// word of the newest decided frame (-1 before the first word)
    pub word: i32,
    /// frames decided so far (frame t is centred at 12.5 ms + 10 ms t)
    pub frames: usize,
}

/// Streaming front-end and CNN: audio in, log-posterior rows out (nothing before `min_frames` frames of audio).
pub struct Front {
    feat: FeatStream,
    cnn: CnnStream,
    started: bool,
    min_frames: usize,
}

impl Front {
    pub fn new(m: &Model, loud: bool, min_frames: usize) -> Front {
        Front { feat: FeatStream::new(loud), cnn: CnnStream::new(m), started: false, min_frames }
    }
    /// Feed audio; returns the new log-posterior rows (n x n_classes).
    pub fn push(&mut self, m: &Model, audio: &[f32]) -> Vec<f32> {
        self.feat.push(&m.fe, audio);
        if !self.started && self.feat.frames() < self.min_frames {
            return vec![];
        }
        self.started = true;
        let f = self.feat.take(m.range, m.scale);
        self.cnn.push(m, &f)
    }
}

pub struct Tracker {
    graph: Compiled,
    params: Params,
    sent: Vec<u16>,
    front: Front,
    online: Online,
    hyst: Hysteresis,
    lag: Option<(Decider, LagRing, Vec<i32>)>,
    em: Vec<f32>,
    pub pos: Position,
    /// per decided frame: (sentence decision before hysteresis, word); kept for evaluation, cleared by `take_frames`
    pub frames: Vec<(i32, i32)>,
}

impl Tracker {
    /// `words`: the passage graph; `starts`: index of the first word of every sentence.
    pub fn new(m: &Model, words: &decode::Words, starts: &[usize], cfg: LiveConfig) -> Tracker {
        let params = live_params(cfg.jump);
        let mut graph = decode::compile(words, params.d);
        graph.set_sentence_starts(starts);
        let online = Online::new(&graph);
        let sent = sentence_of_words(words.len(), starts);
        let lag = cfg.rule.map(|r| (Decider::new(0, r), LagRing::new(graph.n_states(), r.lag), state_sentences(&graph, &sent)));
        Tracker {
            sent,
            lag,
            params,
            online,
            graph,
            front: Front::new(m, cfg.loud, cfg.min_frames),
            hyst: Hysteresis::new(0, cfg.hyst),
            em: vec![0.0; m.ncls],
            pos: Position::default(),
            frames: vec![],
        }
    }

    pub fn n_states(&self) -> usize {
        self.graph.n_states()
    }

    /// Bytes of the fixed-lag traceback ring (0 without the round-2 rule).
    pub fn ring_bytes(&self) -> usize {
        self.lag.as_ref().map_or(0, |l| l.1.bytes())
    }

    fn sentence_of(&self, word: i32) -> i32 {
        if word < 0 {
            0
        } else {
            self.sent[word as usize] as i32
        }
    }

    /// Feed audio (16 kHz mono); returns the position after it.
    pub fn push(&mut self, m: &Model, audio: &[f32]) -> Position {
        let lp = self.front.push(m, audio);
        self.decode(m, &lp);
        self.pos
    }

    fn decode(&mut self, m: &Model, lp: &[f32]) {
        for row in lp.chunks(m.ncls) {
            for k in 0..m.ncls {
                self.em[k] = row[k] - self.params.alpha * m.log_prior[k];
            }
            let w;
            let d;
            if let Some((dec, ring, ss)) = self.lag.as_mut() {
                let s = self.online.step_bp(&self.graph, &self.params, &self.em, Some(ring.next_row()));
                ring.commit();
                w = self.graph.state_word(s);
                d = ss[s];
                let lagged = ss[ring.trace(s)];
                let mg = sentence_margin(self.online.scores(), ss, s);
                self.pos.sentence = dec.feed(d, lagged, mg);
            } else {
                let s = self.online.step(&self.graph, &self.params, &self.em);
                w = self.graph.state_word(s);
                d = self.sentence_of(w);
                self.pos.sentence = self.hyst.feed(d);
            }
            self.pos.word = w;
            self.frames.push((d, w));
        }
        self.pos.frames = self.online.frames;
    }
}
