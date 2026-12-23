//! vocalotl-breath4: data of live breathiness round 4 (`docs/research/prereg-live-breath4.md`). Not part of the app.
//!   trace --manifest M.tsv --cmudict D --noise DIR --out T.jsonl [--n-a 6] [--threads N]   per speaker the frame levels and updates of every
//!         condition (`study::conditions`) and the parts of the clean offset. PRIVATE: per-speaker values.
//!   offset --manifest M.tsv --cmudict D --out O.jsonl [--n-a 6]                             only the parts of the clean offset
//!   sim --out S.jsonl --rules R1,R2,... T.jsonl ...                                         every rule on every trace, one line per speaker, with the offset's parts
//! Manifest as vocalotl-cues' (meta `sex=F|M`): a speaker's first n-a utterances are left out (the earlier studies' take A).
//! Rule names: `V60`; `P<k>:<pause s>:<tail s>:j<jump dB>:l<lowering jump dB>:s<set under dB>:h<hysteresis dB>`; `Q<tail s>:j..:h..`; `V60:h..`.
//! A `P` rule's further tests of a raise: `q<tail s>/<quantile>/<dB over>`, `t<steady dB>`, `a<agree dB>` (`room::Rule`).
//! Every rule is judged on what the app would show: `settle`.
use breath4::room::{run_all, QuietTail, Recent, Rule, V60};
use breath4::study::{conditions, join, offset, trace, Offset, Trace, FS, GAP_S, PART_S};
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use vocalotl_align::cnn::Model;
use vocalotl_dsp::livebreath::CALIBRATION_DB;
use vocalotl_dsp::json::{num, parse, string, Value};
use vocalotl_pipeline::process::{process_speaker, process_utt, Config, UttIn, UttOut};
use vocalotl_pipeline::text;

static MODEL: &[u8] = include_bytes!("../../../crates/align/models/align.bin");
const UPDATE_S: f64 = 0.2;
/// Speech kept before the first and after the last vowel of a clip in the run-on stream (s).
const EDGE_S: f64 = 0.15;

fn rule(name: &str) -> Option<Rule> {
    let mut r = V60;
    let mut f = name.split(':');
    let head = f.next()?;
    let mut rest: Vec<&str> = f.collect();
    if let Some(k) = head.strip_prefix('P') {
        if rest.len() < 2 {
            return None;
        }
        r.recent = Recent::Pauses { k: k.parse().ok()?, min_pause_s: rest[0].parse().ok()?, tail_s: rest[1].parse().ok()? };
        rest.drain(..2);
    } else if let Some(t) = head.strip_prefix('Q') {
        r.recent = Recent::Quiet { tail_s: t.parse().ok()? };
    } else if head != "V60" {
        return None;
    }
    for x in rest {
        match x.split_at_checked(1)? {
            ("j", v) => r.jump_db = v.parse().ok()?,
            ("l", v) => r.lower_db = Some(v.parse().ok()?),
            ("q", v) => {
                let p: Vec<f64> = v.split('/').map(|x| x.parse().ok()).collect::<Option<_>>()?;
                let [tail_s, pct, over_db] = p[..] else { return None };
                r.quiet = Some(QuietTail { tail_s, pct, over_db });
            }
            ("t", v) => r.steady_db = Some(v.parse().ok()?),
            ("a", v) => r.agree_db = Some(v.parse().ok()?),
            ("s", v) => r.set_under_db = v.parse().ok()?,
            ("h", v) => r.hyst_db = v.parse().ok()?,
            _ => return None,
        }
    }
    Some(r)
}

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

/// Speakers in manifest order: (id, sex, utterances).
fn load_manifest(man: &str) -> Vec<(String, String, Vec<UttIn>)> {
    let dir = std::path::Path::new(man).parent().unwrap_or(std::path::Path::new(".")).to_path_buf();
    let mut out: Vec<(String, String, Vec<UttIn>)> = vec![];
    for l in std::fs::read_to_string(man).expect("manifest").lines() {
        let f: Vec<&str> = l.split('\t').collect();
        if f.len() < 6 || f[1].contains('~') {
            continue;
        }
        let sex = f[5].split(';').find_map(|kv| kv.strip_prefix("sex=")).unwrap_or("?");
        let u = UttIn { corpus: f[0].into(), speaker: f[1].into(), utt: f[2].into(), wav: dir.join(f[3]), text: f[4].into(), meta: vec![] };
        match out.iter_mut().find(|s| s.0 == f[1]) {
            Some(s) => s.2.push(u),
            None => out.push((f[1].into(), sex.into(), vec![u])),
        }
    }
    out
}

