import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openMic, type Mic } from './capture';
import { MicHolder } from './micholder';

vi.mock('./capture', () => ({ openMic: vi.fn() }));

const mic = () => ({ close: vi.fn() }) as unknown as Mic;
/** The next open waits until it is answered. */
function pending() {
  let grant!: (m: Mic) => void;
  let fail!: (e: Error) => void;
  vi.mocked(openMic).mockImplementationOnce(
    () => new Promise((ok, no) => ((grant = ok), (fail = no))),
  );
  return { grant: (m: Mic) => grant(m), fail: (e: Error) => fail(e) };
}
const signal = (call: number) => vi.mocked(openMic).mock.calls[call][3]!;

beforeEach(() => vi.mocked(openMic).mockReset());

describe('the microphone a screen holds', () => {
  it('is closed by close, and before another is opened', async () => {
    const [a, b] = [mic(), mic()];
    vi.mocked(openMic).mockResolvedValueOnce(a).mockResolvedValueOnce(b);
    const held = new MicHolder();
    await held.open();
    await held.open();
    expect(a.close).toHaveBeenCalledOnce();
    expect(held.mic).toBe(b);
    held.close();
    expect(b.close).toHaveBeenCalledOnce();
    expect(held.mic).toBeNull();
  });

  it('closed while it opens: the opening is aborted, and one that still arrives is closed', async () => {
    const p = pending();
    const held = new MicHolder();
    const opening = held.open();
    held.close();
    expect(signal(0).aborted).toBe(true);
    const late = mic();
    p.grant(late);
    await expect(opening).resolves.toBeUndefined();
    expect(late.close).toHaveBeenCalledOnce();
    expect(held.mic).toBeNull();
  });

  it('asked twice: only the later one is held', async () => {
    const [first, second] = [pending(), pending()];
    const held = new MicHolder();
    const one = held.open();
    const two = held.open();
    const [a, b] = [mic(), mic()];
    second.grant(b);
    first.grant(a);
    await expect(one).resolves.toBeUndefined();
    await expect(two).resolves.toBe(b);
    expect(a.close).toHaveBeenCalledOnce();
    expect(held.mic).toBe(b);
  });

  it('a failure is thrown, unless the opening was abandoned', async () => {
    const held = new MicHolder();
    vi.mocked(openMic).mockRejectedValueOnce(new Error('no'));
    await expect(held.open()).rejects.toThrow('no');
    const p = pending();
    const opening = held.open();
    held.close();
    p.fail(new Error('aborted'));
    await expect(opening).resolves.toBeUndefined();
  });
});
