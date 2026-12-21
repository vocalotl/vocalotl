//! Live passage tracking: which sentence (and word) of a known passage the reader is on, while they read.
//! Research: docs/research/prereg-live-passage-tracking.md and live-passage-tracking-results.md.
//!
//! `Tracker` (candidate C2, "stream"): streaming log-mel (`FeatStream`), the CNN layer by layer on new frames (`CnnStream`,
//! 33 frames of look-ahead), one forward Viterbi step per frame over the passage graph with sentence jumps (`decode::Online`).
//! The frame's position is the best state; the shown sentence changes after `hyst` + 1 consecutive frames agree.
//! `rerun_positions` (candidate C1, "re-run") is the offline pipeline re-run on the growing buffer.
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
}

impl Default for LiveConfig {
    fn default() -> Self {
        LiveConfig { loud: false, jump: 40.0, hyst: 15, min_frames: 50 }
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
        Tracker {
            sent: sentence_of_words(words.len(), starts),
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
            let s = self.online.step(&self.graph, &self.params, &self.em);
            let w = self.graph.state_word(s);
            let d = self.sentence_of(w);
            self.pos.sentence = self.hyst.feed(d);
            self.pos.word = w;
            self.frames.push((d, w));
        }
        self.pos.frames = self.online.frames;
    }
}
