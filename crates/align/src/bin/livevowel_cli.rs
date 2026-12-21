//! livevowel_cli MODEL.bin LIST.tsv OUTDIR: runs the live vowel labeller (`livevowel::LiveVowel`) on raw f32 16 kHz files in 100 ms blocks,
//! as a live session would, and writes OUTDIR/<id>.lp (T x ncls log posteriors, f32 little endian). LIST: `id<TAB>path.f32` per line.
//! Prints the per-block cost (native) percentiles at the end. A CNN2 model (the offline aligner, whole-recording normalisation) is run
//! on the whole file at once instead (a reference, not a live labeller).
use vocalotl_align::cnn::Model;
use vocalotl_align::livevowel::LiveVowel;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    if a.len() < 4 {
        eprintln!("usage: livevowel_cli MODEL.bin LIST.tsv OUTDIR");
        std::process::exit(2);
    }
    let m = Model::load(&std::fs::read(&a[1]).expect("model")).expect("model format");
    let mut cost = vec![];
    for line in std::fs::read_to_string(&a[2]).expect("list").lines() {
        let f: Vec<&str> = line.split('\t').collect();
        if f.len() < 2 {
            continue;
        }
        let bytes = std::fs::read(f[1]).expect("audio");
        let x: Vec<f32> = bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        let mut out: Vec<f32> = vec![];
        if m.norm == 1 {
            let mut lv = LiveVowel::new(&m);
            for blk in x.chunks(1600) {
                let t = std::time::Instant::now();
                out.extend(lv.push(&m, blk));
                cost.push(t.elapsed().as_secs_f64() * 1e3);
            }
            out.extend(lv.finish(&m));
        } else {
            out = m.posteriors(&x).1;
        }
        let b: Vec<u8> = out.iter().flat_map(|v| v.to_le_bytes()).collect();
        std::fs::write(format!("{}/{}.lp", a[3], f[0]), b).expect("write");
    }
    cost.sort_by(|a, b| a.partial_cmp(b).unwrap());
    if !cost.is_empty() {
        let q = |p: f64| cost[((cost.len() - 1) as f64 * p).round() as usize];
        println!("blocks {} cost ms per 100 ms: median {:.3} p95 {:.3} max {:.3}", cost.len(), q(0.5), q(0.95), q(1.0));
    }
}
