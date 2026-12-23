//! vocalotl-breath5: data of live breathiness round 5 (`docs/research/prereg-live-breath5.md`). Not part of the app.
//!   trace --manifest M.tsv --cmudict D --noise DIR --out T.jsonl [--n-a 6] [--threads N]    per speaker, every condition of `study`: frame levels,
//!         readings and local voice over noise. PRIVATE: per-speaker values.
//!   reso  --manifest M.tsv --cmudict D --noise DIR --out R.jsonl [--n-a 6]                   live resonance in noise (`reso`). PRIVATE.
//!   sim   --out S.jsonl --rules R1,R2,... T.jsonl ...                                        every rule on every trace, one line per speaker
//! Manifest as vocalotl-cues' (meta `sex=F|M`): a speaker's first n-a utterances are left out (the earlier studies' take A).
//! Rules are judged on what the app would show (`settle`).
use breath4::study::FS;
use breath5::reso;
use breath5::room::{rule, run_all, Rule};
use breath5::study::{conditions, Cond, Voices, PART_S};
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use vocalotl_align::cnn::Model;
use vocalotl_dsp::json::{num, parse, string, Value};
use vocalotl_dsp::live::LiveModels;
use vocalotl_pipeline::process::{process_utt, Config, UttIn, UttOut};
use vocalotl_pipeline::text;

static MODEL: &[u8] = include_bytes!("../../../crates/align/models/align.bin");
static LABELLER: &[u8] = include_bytes!("../../../crates/align/models/livevowel.bin");
const UPDATE_S: f64 = 0.2;
/// Speech kept before the first and after the last vowel of a clip cut to its speech (s).
const EDGE_S: f64 = 0.15;
/// Local voice over noise is counted in bins of 1 dB from here (the first and last bins take the rest).
const BIN0_DB: f64 = 10.0;
const BINS: usize = 36;

fn arg(a: &[String], k: &str) -> Option<String> {
    a.iter().position(|x| x == k).and_then(|i| a.get(i + 1).cloned())
}

fn need(a: &[String], k: &str) -> String {
    arg(a, k).unwrap_or_else(|| panic!("{k} is needed"))
}

fn load_noises(dir: &str) -> Vec<(String, Vec<f32>)> {
    let mut v: Vec<(String, Vec<f32>)> = std::fs::read_dir(dir)
        .expect("noise dir")
        .filter_map(|e| {
            let p = e.ok()?.path();
            let name = p.file_name()?.to_str()?.strip_suffix(".f32")?.to_string();
            let b = std::fs::read(&p).ok()?;
            Some((name, b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()))
        })
        .collect();
    v.sort_by(|a, b| a.0.cmp(&b.0));
    v
}

struct Speaker {
    id: String,
    sex: String,
    uts: Vec<UttIn>,
}

fn load_manifest(man: &str) -> Vec<Speaker> {
    let dir = std::path::Path::new(man).parent().unwrap_or(std::path::Path::new(".")).to_path_buf();
    let mut out: Vec<Speaker> = vec![];
    for l in std::fs::read_to_string(man).expect("manifest").lines() {
        let f: Vec<&str> = l.split('\t').collect();
        let sex = f[5].split(';').find_map(|kv| kv.strip_prefix("sex=")).unwrap_or("?");
        let u = UttIn { corpus: f[0].into(), speaker: f[1].into(), utt: f[2].into(), wav: dir.join(f[3]), text: f[4].into(), meta: vec![] };
        match out.iter_mut().find(|s| s.id == f[1]) {
            Some(s) => s.uts.push(u),
            None => out.push(Speaker { id: f[1].into(), sex: sex.into(), uts: vec![u] }),
        }
    }
    out
}

/// A clip as the app hears it, and its vowels (label, start, end).
type Clip<'a> = (&'a [f32], Vec<(String, f64, f64)>);

fn clips(outs: &[UttOut]) -> Vec<Clip<'_>> {
    outs.iter().filter_map(|o| o.audio_and_vowels()).filter(|x| !x.1.is_empty()).collect()
}

