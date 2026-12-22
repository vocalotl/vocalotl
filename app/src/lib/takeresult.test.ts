import { describe, expect, it } from 'vitest';
import { METHOD_VERSION } from './method';
import { sessionOf, storedStatus, withAudio, type Take } from './takeresult';
import { mkSession } from './testkit';

const take: Take = {
  result: mkSession('x', '2026-12-01T10:00:00Z').result,
  passage: 'rainbow',
  rate: 48000,
  appVersion: '1.2.3',
};

describe('the result of a take', () => {
  it('without a microphone it is a file', () => {
    const s = sessionOf({ ...take, fileName: 'a.wav' });
    expect(s).toMatchObject({
      source: 'file',
      fileName: 'a.wav',
      passage: 'rainbow',
      methodVersion: METHOD_VERSION,
      appVersion: '1.2.3',
      device: { sampleRate: 48000 },
    });
    expect(s.device.label).toBeUndefined();
  });
  it('from a microphone it keeps the name and settings, and has its own id', () => {
    const mic = { label: 'USB', settings: { deviceId: 'b' } };
    const s = sessionOf({ ...take, mic });
    expect(s).toMatchObject({ source: 'microphone', device: mic });
    expect(sessionOf({ ...take, mic }).id).not.toBe(s.id);
  });
  it('a recording in memory shows its size; without one the session is unchanged', () => {
    const s = mkSession('x', '2026-12-01T10:00:00Z');
    expect(withAudio(s, new Int16Array(100)).audio).toEqual({
      rate: 16000,
      samples: 100,
      bytes: 200,
    });
    expect(withAudio(s, null)).toBe(s);
  });
  it('names what was stored', () => {
    const of = (p: boolean, r: boolean, only = false) =>
      storedStatus({
        progressSaved: p,
        recordingSaved: r,
        recordingOnly: only,
      } as Parameters<typeof storedStatus>[0]);
    expect(of(true, true)).toBe('both');
    expect(of(true, false)).toBe('results');
    expect(of(false, false, true)).toBe('recording');
    expect(of(false, false)).toBe('none');
  });
});