fn bits(v: impl Iterator<Item = bool>) -> String {
    v.map(|b| if b { '1' } else { '0' }).collect()
}

fn trace_json(t: &Trace) -> String {
    let lv: Vec<String> = t.levels.iter().map(|d| format!("{:.0}", d * 100.0)).collect();
    let truth: Vec<String> = t.truth.iter().map(|&v| num(v)).collect();
    format!(
        "{{\"name\":{},\"truth\":[{}],\"rec\":{},\"live\":{},\"mismatch\":{},\"value\":\"{}\",\"speech\":\"{}\",\"lv\":[{}]}}",
        string(&t.name),
        truth.join(","),
        string(&t.rec),
        num(t.value.iter().flatten().sum::<f64>() / t.value.iter().flatten().count() as f64 - CALIBRATION_DB),
        t.mismatch,
        bits(t.value.iter().map(|v| v.is_some())),
        bits(t.speech.iter().copied()),
        lv.join(",")
    )
}

fn offset_json(o: &Offset) -> String {
    let keys = [
        ("saved", o.saved),
        ("live", o.live),
        ("vowels", o.vowels),
        ("inside", o.inside),
        ("outside", o.outside),
        ("share_outside", o.share_outside),
        ("pooled", o.pooled),
        ("ungated", o.ungated),
        ("gated_out", o.gated_out),
        ("share_gated_out", o.share_gated_out),
    ];
    let v: Vec<String> = keys.iter().map(|(k, x)| format!("\"{k}\":{}", num(*x))).collect();
    let r: Vec<String> = o.readings.iter().map(|x| format!("{x:.2}")).collect();
    format!("{{{},\"readings\":[{}]}}", v.join(","), r.join(","))
}

/// The saved take's breathiness (dB) of these utterances, as the app would show it (at least 1000 frames and a pitch), else NaN.
fn saved(first: &UttIn, outs: &[UttOut], cfg: &Config) -> f64 {
    let Ok(v) = parse(&process_speaker(first, outs, cfg)) else { return f64::NAN };
    let f = |a: &str, b: &str| v.get("dsp").and_then(|d| d.get(a)).and_then(|w| w.get(b)).and_then(Value::as_f64);
    let enough = f("weight", "cpps_praat_vowels_frames").is_some_and(|n| n >= 1000.0) && f("f0", "median_hz").is_some();
    f("weight", "cpps_praat_vowels_db").filter(|_| enough).unwrap_or(f64::NAN)
}

fn speaker_json(id: &str, sex: &str, uts: &[UttIn], outs: &[UttOut], cfg: &Config, noises: Option<&[(String, Vec<f32>)]>) -> Option<String> {
    let ok: Vec<(&[f32], Vec<(String, f64, f64)>)> = outs.iter().filter_map(|o| o.audio_and_vowels()).filter(|x| !x.1.is_empty()).collect();
    if ok.is_empty() {
        return None;
    }
    let s = join(&ok.iter().map(|x| x.0).collect::<Vec<_>>(), GAP_S);
    let (mut at, mut vowels, mut cut) = (GAP_S, vec![], vec![]);
    for (x, v) in &ok {
        vowels.extend(v.iter().map(|w| (w.1 + at, w.2 + at)));
        at += x.len() as f64 / FS as f64 + GAP_S;
        let (a, b) = v.iter().fold((f64::INFINITY, 0.0f64), |m, w| (m.0.min(w.1), m.1.max(w.2)));
        let k = |t: f64| ((t.max(0.0) * FS as f64) as usize).min(x.len());
        cut.push(&x[k(a - EDGE_S)..k(b + EDGE_S)]);
    }
    let conds = match noises {
        Some(ns) => conditions(&ok.iter().map(|x| x.0).collect::<Vec<_>>(), &cut, ns, id),
        None => vec![trace("clean", &s, vec![])],
    };
    let o = offset(&s, &vowels, saved(&uts[0], outs, cfg), &conds[0].value);
    let traces: Vec<String> = if noises.is_some() { conds.iter().map(trace_json).collect() } else { vec![] };
    Some(format!(
        "{{\"id\":{},\"sex\":{},\"dur_s\":{},\"offset\":{},\"conds\":[{}]}}",
        string(id),
        string(sex),
        num(s.len() as f64 / FS as f64),
        offset_json(&o),
        traces.join(",")
    ))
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

/// What the breathiness row shows.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Shown {
    None,
    Noisy,
    Reading,
}

/// Seconds a state must hold before the app shows it (`Live.svelte`, `Settle` with 1000 ms).
const HOLD_S: f64 = 1.0;

