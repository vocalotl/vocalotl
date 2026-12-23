// JS wrapper around the aligner WebAssembly module (src/ffi.rs). No dependencies.
//   const eng = await loadAligner(wasmUrl, modelUrl);
//   const { T, lp } = eng.posteriors(audioFloat32_16k);            // log posteriors, T frames x eng.nClasses
//   eng.setGraph(words, d);                                           // words[i][v] = array of class ids (pronunciation variant v of word i)
//   const r = eng.align(lp, T, { alpha: 0.5, d: 4, ...penalties });  // { segs, visits }
//   eng.liveStart(words, sentenceStarts, LIVE);  then per audio block  eng.livePush(block16k)  -> { sentence, word, frames }
//   (live passage tracking, src/live.rs; settings frozen in bench/livetrack/frozen.json)
//   With a live vowel model (livevowel.bin): eng.liveVowelStart(); then per block eng.liveVowelPush(block16k) -> Float32Array (frames x 11
//   group posteriors: AA AE AH AO EH ER IH IY UH UW, other), frames in order (src/livevowel.rs; research, docs/research/prereg-live-vowels.md).
// Frame t is centred at 12.5 ms + 10 ms * t; its left edge is 7.5 ms + 10 ms * t (frameTime).
export const HOP = 0.01,
  T0 = 0.0075;
export const frameTime = (f) => T0 + HOP * f;
export const STRICT = {
  skip: 1e9,
  rep: 1e9,
  back: 0,
  garb: 0,
  enter: 0,
  garbOn: 0,
};
export const DEFAULTS = {
  alpha: 0.5,
  d: 4,
  skip: 16,
  rep: 12,
  back: 12,
  garb: 2,
  enter: 12,
  garbOn: 1,
};
// Live tracker settings (C2 of docs/research/prereg-live-passage-tracking.md); see bench/livetrack/frozen.json.
export const LIVE = { loud: 0, jump: 40, hyst: 15 };

