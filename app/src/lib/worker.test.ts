import { afterAll, describe, expect, it, vi } from 'vitest';

// The page's watchdog takes silence for a stall, so the worker says each time bytes arrive.
describe('the analysis worker', () => {
  afterAll(() => vi.unstubAllGlobals());
  it('reports each piece of a download as it arrives', async () => {
    const said: unknown[] = [];
    let slow!: ReadableStreamDefaultController<Uint8Array>;
    vi.stubGlobal('self', {
      location: { href: 'http://x/assets/worker.js' },
      postMessage: (m: unknown) => said.push(m),
    });
    vi.stubGlobal('fetch', async (url: string) =>
      url.endsWith('align.bin')
        ? new Response(new ReadableStream({ start: (c) => void (slow = c) }))
        : new Response(null),
    );
    await import('./worker');
    await vi.waitFor(() => expect(slow).toBeDefined());
    await new Promise((ok) => setTimeout(ok, 20));
    for (let i = 0; i < 3; i++) {
      const before = said.length;
      slow.enqueue(new Uint8Array(10));
      await vi.waitFor(() => expect(said.length).toBeGreaterThan(before));
      expect(said.at(-1)).toEqual({ progress: true });
    }
  });
});
