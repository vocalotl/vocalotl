import { describe, expect, it, vi } from 'vitest';
import {
  explainError,
  MIC_BLOCKED,
  MIC_IN_USE,
  NO_ANALYSIS,
  NO_MIC,
  UNKNOWN,
} from './errors';

const dom = (name: string, message: string) =>
  Object.assign(new Error(message), { name });

describe('explainError', () => {
  it('explains a blocked microphone whatever the browser calls it', () => {
    for (const e of [
      dom('NotAllowedError', 'Permission denied'),
      dom('NotAllowedError', 'The request is not allowed by the user agent'),
      new Error('NotAllowedError'),
    ])
      expect(explainError(e)).toBe(MIC_BLOCKED);
    expect(MIC_BLOCKED).toMatchObject({
      title: 'Microphone blocked',
      fix: 'Allow it in your browser.',
    });
  });
  it('explains a missing microphone by the error name (Chrome says "Requested device not found")', () => {
    expect(
      explainError(dom('NotFoundError', 'Requested device not found')),
    ).toBe(NO_MIC);
  });
  it('explains a microphone another app holds', () => {
    expect(
      explainError(dom('NotReadableError', 'Could not start audio source')),
    ).toBe(MIC_IN_USE);
  });
  it('explains a file that is not audio', () => {
    for (const e of [
      dom('EncodingError', 'Unable to decode audio data'),
      new Error('Unable to decode audio data'),
    ])
      expect(explainError(e).fix).toMatch(/cannot be read as audio/);
  });
  it('keeps the specific messages; an unknown error goes to the console, not to the screen', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(explainError(new Error('too-short')).fix).toMatch(/too short/);
    expect(explainError(new Error('worker-failed'))).toBe(NO_ANALYSIS);
    const boom = new Error('boom');
    expect(explainError(boom)).toBe(UNKNOWN);
    expect(JSON.stringify(UNKNOWN)).not.toContain('boom');
    expect(log).toHaveBeenCalledWith(boom);
    log.mockRestore();
  });
});
