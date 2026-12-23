//! The app's "Too noisy" (`vocalotl_dsp::roomnoise`, read through `livebreath`) against the rule that passed round 5's confirm run
//! (`N2:r12/0.01/6` in `../livebreath5/src/room.rs`), on synthetic streams, update by update.
#![cfg(test)]

use breath4::study::{trace, FS};
use breath5::room::{rule, run_all, Rule, STEP};
use breath5::study::{echo, gain, noise_for, scaled, sum};
use vocalotl_dsp::livebreath::{worker_readings, LiveBreath, Reading};
use vocalotl_dsp::resample::resample_to;
use vocalotl_dsp::roomnoise::RoomNoise;

const UPDATE_S: f64 = 0.2;

fn r() -> Rule {
    rule("N2:r12/0.01/6").unwrap()
}

struct Rng(u64);
impl Rng {
    fn u(&mut self) -> f64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (self.0 >> 40) as f64 / (1u64 << 24) as f64
    }
    fn between(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.u()
    }
}

/// Frame levels of a talker in a room: phrases, pauses of 0.1 to 1.2 s that may hold a breath, stretches of digital silence, and a room
/// that jumps, drifts or stays, with levels on both sides of the limit.
fn levels(z: &mut Rng, secs: f64) -> Vec<f64> {
    let n = (secs / 0.02) as usize;
    let voice = z.between(-35.0, -15.0);
    let (mut room, mut drift, mut until) = (z.between(-75.0, -40.0), 0.0, z.between(5.0, 60.0));
    let breaths = z.u() * 0.8;
    let mut o = vec![];
    if z.u() < 0.5 {
        o.resize((z.u() * 150.0) as usize, -200.0);
    }
    while o.len() < n {
        if o.len() as f64 * 0.02 > until {
            until += z.between(4.0, 60.0);
            room = voice - z.between(12.0, 45.0);
            drift = if z.u() < 0.3 { z.between(-0.02, 0.02) } else { 0.0 };
        }
        for _ in 0..(z.between(0.4, 5.0) / 0.02) as usize {
            room += drift;
            o.push((voice - 12.0 * z.u()).max(room - 2.0 * z.u()));
        }
        let breath = (z.u() < breaths).then(|| voice - z.between(8.0, 30.0));
        let zeros = z.u() < 0.03;
        for _ in 0..(z.between(0.1, 1.2) / 0.02) as usize {
            let x = room - 2.0 * z.u();
            o.push(if zeros { -200.0 } else { breath.map_or(x, |b| x.max(b - 2.0 * z.u())) });
        }
    }
    o.truncate(n);
    o
}

/// The study's levels at an update hold one frame less than the audio does: a silent frame stands before them (`breath4::study::trace`).
fn lagged(lv: &[f64]) -> Vec<f64> {
    [&[-200.0], lv].concat()
}

#[test]
fn the_unit_is_the_studys_rule_on_random_levels() {
    let (mut noisy, mut quiet, mut none, mut flips, mut moved) = (0, 0, 0, 0, 0);
    let v60 = rule("V60:b1/1").unwrap();
    for seed in 1..=100 {
        let lv = levels(&mut Rng(seed), 240.0);
        let study = run_all(&lagged(&lv), &[r(), v60]);
        let mut unit = RoomNoise::default();
        let mut last = None;
        for (i, &d) in lv.iter().enumerate() {
            unit.push(d);
            let Some(k) = ((i + 2) % STEP == 0).then(|| (i + 2) / STEP - 1) else { continue };
            let got = unit.too_noisy();
            assert_eq!(got, study[0][k], "seed {seed}, update {k}");
            match got {
                Some(true) => noisy += 1,
                Some(false) => quiet += 1,
                None => none += 1,
            }
            flips += (got != last) as usize;
            moved += (got != study[1][k]) as usize;
            last = got;
        }
    }
    println!("{noisy} noisy, {quiet} not, {none} not judged; {flips} changes; {moved} updates differ from the rule without the recent pauses");
    assert!(noisy > 10_000 && quiet > 10_000 && none > 1_000 && flips > 300 && moved > 5_000);
}

/// Phrases of 1.1 to 2.6 s of 0.2 s syllables with pauses of 0.7 to 1 s, or, `breathing`, four pauses in five held by a breath 20 dB under
/// the voice.
fn talker(secs: f64, breathing: bool) -> Vec<f32> {
    let mut z = Rng(3);
    let mut x: Vec<f32> = vec![];
    let mut phrase = 0;
    while (x.len() as f64) < secs * FS as f64 {
        for _ in 0..4 + (z.u() * 6.0) as usize {
            let (f, n) = (z.between(110.0, 190.0), (0.2 * FS as f64) as usize);
            x.extend((0..n).map(|i| {
                let t = i as f64 / FS as f64;
                let env = (std::f64::consts::PI * i as f64 / n as f64).sin();
                (env * (1..12).map(|h| (std::f64::consts::TAU * f * h as f64 * t).sin() / h as f64).sum::<f64>() * 0.12) as f32
            }));
            x.extend(vec![0f32; (0.06 * FS as f64) as usize]);
        }
        phrase += 1;
        let breath = if breathing && phrase % 5 != 0 { 0.012 } else { 0.0 };
        x.extend((0..(z.between(0.7, 1.0) * FS as f64) as usize).map(|_| (breath * z.between(-1.7, 1.7)) as f32));
    }
    x.truncate((secs * FS as f64) as usize);
    x
}

