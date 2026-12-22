// Synthetic microphone for the practice specs: getUserMedia returns a stream from a Web Audio oscillator with 8 harmonics,
// whose pitch the test sets (0 = silence), so the pitch the app should read is known. Same constraints path as a real
// microphone (the app reads the stream through an AudioWorklet).
import type { Page } from '@playwright/test';

export interface Voice {
  /** Set the pitch now (Hz); 0 is silence. */
  set(hz: number): Promise<void>;
  /** A pitch for exactly `ms` (scheduled on the audio clock, no timer jitter), then back to `back`. */
  blip(hz: number, ms: number, back: number): Promise<void>;
  /** Play a pitch for `ms`, then the next. Resolves when the last one has ended. */
  play(steps: [number, number][]): Promise<void>;
  /** Random pitch wobble (cents, SD), low-passed at about 20 Hz, as a real voice has; 0 = none. */
  wobble(cents: number): Promise<void>;
  /** Background noise (white, pink or brown) at a level (RMS, linear); 0 = none. Independent of the voice. */
  noise(kind: 'white' | 'pink' | 'brown', rms: number): Promise<void>;
  /** A glide from the current pitch to `hz` over `ms`, on the audio clock. */
  glide(hz: number, ms: number): Promise<void>;
  /** Syllables: each pitch for `on` ms, then `off` ms of silence, scheduled on the audio clock. Resolves when they have ended. */
  syllables(hzs: number[], on: number, off: number): Promise<void>;
  /** What the live-pitch worker sent: every frame as last sent, and how many frames already shown changed afterwards. */
  /** Make the next microphone requests take `ms` to be granted. */
  micDelay(ms: number): Promise<void>;
  /** The microphone tracks handed out so far, and how many are still live. */
  tracks(): Promise<{ total: number; live: number }>;
  /** The input goes away on its own (unplugged): every track fires `ended`. */
  unplug(): Promise<void>;
  live(): Promise<{
    frames: { i: number; f: number; st: string }[];
    changed: number;
  }>;
  /** Wait until the live-pitch worker has sent 10 frames: 100 ms of the room before a voice, as when a person taps Start and then
   *  speaks. The shipped gate shows nothing before it has heard a pause of 50 ms (its noise floor; round 4,
   *  `floorFirst`), or 1 s without one. */
  room(): Promise<void>;
}

/** `noise`: background noise present from the moment the microphone opens (a room), until changed with `noise()`. `hz`: a voice already sounding when it opens.
 *  `hum`: a steady mains hum (Hz, RMS) from the moment it opens to the end. */
