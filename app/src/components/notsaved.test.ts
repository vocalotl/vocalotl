import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import NotSaved from './NotSaved.svelte';
import { assessRecording, FATAL_ORDER, type Fatal } from '../lib/quality';

/** found words: the first ones of the script (stopped early) or spread over it (another text). */
const words = (found: number, garbage: number, spread = false): Fatal =>
  assessRecording({
    checks: { findings: [] },
    passage: {
      wordsInScript: 100,
      wordsFound: found,
      wordsAt: Array.from({ length: found }, (_, i) =>
        spread ? Math.floor((i * 100) / found) : i,
      ),
      garbageFrac: garbage,
      vowelConfMean: 0.8,
      vowelTokens: 40,
      snrDb: 25,
    },
  }).fatal!;

describe('the Not saved screen', () => {
  it('the wrong text: reason, tag, the words meter with a text alternative, one fix line, Retake', async () => {
    const onretake = vi.fn();
    render(NotSaved, { fatal: words(38, 0.4, true), onretake });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Didn’t match the text',
    );
    expect(screen.getByText('Not saved')).toBeInTheDocument();
    expect(
      screen.getByText('Nothing from this take was saved.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: '38 of 100 words heard; 80 needed.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Read the words on screen.')).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Retake' }));
    expect(onretake).toHaveBeenCalledOnce();
  });
  it('too short: the same meter, its own headline and fix', () => {
    render(NotSaved, { fatal: words(41, 0.1), onretake() {} });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Too short',
    );
    expect(screen.getByText('Read to the end.')).toBeInTheDocument();
  });
  it('no speech: no meter', () => {
    render(NotSaved, {
      fatal: { reason: 'speech', meter: null },
      onretake() {},
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Not enough speech',
    );
    expect(screen.queryByRole('img')).toBeNull();
  });
  it('every headline is at most 4 words (the approved mockup headline Didn’t match the text is the longest)', () => {
    for (const reason of FATAL_ORDER) {
      const { unmount } = render(NotSaved, {
        fatal: { reason, meter: null },
        onretake() {},
      });
      const h = screen.getByRole('heading', { level: 1 }).textContent!;
      expect(h.split(' ').length).toBeLessThanOrEqual(4);
      unmount();
    }
  });
});