fn list(v: impl Iterator<Item = f64>, k: f64) -> String {
    v.map(|x| if x.is_finite() { format!("{:.0}", x * k) } else { "null".into() }).collect::<Vec<_>>().join(",")
}

fn cond_json(c: &Cond) -> String {
    let t = &c.trace;
    format!(
        "{{\"name\":{},\"rec\":{},\"truth\":{},\"mismatch\":{},\"speech\":\"{}\",\"value\":[{}],\"local\":[{}],\"lv\":[{}]}}",
        string(&t.name),
        string(&t.rec),
        num(t.truth[0]),
        t.mismatch,
        t.speech.iter().map(|&b| if b { '1' } else { '0' }).collect::<String>(),
        list(t.value.iter().map(|v| v.unwrap_or(f64::NAN)), 100.0),
        list(c.local.iter().copied(), 100.0),
        list(t.levels.iter().copied(), 100.0)
    )
}

fn trace_line(s: &Speaker, own: &[Clip], other: &[Clip], noises: &[(String, Vec<f32>)]) -> Option<String> {
    let cut: Vec<&[f32]> = own
        .iter()
        .map(|(x, v)| {
            let (a, b) = v.iter().fold((f64::INFINITY, 0.0f64), |m, w| (m.0.min(w.1), m.1.max(w.2)));
            let k = |t: f64| ((t.max(0.0) * FS as f64) as usize).min(x.len());
            &x[k(a - EDGE_S)..k(b + EDGE_S)]
        })
        .collect();
    if own.is_empty() || other.is_empty() {
        return None;
    }
    let v = Voices { clips: own.iter().map(|x| x.0).collect(), cut, other: other.iter().map(|x| x.0).collect() };
    let c: Vec<String> = conditions(&v, noises, &s.id).iter().map(cond_json).collect();
    Some(format!("{{\"id\":{},\"sex\":{},\"conds\":[{}]}}", string(&s.id), string(&s.sex), c.join(",")))
}

fn reso_line(s: &Speaker, own: &[Clip], noises: &[(String, Vec<f32>)], labeller: &Model, lm: &LiveModels) -> Option<String> {
    let tm = &lm.models.tmpl;
    let c: Vec<(&[f32], Vec<reso::Vowel>)> =
        own.iter().map(|(x, v)| (*x, v.iter().filter_map(|w| tm.index(&w.0).map(|k| (w.1, w.2, k))).collect())).collect();
    let pairs = |v: &[(f64, f64)]| {
        let n = |x: f64, k: f64| if x.is_finite() { format!("{:.0}", x * k) } else { "null".into() };
        v.iter().map(|p| format!("[{},{}]", n(p.0, 10.0), n(p.1, 1e4))).collect::<Vec<_>>().join(",")
    };
    let d: Vec<String> = reso::dots(&c, noises, &s.id, labeller, lm)
        .iter()
        .map(|d| format!("{{\"name\":{},\"rec\":{},\"same\":[{}],\"dots\":[{}]}}", string(&d.name), string(&d.rec), pairs(&d.same), pairs(&d.dots)))
        .collect();
    Some(format!("{{\"sex\":{},\"conds\":[{}]}}", string(&s.sex), d.join(",")))
}

/// `f` of every index on `threads` threads, written as lines in index order.
fn run_parallel(n: usize, threads: usize, out: &str, f: impl Fn(usize) -> Option<String> + Sync) {
    let (next, done) = (AtomicUsize::new(0), Mutex::new(vec![None; n]));
    std::thread::scope(|sc| {
        for _ in 0..threads.max(1) {
            sc.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::SeqCst);
                if i >= n {
                    break;
                }
                let l = f(i);
                done.lock().unwrap()[i] = l;
            });
        }
    });
    let mut w = std::io::BufWriter::new(std::fs::File::create(out).expect("out"));
    let lines = done.into_inner().unwrap();
    println!("speakers: {} of {n}", lines.iter().flatten().count());
    for l in lines.iter().flatten() {
        writeln!(w, "{l}").unwrap();
    }
}

