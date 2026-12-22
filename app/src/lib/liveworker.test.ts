import { afterEach, describe, expect, it, vi } from 'vitest';
import { liveWorker, type WorkerScope } from './liveworker';

vi.mock('./dsp', () => ({ loadDsp: vi.fn(async () => ({})) }));

const scope = () => {
  const out: { type: string }[] = [];
  const s: WorkerScope = {
    location: { href: 'http://x/assets/w.js' },
    postMessage: (m) => out.push(m as { type: string }),
    onmessage: null,
  };
  return { s, out };
};
const settle = () => new Promise((ok) => setTimeout(ok, 0));
const msg = { data: { type: 'reset', session: 1 } } as MessageEvent;

afterEach(() => vi.unstubAllGlobals());

describe('a live worker', () => {
  it('says loaded, and hands messages to its feed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new ArrayBuffer(8))),
    );
    const { s, out } = scope();
    const handle = vi.fn();
    liveWorker(s, () => ({ handle }));
    s.onmessage!(msg);
    await settle();
    expect(out.map((m) => m.type)).toEqual(['loaded']);
    expect(handle).toHaveBeenCalledWith(msg.data);
  });

  it.each([
    [
      'the wasm cannot be fetched',
      async () => Promise.reject(new TypeError('offline')),
    ],
    ['the wasm is not there', async () => new Response('no', { status: 404 })],
  ])('posts an error when %s', async (_, fetch) => {
    vi.stubGlobal('fetch', vi.fn(fetch));
    const { s, out } = scope();
    liveWorker(s, () => ({ handle: vi.fn() }));
    s.onmessage!(msg);
    await settle();
    expect(out.map((m) => m.type)).toEqual(['error']);
  });

  it('posts an error when the feed throws (a wasm trap)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new ArrayBuffer(8))),
    );
    const { s, out } = scope();
    liveWorker(s, () => ({
      handle: () => {
        throw new Error('unreachable');
      },
    }));
    await settle();
    s.onmessage!(msg);
    await settle();
    expect(out.map((m) => m.type)).toEqual(['loaded', 'error']);
  });
});