/// The states the app shows (`Settle` of `app/src/lib/liveannounce.ts`): a new state only once it has held for `HOLD_S`; `None` at first.
fn settle(raw: impl Iterator<Item = Shown>) -> Vec<Shown> {
    let hold = (HOLD_S / UPDATE_S).round() as usize;
    let (mut cand, mut since, mut shown) = (Shown::None, 0, Shown::None);
    raw.enumerate()
        .map(|(i, v)| {
            if v != cand {
                (cand, since) = (v, i);
            }
            if i - since >= hold {
                shown = cand;
            }
            shown
        })
        .collect()
}

/// One rule on one trace, on the shown states: over all `n` updates the numbers `noisy` and `reading` (the rest show nothing) and `flips`,
/// every change of what is shown (`noisy_flips`: to or from noisy). Room changes also `set_s` and `clear_s` (from the rise to the first update shown as noisy, and from
/// the fall to the first shown reading; null: never), `early` (noisy, 30 s before the rise), `miss` (a reading, from 15 s after the rise to
/// the fall) and `stay` (noisy, from 15 s after the fall on), each as [count, of the updates that show a state].
fn judge(name: &str, st: &[(Option<f64>, bool)], speech: &[u8], value: &[u8]) -> String {
    let raw = st.iter().zip(speech).zip(value).map(|((s, &sp), &v)| match s {
        (None, _) => Shown::None,
        _ if sp != b'1' => Shown::None,
        (_, true) => Shown::Noisy,
        _ if v != b'1' => Shown::None,
        _ => Shown::Reading,
    });
    let v: Vec<(f64, Shown)> = settle(raw).into_iter().enumerate().map(|(i, s)| ((i + 1) as f64 * UPDATE_S, s)).collect();
    let count = |s: Shown| v.iter().filter(|x| x.1 == s).count();
    let flips = v.windows(2).filter(|w| w[0].1 != w[1].1).count();
    let noisy_flips = v.windows(2).filter(|w| (w[0].1 == Shown::Noisy) != (w[1].1 == Shown::Noisy)).count();
    let mut o = format!("\"n\":{},\"noisy\":{},\"reading\":{},\"flips\":{flips},\"noisy_flips\":{noisy_flips}", v.len(), count(Shown::Noisy), count(Shown::Reading));
    if name.contains("change") {
        let (rise, fall) = (PART_S, 2.0 * PART_S);
        let within = |a: f64, b: f64| v.iter().filter(move |x| x.0 > a + 1e-9 && x.0 <= b + 1e-9);
        let first = |a: f64, b: f64, want: Shown| within(a, b).find(|x| x.1 == want).map_or(f64::NAN, |x| x.0 - a);
        let share = |a: f64, b: f64, want: Shown| {
            format!("[{},{}]", within(a, b).filter(|x| x.1 == want).count(), within(a, b).filter(|x| x.1 != Shown::None).count())
        };
        o += &format!(
            ",\"set_s\":{},\"clear_s\":{},\"early\":{},\"miss\":{},\"stay\":{}",
            num(first(rise, fall, Shown::Noisy)),
            num(first(fall, f64::INFINITY, Shown::Reading)),
            share(rise - 30.0, rise, Shown::Noisy),
            share(rise + 15.0, fall, Shown::Reading),
            share(fall + 15.0, f64::INFINITY, Shown::Noisy)
        );
    }
    o
}

