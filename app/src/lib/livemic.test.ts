import { describe, expect, it, vi } from 'vitest';
import { openMic, type Mic } from './capture';
import { LiveMic } from './livemic.svelte';
import { listMics } from './micpref';

vi.mock('./capture', () => ({ openMic: vi.fn() }));
vi.mock('./micpref', () => ({
  listMics: vi.fn(),
  rememberMic: vi.fn(),
  savedMic: vi.fn(),
}));

describe('the microphone of Live', () => {
  it('closed while the inputs are listed: nothing is handed back to listen to', async () => {
    const mic = { label: 'Mic', settings: {}, close: vi.fn() };
    vi.mocked(openMic).mockResolvedValue(mic as unknown as Mic);
    let listed!: () => void;
    vi.mocked(listMics).mockReturnValue(
      new Promise((ok) => (listed = () => ok([]))),
    );
    const live = new LiveMic();
    const opening = live.open();
    await vi.waitFor(() => expect(listMics).toHaveBeenCalled());
    live.close();
    listed();
    await expect(opening).resolves.toBeUndefined();
    expect(mic.close).toHaveBeenCalledOnce();
  });
});