export async function installFakeVoice(
  page: Page,
  opts: {
    noise?: ['white' | 'pink' | 'brown', number];
    hz?: number;
    hum?: [number, number];
  } = {},
): Promise<Voice> {
  await page.addInitScript(
    ({ noise: initial, hz: startHz, hum }) => {
      // Watch the live-pitch worker's messages: a frame already shown (not a gap) that is later sent again changed, or (the format
      // before 2026-12-21) a `revisedFrom` that turned shown flagged frames into counted ones.
      const live = {
        byI: new Map<number, { i: number; f: number; st: string }>(),
        changed: 0,
      };
      (window as unknown as { __live: typeof live }).__live = live;
      const W = window.Worker;
      window.Worker = class extends W {
        constructor(u: string | URL, o?: WorkerOptions) {
          super(u, o);
          this.addEventListener('message', (e: MessageEvent) => {
            const d = e.data as {
              type?: string;
              frames?: { i: number; f: number; st: string }[];
              revised?: { i: number; f: number; st: string }[];
              revisedFrom?: number | null;
            };
            if (d?.type !== 'frames') return;
            if (d.revisedFrom != null)
              for (const [i, f] of live.byI)
                if (i >= d.revisedFrom && f.st !== 'gap' && f.st !== 'ok')
                  live.changed++;
            for (const r of d.revised ?? []) {
              const old = live.byI.get(r.i);
              if (old && old.st !== 'gap' && (old.st !== r.st || old.f !== r.f))
                live.changed++;
              live.byI.set(r.i, r);
            }
            for (const f of d.frames ?? []) live.byI.set(f.i, f);
          });
        }
      };
      const md = navigator.mediaDevices;
      const orig = md.getUserMedia.bind(md);
      const w = window as unknown as {
        __voice: Record<string, (...a: never[]) => unknown>;
        __mics: number;
        __micDelay: number;
        __tracks: MediaStreamTrack[];
      };
      w.__mics = 0;
      w.__micDelay = 0;
      w.__tracks = [];
      md.getUserMedia = async (c) => {
        if (!c || !c.audio) return orig(c);
        w.__mics++;
        if (w.__micDelay)
          await new Promise((ok) => setTimeout(ok, w.__micDelay));
        const ctx = new AudioContext();
        await ctx.resume();
        const n = 8;
        const real = new Float32Array(n + 1);
        const imag = new Float32Array(n + 1);
        for (let k = 1; k <= n; k++) imag[k] = 1 / k;
        const osc = ctx.createOscillator();
        osc.setPeriodicWave(ctx.createPeriodicWave(real, imag));
        osc.frequency.value = 190;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        const dest = ctx.createMediaStreamDestination();
        osc.connect(gain).connect(dest);
        osc.start();
        // pitch wobble: smoothed random noise, SD 1, looped, into the oscillator's detune (cents)
        const loop = (fill: (d: Float32Array) => void) => {
          const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
          fill(b.getChannelData(0));
          const src = ctx.createBufferSource();
          src.buffer = b;
          src.loop = true;
          src.start();
          return src;
        };
        let seed = 7;
        const rnd = () =>
          ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
        const wob = ctx.createGain();
        wob.gain.value = 0;
        loop((d) => {
          const a = Math.exp((-2 * Math.PI * 20) / ctx.sampleRate);
          let y = 0;
          for (let i = 0; i < d.length; i++) d[i] = y = a * y + (1 - a) * rnd();
          const m = Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
          for (let i = 0; i < d.length; i++) d[i] /= m;
        })
          .connect(wob)
          .connect(osc.detune);
        const noises: Record<string, GainNode> = {};
        for (const kind of ['white', 'pink', 'brown']) {
          const g = ctx.createGain();
          g.gain.value = 0;
          loop((d) => {
            let b0 = 0,
              b1 = 0,
              b2 = 0,
              br = 0;
            for (let i = 0; i < d.length; i++) {
              const x = rnd();
              if (kind === 'white') d[i] = x;
              else if (kind === 'pink') {
                b0 = 0.99765 * b0 + x * 0.099046;
                b1 = 0.963 * b1 + x * 0.2965164;
                b2 = 0.57 * b2 + x * 1.0526913;
                d[i] = b0 + b1 + b2 + x * 0.1848;
              } else d[i] = br = 0.995 * br + 0.05 * x;
            }
            const m = Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
            for (let i = 0; i < d.length; i++) d[i] /= m;
          })
            .connect(g)
            .connect(dest);
          noises[kind] = g;
        }
        if (initial) noises[initial[0]].gain.value = initial[1];
        if (hum) {
          const h = ctx.createOscillator();
          h.setPeriodicWave(
            ctx.createPeriodicWave(
              new Float32Array(4),
              new Float32Array([0, 1, 1 / 2, 1 / 3]),
              { disableNormalization: true },
            ),
          );
          h.frequency.value = hum[0];
          const g = ctx.createGain();
          g.gain.value = hum[1] / Math.sqrt((1 + 1 / 4 + 1 / 9) / 2);
          h.connect(g).connect(dest);
          h.start();
        }
        if (startHz) {
          osc.frequency.value = startHz;
          gain.gain.value = 0.2;
        }
        w.__voice = {
          wobble(c: number) {
            wob.gain.setValueAtTime(c, ctx.currentTime);
          },
          noise(kind: string, level: number) {
            noises[kind].gain.setValueAtTime(level, ctx.currentTime);
          },
          glide(hz: number, ms: number) {
            const t = ctx.currentTime;
            osc.frequency.setValueAtTime(osc.frequency.value, t);
            osc.frequency.exponentialRampToValueAtTime(hz, t + ms / 1000);
          },
          syllables(hzs: number[], on: number, off: number) {
            let t = ctx.currentTime + 0.05;
            for (const hz of hzs) {
              osc.frequency.setValueAtTime(hz, t);
              gain.gain.setValueAtTime(0.2, t);
              gain.gain.setValueAtTime(0, t + on / 1000);
              t += (on + off) / 1000;
            }
            return (t - ctx.currentTime) * 1000;
          },
          set(hz: number) {
            const t = ctx.currentTime;
            if (hz > 0) {
              osc.frequency.setValueAtTime(hz, t);
              gain.gain.setValueAtTime(0.2, t);
            } else gain.gain.setValueAtTime(0, t);
          },
          blip(hz: number, ms: number, back: number) {
            const t = ctx.currentTime;
            osc.frequency.setValueAtTime(hz, t);
            osc.frequency.setValueAtTime(back, t + ms / 1000);
          },
        };
        w.__tracks.push(...dest.stream.getAudioTracks());
        return dest.stream;
      };
    },
    { noise: opts.noise ?? null, hz: opts.hz ?? null, hum: opts.hum ?? null },
  );
  const set = (hz: number) =>
    page.evaluate(
      (h) =>
        (
          window as unknown as { __voice: { set(h: number): void } }
        ).__voice.set(h),
      hz,
    );
  return {
    set,
    blip: (hz, ms, back) =>
      page.evaluate(
        ([h, m, b]) =>
          (
            window as unknown as {
              __voice: { blip(h: number, m: number, b: number): void };
            }
          ).__voice.blip(h, m, b),
        [hz, ms, back],
      ),
    wobble: (c) =>
      page.evaluate(
        (x) =>
          (
            window as unknown as { __voice: { wobble(c: number): void } }
          ).__voice.wobble(x),
        c,
      ),
    noise: (kind, rms) =>
      page.evaluate(
        ([k, r]) =>
          (
            window as unknown as {
              __voice: { noise(k: string, r: number): void };
            }
          ).__voice.noise(k as string, r as number),
        [kind, rms] as const,
      ),
    glide: (hz, ms) =>
      page.evaluate(
        ([h, m]) =>
          (
            window as unknown as {
              __voice: { glide(h: number, m: number): void };
            }
          ).__voice.glide(h, m),
        [hz, ms],
      ),
    async syllables(hzs, on, off) {
      const ms = await page.evaluate(
        ([h, a, b]) =>
          (
            window as unknown as {
              __voice: { syllables(h: number[], a: number, b: number): number };
            }
          ).__voice.syllables(h as number[], a as number, b as number),
        [hzs, on, off] as const,
      );
      await page.waitForTimeout(ms + 100);
    },
    micDelay: (ms) =>
      page.evaluate(
        (m) =>
          void ((window as unknown as { __micDelay: number }).__micDelay = m),
        ms,
      ),
    tracks: () =>
      page.evaluate(() => {
        const t = (window as unknown as { __tracks: MediaStreamTrack[] })
          .__tracks;
        return {
          total: t.length,
          live: t.filter((x) => x.readyState === 'live').length,
        };
      }),
    unplug: () =>
      page.evaluate(() => {
        for (const t of (window as unknown as { __tracks: MediaStreamTrack[] })
          .__tracks)
          t.dispatchEvent(new Event('ended'));
      }),
    live: () =>
      page.evaluate(() => {
        const l = (
          window as unknown as {
            __live: {
              byI: Map<number, { i: number; f: number; st: string }>;
              changed: number;
            };
          }
        ).__live;
        return {
          frames: [...l.byI.values()].sort((a, b) => a.i - b.i),
          changed: l.changed,
        };
      }),
    async room() {
      await page.waitForFunction(
        () =>
          (window as unknown as { __live: { byI: Map<number, unknown> } })
            .__live.byI.size >= 10,
        null,
        { timeout: 10_000 },
      );
    },
    async play(steps) {
      for (const [hz, ms] of steps) {
        await set(hz);
        await page.waitForTimeout(ms);
      }
    },
  };
}

/// A short WAV (mono, 16 kHz, 16-bit) of a tone, to stand in for a reference clip.
export function wavTone(hz = 190, seconds = 1): Buffer {
  const rate = 16000;
  const n = Math.round(rate * seconds);
  const b = Buffer.alloc(44 + 2 * n);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + 2 * n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(2 * n, 40);
  for (let i = 0; i < n; i++)
    b.writeInt16LE(
      Math.round(8000 * Math.sin((2 * Math.PI * hz * i) / rate)),
      44 + 2 * i,
    );
  return b;
}