export async function loadAligner(wasmUrl, modelUrl, get = (u) => fetch(u)) {
  const [w, m] = await Promise.all([
    get(wasmUrl).then((r) => r.arrayBuffer()),
    get(modelUrl).then((r) => r.arrayBuffer()),
  ]);
  const { instance } = await WebAssembly.instantiate(w, {});
  const x = instance.exports;
  const put = (view) => {
    const p = x.alloc(view.byteLength);
    new Uint8Array(x.memory.buffer, p, view.byteLength).set(
      new Uint8Array(view.buffer, view.byteOffset, view.byteLength),
    );
    return p;
  };
  const mp = put(new Uint8Array(m));
  const nc = x.load_model(mp, m.byteLength);
  if (nc < 0) throw new Error('bad model file');
  const prior = (() => {
    const p = x.alloc(nc * 4);
    x.log_prior(p);
    const a = new Float32Array(x.memory.buffer.slice(p, p + nc * 4));
    x.dealloc(p, nc * 4);
    return a;
  })();
  const rows = (kind) => {
    const n = x.result_len(kind);
    const p = x.alloc(n * 32);
    x.result_copy(kind, p);
    const a = new Float32Array(x.memory.buffer.slice(p, p + n * 32));
    x.dealloc(p, n * 32);
    return a;
  };
  return {
    nClasses: nc,
    wasmBytes: w.byteLength,
    modelBytes: m.byteLength,
    logPrior: prior,
    memoryBytes: () => x.memory.buffer.byteLength,
    posteriors(audio) {
      const T = x.n_frames(audio.length);
      const a = put(audio);
      const o = x.alloc(T * nc * 4);
      x.posteriors(a, audio.length, o);
      const lp = new Float32Array(x.memory.buffer.slice(o, o + T * nc * 4));
      x.dealloc(a, audio.length * 4);
      x.dealloc(o, T * nc * 4);
      return { T, lp };
    },
    setGraph(words, d = 4) {
      const a = [words.length];
      for (const w of words) {
        a.push(w.length);
        for (const v of w) {
          a.push(v.length, ...v);
        }
      }
      const u = Uint16Array.from(a);
      const p = put(u);
      const s = x.set_graph(p, u.length, d);
      x.dealloc(p, u.byteLength);
      if (s < 0) throw new Error('bad graph');
      return s;
    },
    liveStart(words, starts, o = {}) {
      const q = { ...LIVE, ...o };
      const a = [words.length];
      for (const w of words) {
        a.push(w.length);
        for (const v of w) {
          a.push(v.length, ...v);
        }
      }
      const u = Uint16Array.from(a);
      const st = Uint16Array.from(starts);
      const p = put(u);
      const ps = put(st);
      const s = x.live_start(
        p,
        u.length,
        ps,
        st.length,
        q.loud,
        q.jump,
        q.hyst ?? 0,
        q.lag ?? -1,
        q.margin ?? 0,
        q.fwdHyst ?? 0,
        q.nextOnly ? 1 : 0,
      );
      x.dealloc(p, u.byteLength);
      x.dealloc(ps, st.byteLength);
      if (s < 0) throw new Error('live tracker: bad graph or sentence starts');
      return s;
    },
    livePush(audio) {
      const a = put(audio);
      const sentence = x.live_push(a, audio.length);
      x.dealloc(a, audio.byteLength);
      if (sentence < 0) throw new Error('live tracker not started');
      return { sentence, word: x.live_word(), frames: x.live_frames() };
    },
    liveStop() {
      x.live_stop();
    },
    liveVowelStart() {
      const r = x.lv_start();
      if (r < 0) throw new Error('not a live vowel model');
      return r;
    },
    liveVowelPush(audio) {
      const a = put(audio);
      const n = x.lv_push(a, audio.length);
      x.dealloc(a, audio.byteLength);
      if (n < 0) throw new Error('live vowel labeller not started');
      const o = x.alloc(n * 44 || 4);
      x.lv_copy(o);
      const g = new Float32Array(x.memory.buffer.slice(o, o + n * 44));
      x.dealloc(o, n * 44 || 4);
      return g;
    },
    // whole vowels finished by the last liveVowelPush: Int32Array of (vowel 0-9, first frame, end frame, piece, first frame of the
    // hold or -1) (src/vowelseg.rs)
    liveVowelPieces() {
      const n = x.lv_pieces();
      const o = x.alloc(n * 20 || 4);
      x.lv_pieces_copy(o);
      const r = new Int32Array(x.memory.buffer.slice(o, o + n * 20));
      x.dealloc(o, n * 20 || 4);
      return r;
    },
    liveVowelStop() {
      x.lv_stop();
    },
    align(lp, T, o = {}) {
      const q = { ...DEFAULTS, ...o };
      const par = Float32Array.from([
        q.alpha,
        q.d,
        q.skip,
        q.rep,
        q.back,
        q.garb,
        q.enter,
        q.garbOn,
      ]);
      const l = put(lp),
        pp = put(par);
      const n = x.align(l, T, pp);
      x.dealloc(l, lp.byteLength);
      x.dealloc(pp, 32);
      if (n < 0) throw new Error('align failed (graph set? d matches?)');
      const S = rows(0),
        V = rows(1);
      const segs = [],
        visits = [];
      for (let i = 0; i < S.length; i += 8)
        segs.push({
          kind: ['sil', 'garbage', 'phone'][S[i]],
          word: S[i + 1],
          variant: S[i + 2],
          phone: S[i + 3],
          start: frameTime(S[i + 4]),
          end: frameTime(S[i + 5]),
          conf: S[i + 6],
          gop: S[i + 7],
        });
      for (let i = 0; i < V.length; i += 8)
        visits.push({
          word: V[i],
          variant: V[i + 1],
          nPhones: V[i + 2],
          start: frameTime(V[i + 3]),
          end: frameTime(V[i + 4]),
          conf: V[i + 5],
          confMin: V[i + 6],
        });
      return { segs, visits, decodeBytes: x.last_decode_bytes() };
    },
  };
}