/// What a live row shows.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Shown {
    None,
    Noisy,
    Reading,
}

/// Updates a state must hold before the app shows it (`Live.svelte`, `Settle` with 1000 ms).
const HOLD: usize = 5;

/// The states the app shows (`Settle` of `app/src/lib/liveannounce.ts`): a new state only once it has held; `None` at first.
fn settle(raw: impl Iterator<Item = Shown>) -> Vec<Shown> {
    let (mut cand, mut since, mut shown) = (Shown::None, 0, Shown::None);
    raw.enumerate()
        .map(|(i, v)| {
            if v != cand {
                (cand, since) = (v, i);
            }
            if i - since >= HOLD {
                shown = cand;
            }
            shown
        })
        .collect()
}

fn bin(db: f64) -> usize {
    ((db - BIN0_DB).floor().max(0.0) as usize).min(BINS - 1)
}

/// One rule on one trace, on the shown states. `noisy` and `reading`: updates by local voice over noise (bins of 1 dB); `n`, `shown`: all
/// updates, and those that show a state; `flips`: changes to or from "Too noisy"; `bad`: shown readings more than 1.3 dB from the same
/// speaker's clean one at the same time, of those that can be compared (`cmp`). Room changes: `set_s` and `clear_s`, from the rise to the
/// first update shown as noisy and from the fall to the first shown reading (null: never), and `miss`, readings from 15 s after the rise
/// to the fall, of the shown updates there; `loud_db`, `quiet_db`: median local voice over noise from 6 s after the rise and after the fall.
fn judge(name: &str, st: &[Option<bool>], speech: &[u8], value: &[f64], local: &[f64], clean: Option<&[f64]>) -> String {
    let raw = (0..speech.len()).map(|i| match st.get(i).copied().flatten() {
        None => Shown::None,
        _ if speech[i] != b'1' => Shown::None,
        Some(true) => Shown::Noisy,
        _ if !value[i].is_finite() => Shown::None,
        _ => Shown::Reading,
    });
    let v = settle(raw);
    let count = |s: Shown| v.iter().filter(|x| **x == s).count();
    let hist = |s: Shown| {
        let mut h = [0usize; BINS];
        v.iter().zip(local).filter(|(x, l)| **x == s && l.is_finite()).for_each(|(_, &l)| h[bin(l)] += 1);
        format!("{h:?}")
    };
    let flips = v.windows(2).filter(|w| (w[0] == Shown::Noisy) != (w[1] == Shown::Noisy)).count();
    let mut o = format!(
        "\"n\":{},\"shown\":{},\"flips\":{flips},\"noisy\":{},\"reading\":{}",
        v.len(),
        count(Shown::Noisy) + count(Shown::Reading),
        hist(Shown::Noisy),
        hist(Shown::Reading)
    );
    if let Some(c) = clean {
        let d: Vec<f64> = (0..v.len().min(c.len())).filter(|&i| v[i] == Shown::Reading).map(|i| value[i] - c[i]).filter(|d| d.is_finite()).collect();
        o += &format!(",\"cmp\":{},\"bad\":{}", d.len(), d.iter().filter(|x| x.abs() > 1.3).count());
    }
    if name.contains("change") {
        let at = |s: f64| ((s / UPDATE_S).round() as usize).min(v.len());
        let (rise, fall) = (at(PART_S), at(2.0 * PART_S));
        let first = |a: usize, b: usize, want: Shown| v[a..b].iter().position(|x| *x == want).map_or(f64::NAN, |i| (i + 1) as f64 * UPDATE_S);
        let part = &v[at(PART_S + 15.0)..fall];
        let mid = |a: usize, b: usize| {
            let mut l: Vec<f64> = local[a..b].iter().copied().filter(|x| x.is_finite()).collect();
            l.sort_by(f64::total_cmp);
            l.get(l.len() / 2).copied().unwrap_or(f64::NAN)
        };
        o += &format!(
            ",\"set_s\":{},\"clear_s\":{},\"miss\":[{},{}],\"loud_db\":{},\"quiet_db\":{}",
            num(first(rise, fall, Shown::Noisy)),
            num(first(fall, v.len(), Shown::Reading)),
            part.iter().filter(|x| **x == Shown::Reading).count(),
            part.iter().filter(|x| **x != Shown::None).count(),
            num(mid(rise + 30, fall)),
            num(mid(fall + 30, v.len()))
        );
    }
    o
}

