//! Live passage tracking evaluation (docs/research/prereg-live-passage-tracking.md): runs the candidates over takes and writes
//! what each would have shown, frame by frame. Scored by bench/livetrack/score.py.
//! usage: live_eval MODEL.bin TAKES.tsv CONFIGS.txt OUT.tsv [threads]
//!   TAKES.tsv: id, audio.f32 (16 kHz), graph (lib.rs parse_graph), sentence start words (comma separated)
//!   CONFIGS.txt, one per line:  OFF  |  C2 loud=0|1 J=<cost|off> H=<frames>  |  C1 R=<seconds> E=<frames> J=<cost|off>
//!   |  C3 loud=0|1 J=<cost|off> L=<lag frames> M=<margin> HF=<frames> B=next|fwd [W=0]   (round 2: live::LagRule; B: fast changes
//!   only to the next sentence, or any forward change; W=0: no word timeline in the output, which keeps a large grid small)
//! OUT.tsv rows: id, config, n_audio_frames, shown sentence per 10 ms of audio time (run-length "v:n,..."), shown word per 10 ms,
//!   decision per decided frame (sentence; OFF: the offline alignment's sentence per frame).
//! Audio arrives in 100 ms blocks; what a block makes the tracker show is shown from the end of that block (C2) or from the
//! time of the run (C1) until the next update.
use std::collections::BTreeSet;
use std::io::Write;
use std::sync::{Arc, Mutex};
use vocalotl_align::cnn::Model;
use vocalotl_align::decode::{self, Online};
use vocalotl_align::live::{live_params, sentence_margin, sentence_of_words, state_sentences, Decider, Front, Hysteresis, LagRule};
use vocalotl_align::parse_graph;

const BLOCK: usize = 1600;

#[derive(Clone, Debug)]
enum Cfg {
    Off,
    C2 { loud: bool, j: f32, h: usize },
    C1 { r: f32, e: usize, j: f32 },
    C3 { loud: bool, j: f32, rule: LagRule, words: bool },
}

impl Cfg {
    /// (loud, jump) of the streaming candidates
    fn stream(&self) -> Option<(bool, f32)> {
        match *self {
            Cfg::C2 { loud, j, .. } | Cfg::C3 { loud, j, .. } => Some((loud, j)),
            _ => None,
        }
    }
}

fn jv(s: &str) -> f32 {
    if s == "off" {
        1e9
    } else {
        s.parse().expect("J")
    }
}

fn parse_cfg(l: &str) -> Cfg {
    let f: Vec<&str> = l.split_whitespace().collect();
    let kv = |k: &str| f.iter().find_map(|x| x.strip_prefix(&format!("{}=", k))).unwrap_or_else(|| panic!("{} missing in {}", k, l));
    match f[0] {
        "OFF" => Cfg::Off,
        "C2" => Cfg::C2 { loud: kv("loud") == "1", j: jv(kv("J")), h: kv("H").parse().unwrap() },
        "C1" => Cfg::C1 { r: kv("R").parse().unwrap(), e: kv("E").parse().unwrap(), j: jv(kv("J")) },
        "C3" => Cfg::C3 {
            loud: kv("loud") == "1",
            j: jv(kv("J")),
            rule: LagRule {
                lag: kv("L").parse().unwrap(),
                margin: kv("M").parse().unwrap(),
                fwd_hyst: kv("HF").parse().unwrap(),
                next_only: match kv("B") {
                    "next" => true,
                    "fwd" => false,
                    x => panic!("B={}", x),
                },
            },
            words: f.iter().find_map(|x| x.strip_prefix("W=")) != Some("0"),
        },
        _ => panic!("bad config {}", l),
    }
}

fn rle(v: &[i32]) -> String {
    let mut s = String::new();
    let mut i = 0;
    while i < v.len() {
        let mut j = i;
        while j < v.len() && v[j] == v[i] {
            j += 1;
        }
        if !s.is_empty() {
            s.push(',');
        }
        s += &format!("{}:{}", v[i], j - i);
        i = j;
    }
    s
}

/// Fill a per-10-ms display from updates (audio frame from which it holds, value).
fn timeline(n: usize, ups: &[(usize, i32)], start: i32) -> Vec<i32> {
    let mut v = vec![start; n];
    for (k, &(from, val)) in ups.iter().enumerate() {
        let to = ups.get(k + 1).map_or(n, |u| u.0).min(n);
        for x in v.iter_mut().take(to).skip(from.min(n)) {
            *x = val;
        }
    }
    v
}