fn sim_line(l: &str, names: &[String], rules: &[Rule]) -> Option<String> {
    let v = parse(l).expect("trace line");
    let conds: Vec<String> = v
        .get("conds")?
        .as_arr()?
        .iter()
        .map(|c| {
            let name = c.get("name").and_then(Value::as_str).expect("name");
            let lv: Vec<f64> = c.get("lv").and_then(Value::as_arr).expect("lv").iter().filter_map(Value::as_f64).map(|d| d / 100.0).collect();
            let speech = c.get("speech").and_then(Value::as_str).expect("speech").as_bytes();
            let value = c.get("value").and_then(Value::as_str).expect("value").as_bytes();
            let truth: Vec<String> =
                c.get("truth").and_then(Value::as_arr).expect("truth").iter().map(|t| num(t.as_f64().unwrap_or(f64::NAN))).collect();
            let rows: Vec<String> = run_all(&lv, rules)
                .iter()
                .zip(names)
                .map(|(st, r)| format!("{}:{{{}}}", string(r), judge(name, st, speech, value)))
                .collect();
            let updates = speech.iter().filter(|&&b| b == b'1').count();
            let mis = c.get("mismatch").and_then(Value::as_f64).unwrap_or(f64::NAN);
            format!(
                "{}:{{\"truth\":[{}],\"rec\":{},\"live\":{},\"mismatch\":{mis},\"speech\":{updates},\"rules\":{{{}}}}}",
                string(name),
                truth.join(","),
                string(c.get("rec").and_then(Value::as_str).unwrap_or("")),
                num(c.get("live").and_then(Value::as_f64).unwrap_or(f64::NAN)),
                rows.join(",")
            )
        })
        .collect();
    let sex = v.get("sex").and_then(Value::as_str).unwrap_or("?");
    // as it stands in the line: the last key before the conditions
    let offset = l.split_once("\"offset\":")?.1.split_once(",\"conds\":")?.0;
    Some(format!("{{\"sex\":{},\"offset\":{offset},\"conds\":{{{}}}}}", string(sex), conds.join(",")))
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
    assert!(mode == "trace" || mode == "offset", "usage: see the top of src/main.rs");
    let noises = (mode == "trace").then(|| load_noises(&need(&a, "--noise")));
    let n_a: usize = arg(&a, "--n-a").and_then(|v| v.parse().ok()).unwrap_or(6);
    let dict = text::load_cmudict(&std::fs::read(need(&a, "--cmudict")).expect("cmudict"));
    let model = Model::load(MODEL).expect("embedded aligner model");
    let cfg = Config { n_boot: 100, seed: 1, synth: None, scale_method: 2, f0_track: false, weight_frames: false };
    let sp = load_manifest(&need(&a, "--manifest"));
    run_parallel(sp.len(), threads, &need(&a, "--out"), |i| {
        let (id, sex, uts) = &sp[i];
        let uts = uts.get(n_a..).filter(|u| !u.is_empty())?;
        let outs: Vec<UttOut> = uts.iter().map(|u| process_utt(&model, &dict, u, &cfg)).collect();
        speaker_json(id, sex, uts, &outs, &cfg, noises.as_deref())
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rule_names() {
        assert_eq!(rule("V60"), Some(V60));
        assert_eq!(rule("V60:h2"), Some(Rule { hyst_db: 2.0, ..V60 }));
        let p = Rule { recent: Recent::Pauses { k: 2, min_pause_s: 0.6, tail_s: 4.0 }, jump_db: 3.0, hyst_db: 1.0, ..V60 };
        assert_eq!(rule("P2:0.6:4:j3:h1"), Some(p));
        assert_eq!(rule("Q5:j3"), Some(Rule { recent: Recent::Quiet { tail_s: 5.0 }, jump_db: 3.0, ..V60 }));
        // the name in criteria4.py
        assert_eq!(rule("P3:0.3:4:j6:l6:q12/0.01/3:s1:h2"), Some(breath4::room::N));
        let q = QuietTail { tail_s: 6.0, pct: 0.02, over_db: 3.0 };
        assert_eq!(rule("V60:q6/0.02/3:t4:a5"), Some(Rule { quiet: Some(q), steady_db: Some(4.0), agree_db: Some(5.0), ..V60 }));
        for bad in ["V60:q6/0.02", "", "P2", "P2:0.6", "R3", "V60:x1", "V60:"] {
            assert_eq!(rule(bad), None, "{bad}");
        }
    }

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
        // 180 s of updates: noisy from 70 s to 125 s; one blink at 100 s and an update without a value at 30 s are not shown
        let st: Vec<(Option<f64>, bool)> = (1..=900).map(|k| k as f64 * 0.2).map(|t| (Some(1.0), t > 70.0 && t <= 125.0 && (t - 100.0).abs() > 0.05)).collect();
        let mut value = [b'1'; 900];
        value[150] = b'0';
        let v = parse(&format!("{{{}}}", judge("change x", &st, &[b'1'; 900], &value))).unwrap();
        let f = |k: &str| v.get(k).unwrap().as_f64().unwrap();
        assert!((f("set_s") - 11.2).abs() < 0.01 && (f("clear_s") - 6.2).abs() < 0.01, "{} {}", f("set_s"), f("clear_s"));
        assert_eq!((f("flips"), f("n"), f("noisy"), f("reading")), (3.0, 900.0, 275.0, 620.0));
        assert_eq!(f("noisy_flips"), 2.0);
        let miss: Vec<f64> = v.get("miss").unwrap().as_arr().unwrap().iter().map(|x| x.as_f64().unwrap()).collect();
        assert_eq!(miss, [0.0, 225.0]);
    }
}