fn sim_line(l: &str, names: &[String], rules: &[Rule]) -> Option<String> {
    let v = parse(l).expect("trace line");
    let conds = v.get("conds")?.as_arr()?;
    let nums = |c: &Value, k: &str| -> Vec<f64> {
        c.get(k).and_then(Value::as_arr).expect("numbers").iter().map(|x| x.as_f64().map_or(f64::NAN, |d| d / 100.0)).collect()
    };
    let by_name = |n: &str| conds.iter().find(|c| c.get("name").and_then(Value::as_str) == Some(n)).map(|c| nums(c, "value"));
    let (clean, long) = (by_name("clean").expect("clean"), by_name("long").expect("long"));
    let rows: Vec<String> = conds
        .iter()
        .map(|c| {
            let name = c.get("name").and_then(Value::as_str).expect("name");
            let (value, local, lv) = (nums(c, "value"), nums(c, "local"), nums(c, "lv"));
            let speech = c.get("speech").and_then(Value::as_str).expect("speech").as_bytes();
            let steady = matches!(name.split(' ').next(), Some("room" | "babble" | "hum" | "tone"));
            let same_voice = match name {
                "change rarely" | "change breaths" => false,
                _ => matches!(name.split(' ').next(), Some("change" | "spells" | "talker")),
            };
            let clean = if steady { Some(&clean[..]) } else { same_voice.then_some(&long[..]) };
            let by: Vec<String> = run_all(&lv, rules)
                .iter()
                .zip(names)
                .map(|(st, r)| format!("{}:{{{}}}", string(r), judge(name, st, speech, &value, &local, clean)))
                .collect();
            // how far readings are off, by local level: [updates, sum of the difference, updates more than 1.3 dB off]
            let mut off = [[0f64; 3]; BINS];
            if let Some(c) = clean {
                for i in 0..value.len().min(c.len()) {
                    let d = value[i] - c[i];
                    if d.is_finite() && local[i].is_finite() {
                        let o = &mut off[bin(local[i])];
                        *o = [o[0] + 1.0, o[1] + d, o[2] + (d.abs() > 1.3) as u8 as f64];
                    }
                }
            }
            let mut near: Vec<f64> = local.iter().copied().filter(|x| x.is_finite()).collect();
            near.sort_by(f64::total_cmp);
            format!(
                "{}:{{\"rec\":{},\"truth\":{},\"local\":{},\"mismatch\":{},\"off\":{:?},\"rules\":{{{}}}}}",
                string(name),
                string(c.get("rec").and_then(Value::as_str).unwrap_or("")),
                num(c.get("truth").and_then(Value::as_f64).unwrap_or(f64::NAN)),
                num(near.get(near.len() / 2).copied().unwrap_or(f64::NAN)),
                c.get("mismatch").and_then(Value::as_f64).unwrap_or(f64::NAN),
                if clean.is_some() { off.map(|o| o.map(|x| (x * 100.0).round() / 100.0)).to_vec() } else { vec![] },
                by.join(",")
            )
        })
        .collect();
    Some(format!("{{\"sex\":{},\"conds\":{{{}}}}}", string(v.get("sex").and_then(Value::as_str).unwrap_or("?")), rows.join(",")))
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let threads = arg(&a, "--threads").and_then(|v| v.parse().ok()).unwrap_or_else(|| std::thread::available_parallelism().map_or(1, |n| n.get()));
    let mode = a.get(1).map_or("", |s| s.as_str());
    if mode == "sim" {
        let names: Vec<String> = need(&a, "--rules").split(',').map(String::from).collect();
        let rules: Vec<Rule> = names.iter().map(|n| rule(n).unwrap_or_else(|| panic!("unknown rule {n}"))).collect();
        let files = a.iter().skip(2).filter(|f| f.ends_with(".jsonl") && Some(*f) != arg(&a, "--out").as_ref());
        let lines: Vec<String> = files.flat_map(|f| std::fs::read_to_string(f).expect("trace").lines().map(String::from).collect::<Vec<_>>()).collect();
        run_parallel(lines.len(), threads, &need(&a, "--out"), |i| sim_line(&lines[i], &names, &rules));
        return;
    }
    assert!(mode == "trace" || mode == "reso", "usage: see the top of src/main.rs");
    let noises = load_noises(&need(&a, "--noise"));
    let n_a: usize = arg(&a, "--n-a").and_then(|v| v.parse().ok()).unwrap_or(6);
    let dict = text::load_cmudict(&std::fs::read(need(&a, "--cmudict")).expect("cmudict"));
    let model = Model::load(MODEL).expect("embedded aligner model");
    let labeller = Model::load(LABELLER).expect("embedded labeller");
    let lm = LiveModels::frozen();
    let cfg = Config { n_boot: 100, seed: 1, synth: None, scale_method: 2, f0_track: false, weight_frames: false };
    let sp = load_manifest(&need(&a, "--manifest"));
    let heard = |s: &Speaker| -> Vec<UttOut> { s.uts.iter().skip(n_a).map(|u| process_utt(&model, &dict, u, &cfg)).collect() };
    run_parallel(sp.len(), threads, &need(&a, "--out"), |i| {
        let outs = heard(&sp[i]);
        if mode == "reso" {
            return reso_line(&sp[i], &clips(&outs), &noises, &labeller, &lm);
        }
        // the other talker is the next speaker of the shard
        let next = heard(&sp[(i + 1) % sp.len()]);
        trace_line(&sp[i], &clips(&outs), &clips(&next), &noises)
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_states_that_hold_are_shown() {
        use Shown::{None as O, Noisy as N, Reading as R};
        // as Settle: a state seen at update i is shown at i + 5 if it still holds; a blink of 4 updates is not
        let raw = [R, R, R, R, R, R, N, N, N, N, R, R, N, N, N, N, N, N, O];
        let want = [O, O, O, O, O, R, R, R, R, R, R, R, R, R, R, R, R, N, N];
        assert_eq!(settle(raw.into_iter()), want);
    }

    #[test]
    fn a_judged_change() {
        // 180 s: noisy from 70 s to 125 s, the noise from 60 s to 120 s; readings 2 dB off while it is there
        let t = |k: usize| (k + 1) as f64 * 0.2;
        let st: Vec<Option<bool>> = (0..900).map(|k| Some(t(k) > 70.0 && t(k) <= 125.0)).collect();
        let loud = |k: usize| t(k) > 60.0 && t(k) <= 120.0;
        let local: Vec<f64> = (0..900).map(|k| if loud(k) { 20.5 } else { 35.5 }).collect();
        let value: Vec<f64> = (0..900).map(|k| if loud(k) { 12.0 } else { 10.0 }).collect();
        let v = parse(&format!("{{{}}}", judge("change x", &st, &[b'1'; 900], &value, &local, Some(&[10.0; 900])))).unwrap();
        let f = |k: &str| v.get(k).unwrap().as_f64().unwrap();
        let h = |k: &str, db: usize| v.get(k).unwrap().as_arr().unwrap()[db - 10].as_f64().unwrap();
        assert!((f("set_s") - 11.2).abs() < 0.01 && (f("clear_s") - 6.2).abs() < 0.01, "{} {}", f("set_s"), f("clear_s"));
        assert_eq!((f("flips"), f("n"), f("shown")), (2.0, 900.0, 895.0));
        assert_eq!((h("reading", 20), h("noisy", 20), h("noisy", 35), h("reading", 35)), (55.0, 245.0, 30.0, 565.0));
        assert_eq!((f("cmp"), f("bad")), (620.0, 55.0));
    }
}