fn eval_take(m: &Model, line: &str, cfgs: &[(String, Cfg)]) -> Vec<String> {
    let f: Vec<&str> = line.split('\t').collect();
    let id = f[0];
    let bytes = std::fs::read(f[1]).expect("audio");
    let audio: Vec<f32> = bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    let words = parse_graph(f[2]).expect("graph");
    let starts: Vec<usize> = f[3].split(',').map(|x| x.parse().unwrap()).collect();
    let sent = sentence_of_words(words.len(), &starts);
    let so = |w: i32| if w < 0 { 0 } else { sent[w as usize] as i32 };
    let na = (audio.len() + 159) / 160;
    let mut out = vec![];
    let row = |name: &str, ds: &[i32], dw: &[i32], dec: &[i32]| format!("{}\t{}\t{}\t{}\t{}\t{}", id, name, na, rle(ds), rle(dw), rle(dec));

    // offline app alignment of the finished take
    if cfgs.iter().any(|c| matches!(c.1, Cfg::Off)) {
        let p = decode::Params::robust(0.5, 4);
        let g = decode::compile(&words, p.d);
        let (t, lp) = m.posteriors(&audio);
        let al = decode::align(&g, &p, &lp, t, m.ncls, &m.log_prior);
        let dec: Vec<i32> = al.path.iter().map(|&s| so(g.state_word(s as usize))).collect();
        out.push(row("OFF", &[], &[], &dec));
    }

    // C2 / C3: posteriors per front-end variant, with the block each frame arrived in
    let louds: BTreeSet<bool> = cfgs.iter().filter_map(|c| c.1.stream().map(|x| x.0)).collect();
    for loud in louds {
        let mut front = Front::new(m, loud, 50);
        let mut lp = vec![];
        let mut blk = vec![];
        for (k, c) in audio.chunks(BLOCK).enumerate() {
            let r = front.push(m, c);
            blk.extend(std::iter::repeat(k).take(r.len() / m.ncls));
            lp.extend(r);
        }
        let js: BTreeSet<u32> = cfgs.iter().filter_map(|c| c.1.stream().filter(|x| x.0 == loud).map(|x| x.1.to_bits())).collect();
        for jb in js {
            let j = f32::from_bits(jb);
            let p = live_params(j);
            let mut g = decode::compile(&words, p.d);
            g.set_sentence_starts(&starts);
            let ns = g.n_states();
            let ss = state_sentences(&g, &sent);
            let need_bp = cfgs.iter().any(|c| matches!(c.1, Cfg::C3 { loud: l, j: cj, .. } if l == loud && cj.to_bits() == jb));
            let mut on = Online::new(&g);
            let mut em = vec![0f32; m.ncls];
            let nf = blk.len();
            let mut ws = Vec::with_capacity(nf);
            let mut best = Vec::with_capacity(nf);
            let mut marg = Vec::with_capacity(nf);
            let mut bp = if need_bp { vec![0u32; nf * ns] } else { vec![] };
            for (t, r) in lp.chunks(m.ncls).enumerate() {
                for k in 0..m.ncls {
                    em[k] = r[k] - p.alpha * m.log_prior[k];
                }
                let s = if need_bp { on.step_bp(&g, &p, &em, Some(&mut bp[t * ns..(t + 1) * ns])) } else { on.step(&g, &p, &em) };
                ws.push(g.state_word(s));
                best.push(s);
                if need_bp {
                    marg.push(sentence_margin(on.scores(), &ss, s));
                }
            }
            // the state `lag` frames back on the best path ending at frame t (ns: before the first frame)
            let trace = |t: usize, lag: usize| -> usize {
                let mut cur = best[t];
                for k in 0..lag {
                    if k > t || cur >= ns {
                        return ns;
                    }
                    cur = bp[(t - k) * ns + cur] as usize;
                }
                cur
            };
            if let Ok(dir) = std::env::var("LIVE_DUMP") {
                // development only: per decided frame the block, the best state's sentence and word, the margin and the lagged sentences
                if need_bp {
                    let lags = [25usize, 50, 75, 100, 150, 200];
                    let mut o = format!("{{\"id\":\"{}\",\"loud\":{},\"j\":{},\"na\":{},\"blk\":{:?},\"now\":{:?},\"word\":{:?},\"marg\":[", id, loud, j, na, blk, best.iter().map(|&s| ss[s]).collect::<Vec<_>>(), ws);
                    o += &marg.iter().map(|x| format!("{:.2}", x.min(999.0))).collect::<Vec<_>>().join(",");
                    o += "],\"lag\":{";
                    o += &lags.iter().map(|&l| format!("\"{}\":{:?}", l, (0..nf).map(|t| ss[trace(t, l)]).collect::<Vec<_>>())).collect::<Vec<_>>().join(",");
                    o += "}}\n";
                    let f = format!("{}/{}_{}_{}.json", dir, id.replace('|', "_"), loud as u8, j);
                    std::fs::write(f, o).unwrap();
                }
            }
            for (name, c) in cfgs {
                let mut with_words = true;
                let dec: Vec<i32> = match *c {
                    Cfg::C2 { loud: l, j: cj, h } if l == loud && cj.to_bits() == jb => {
                        let mut hy = Hysteresis::new(0, h);
                        ws.iter().map(|&w| hy.feed(so(w))).collect()
                    }
                    Cfg::C3 { loud: l, j: cj, rule, words } if l == loud && cj.to_bits() == jb => {
                        with_words = words;
                        let mut d = Decider::new(0, rule);
                        (0..nf).map(|t| d.feed(ss[best[t]], ss[trace(t, rule.lag)], marg[t])).collect()
                    }
                    _ => continue,
                };
                let (mut us, mut uw) = (vec![], vec![]);
                for (fi, &k) in blk.iter().enumerate() {
                    let last = blk.get(fi + 1).map_or(true, |&k2| k2 != k);
                    if last {
                        us.push((10 * (k + 1), dec[fi]));
                        uw.push((10 * (k + 1), ws[fi]));
                    }
                }
                out.push(row(name, &timeline(na, &us, 0), &if with_words { timeline(na, &uw, -1) } else { vec![] }, &dec));
            }
        }
    }

    // C1: the offline pipeline re-run on the growing buffer every R seconds
    let rs: BTreeSet<u32> = cfgs.iter().filter_map(|c| if let Cfg::C1 { r, .. } = c.1 { Some(r.to_bits()) } else { None }).collect();
    for rb in rs {
        let r = f32::from_bits(rb);
        let mine: Vec<&(String, Cfg)> = cfgs.iter().filter(|c| matches!(c.1, Cfg::C1 { r: x, .. } if x.to_bits() == rb)).collect();
        let js: BTreeSet<u32> = mine.iter().map(|c| if let Cfg::C1 { j, .. } = c.1 { j.to_bits() } else { 0 }).collect();
        let graphs: Vec<(u32, decode::Params, decode::Compiled)> = js
            .iter()
            .map(|&jb| {
                let p = live_params(f32::from_bits(jb));
                let mut g = decode::compile(&words, p.d);
                g.set_sentence_starts(&starts);
                (jb, p, g)
            })
            .collect();
        // per config: updates and decisions
        let mut st: Vec<(Vec<(usize, i32)>, Vec<(usize, i32)>, Vec<i32>)> = mine.iter().map(|_| (vec![], vec![], vec![])).collect();
        let step = (r * 16000.0).round() as usize;
        let mut n = step;
        while n <= audio.len() {
            let (t, lp) = m.posteriors(&audio[..n]);
            let from = (n + 159) / 160;
            for (jb, p, g) in &graphs {
                let mut on = Online::new(g);
                let mut em = vec![0f32; m.ncls];
                let mut ws = Vec::with_capacity(t);
                for row in lp.chunks(m.ncls) {
                    for k in 0..m.ncls {
                        em[k] = row[k] - p.alpha * m.log_prior[k];
                    }
                    ws.push(g.state_word(on.step(g, p, &em)));
                }
                for (ci, c) in mine.iter().enumerate() {
                    let Cfg::C1 { j, e, .. } = c.1 else { continue };
                    if j.to_bits() != *jb || t <= e {
                        continue;
                    }
                    let pos = t - 1 - e;
                    let s = &mut st[ci];
                    s.0.push((from, so(ws[pos])));
                    s.1.push((from, ws[pos]));
                    for &w in ws.iter().take(pos + 1).skip(s.2.len()) {
                        s.2.push(so(w));
                    }
                }
            }
            n += step;
        }
        for (ci, c) in mine.iter().enumerate() {
            let s = &st[ci];
            out.push(row(&c.0, &timeline(na, &s.0, 0), &timeline(na, &s.1, -1), &s.2));
        }
    }
    out
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() < 5 {
        eprintln!("usage: live_eval MODEL.bin TAKES.tsv CONFIGS.txt OUT.tsv [threads]");
        std::process::exit(2);
    }
    let m = Arc::new(Model::load(&std::fs::read(&a[1]).expect("model")).expect("model format"));
    let takes: Vec<String> = std::fs::read_to_string(&a[2]).expect("takes").lines().filter(|l| !l.trim().is_empty()).map(String::from).collect();
    let cfgs: Arc<Vec<(String, Cfg)>> = Arc::new(
        std::fs::read_to_string(&a[3]).expect("configs").lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')).map(|l| (l.to_string(), parse_cfg(l))).collect(),
    );
    let nth: usize = a.get(5).map_or(4, |x| x.parse().unwrap());
    let out = Arc::new(Mutex::new(std::io::BufWriter::new(std::fs::File::create(&a[4]).expect("out"))));
    let next = Arc::new(Mutex::new(0usize));
    let takes = Arc::new(takes);
    let hs: Vec<_> = (0..nth)
        .map(|_| {
            let (m, cfgs, out, next, takes) = (m.clone(), cfgs.clone(), out.clone(), next.clone(), takes.clone());
            std::thread::spawn(move || loop {
                let i = {
                    let mut n = next.lock().unwrap();
                    *n += 1;
                    *n - 1
                };
                if i >= takes.len() {
                    break;
                }
                let rows = eval_take(&m, &takes[i], &cfgs);
                let mut o = out.lock().unwrap();
                for r in rows {
                    writeln!(o, "{}", r).unwrap();
                }
                if i % 50 == 0 {
                    eprintln!("{} / {}", i, takes.len());
                }
            })
        })
        .collect();
    for h in hs {
        h.join().unwrap();
    }
}