/// The named streams at 16 kHz. Rooms: noise 38 dB under the voice, 15 dB when loud.
fn streams() -> Vec<(&'static str, Vec<f32>)> {
    let secs = 150.0;
    let mut z = Rng(9);
    let white: Vec<f32> = (0..FS as usize * 20).map(|_| z.between(-0.02, 0.02) as f32).collect();
    let noises = vec![("OOFFICE".to_string(), white)];
    let voice = talker(secs, false);
    let at = |t: f64| (t * FS as f64) as usize;
    let mix = |voice: &[f32], kind: &str, loud: &dyn Fn(f64) -> bool| {
        let (_, n) = noise_for(kind, &noises, "spk", voice.len());
        let (q, l) = (gain(&talker(secs, false), &n, 38.0), gain(&talker(secs, false), &n, 15.0));
        sum(voice, &scaled(&n, |i| if loud(i as f64 / FS as f64) { l } else { q }))
    };
    let mut start = mix(&voice, "room", &|_| false);
    start[..at(2.5)].fill(0.0);
    let mut silence = mix(&voice, "room", &|t| t > 100.0);
    silence[at(40.0)..at(75.0)].fill(0.0);
    let breathing = talker(secs, true);
    vec![
        ("start with digital silence", start),
        ("silence in the middle, then a loud room", silence),
        ("loud from the start", mix(&voice, "room", &|_| true)),
        ("rise", mix(&voice, "room", &|t| t > 60.0)),
        ("rise and fall", mix(&voice, "room", &|t| (45.0..95.0).contains(&t))),
        ("rise and fall, hum", mix(&voice, "hum", &|t| (45.0..95.0).contains(&t))),
        ("rise and fall, tone", mix(&voice, "tone", &|t| (45.0..95.0).contains(&t))),
        ("breaths", mix(&breathing, "room", &|_| false)),
        ("breaths with echo", mix(&echo(&breathing, "spk"), "room", &|_| false)),
        ("breaths, rise and fall", mix(&breathing, "room", &|t| (45.0..95.0).contains(&t))),
        ("spells", mix(&voice, "room", &|t| t > 30.0 && (t / 15.0) as usize % 2 == 0)),
    ]
}

fn at_48k(y: &[f32]) -> Vec<f32> {
    resample_to(&y.iter().map(|&v| v as f64).collect::<Vec<_>>(), FS, 48000).into_iter().map(|v| v as f32).collect()
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Shown {
    None,
    Noisy,
    Reading,
}

/// `breathState` of `app/src/lib/liveown.ts`, with a baseline.
fn app_state(r: &Reading) -> Shown {
    match (r.too_noisy, r.value) {
        (None, _) => Shown::None,
        (Some(true), _) => Shown::Noisy,
        (_, None) => Shown::None,
        _ => Shown::Reading,
    }
}

/// Times (s) and states of the changes shown after `Settle` of `app/src/lib/liveannounce.ts` with its 1000 ms.
fn settled(raw: impl Iterator<Item = (f64, Shown)>) -> Vec<(f64, Shown)> {
    let (mut cand, mut since, mut shown, mut out) = (Shown::None, 0.0, Shown::None, vec![]);
    for (t, v) in raw {
        if v != cand {
            (cand, since) = (v, t);
        }
        if cand != shown && t - since >= 1.0 - 1e-9 {
            shown = cand;
            out.push((t, shown));
        }
    }
    out
}

/// The whole path of the app from 48 kHz audio against the study's own trace and rule: the state of every update, and what is shown.
/// Then the same with readings at uneven times, as the worker's clock gives them.
#[test]
fn the_app_shows_what_the_study_judged() {
    let (mut updates, mut noisy) = (0, 0);
    for (name, y) in streams() {
        let t = trace(name, &y, vec![]);
        assert_eq!(t.mismatch, 0, "{name}");
        let rule = run_all(&t.levels, &[r()]).remove(0);
        // `judge` of ../livebreath5/src/main.rs
        let study: Vec<Shown> = (0..t.value.len())
            .map(|i| match rule.get(i).copied().flatten() {
                _ if !t.speech[i] => Shown::None,
                None => Shown::None,
                Some(true) => Shown::Noisy,
                _ if t.value[i].is_none() => Shown::None,
                _ => Shown::Reading,
            })
            .collect();
        let x = at_48k(&y);
        let app: Vec<Shown> = worker_readings(&x, 48000, 128).iter().map(|r| app_state(&r.1)).collect();
        assert_eq!(app, study, "{name}");
        updates += app.len();
        noisy += app.iter().filter(|s| **s == Shown::Noisy).count();

        let want = settled(study.iter().enumerate().map(|(i, &s)| ((i + 1) as f64 * UPDATE_S, s)));
        let mut z = Rng(17);
        let mut lb = LiveBreath::new(48000);
        let (mut next, mut raw) = (UPDATE_S, vec![]);
        for (i, b) in x.chunks(128).enumerate() {
            lb.push_audio_ahead(b);
            let now = ((i + 1) * 128) as f64 / 48000.0;
            if now >= next {
                next = now + z.between(0.2, 0.23);
                let reading = lb.update();
                let k = (now / UPDATE_S + 1e-6) as usize;
                if let Some(got) = reading.too_noisy {
                    // the study's last update, or the next one, whose last frame is in up to 20 ms before it
                    assert!([k - 1, k].iter().any(|&k| rule.get(k) == Some(&Some(got))), "{name} at {now}");
                }
                raw.push((now, app_state(&reading)));
            }
        }
        let got = settled(raw.into_iter());
        println!("{name}: shown {want:.1?}\n    uneven {got:.1?}");
        let states = |v: &[(f64, Shown)]| v.iter().map(|x| x.1).collect::<Vec<_>>();
        assert_eq!(states(&got), states(&want), "{name}");
        assert!(got.iter().zip(&want).all(|(a, b)| (a.0 - b.0).abs() < 0.6), "{name}");
    }
    println!("{updates} updates, {noisy} noisy");
    assert!(updates > 8000 && noisy > 1000);
}
