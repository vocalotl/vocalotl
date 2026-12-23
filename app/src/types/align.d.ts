declare module '@align/align.js' {
  export const HOP: number;
  export const T0: number;
  export const DEFAULTS: {
    alpha: number;
    d: number;
    skip: number;
    rep: number;
    back: number;
    garb: number;
    enter: number;
    garbOn: number;
  };
  export const STRICT: typeof DEFAULTS;
  export interface Seg {
    kind: 'sil' | 'garbage' | 'phone';
    word: number;
    variant: number;
    phone: number;
    start: number;
    end: number;
    conf: number;
    gop: number;
  }
  export interface Visit {
    word: number;
    variant: number;
    nPhones: number;
    start: number;
    end: number;
    conf: number;
    confMin: number;
  }
  export interface Aligner {
    nClasses: number;
    posteriors(audio: Float32Array): { T: number; lp: Float32Array };
    setGraph(words: number[][][], d?: number): number;
    align(
      lp: Float32Array,
      T: number,
      o?: Partial<typeof DEFAULTS>,
    ): { segs: Seg[]; visits: Visit[] };
    /** Live vowel labeller (needs livevowel.bin): start, push 16 kHz blocks (frames x 11 group posteriors), stop. */
    liveVowelStart(): number;
    liveVowelPush(audio: Float32Array): Float32Array;
    /** Whole vowels finished by the last push: (vowel 0-9, first frame, end frame, piece of a long vowel, first frame of the hold or -1) each. */
    liveVowelPieces(): Int32Array;
    liveVowelStop(): void;
  }
  export function loadAligner(
    wasmUrl: string,
    modelUrl: string,
    get?: (url: string) => Promise<Response>,
  ): Promise<Aligner>;
}
