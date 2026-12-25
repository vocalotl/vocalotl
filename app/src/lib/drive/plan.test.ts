// `plan` as a pure function: what each state here and in Drive leads to. The app itself is tested in `deletes.test.ts` and
// `driverandom.test.ts`.
import { describe, expect, it } from 'vitest';
import {
  choose,
  leaveStore,
  liveFiles,
  plan,
  reconcile,
  untold,
  type DriveFile,
  type DriveMark,
  type Entries,
  type Here,
  type HereItem,
} from './plan';

const session = (id: string, more: Partial<DriveFile> = {}): DriveFile => ({
  file: `F-${id}`,
  kind: 'progress',
  id,
  of: id,
  size: 1,
  root: id,
  hash: 'h',
  n: 0,
  alone: false,
  ...more,
});
const recording = (id: string, of: string, sha = id): DriveFile => ({
  ...session(id),
  file: `R-${id}`,
  kind: 'recording',
  of,
  size: 10,
  sha,
});
const mark = (
  why: DriveMark['why'],
  of: DriveMark['of'],
  id: string,
  into?: string,
): DriveMark => ({ why, of, id, ...(into ? { into } : {}) });
const item = (id: string, more: Partial<HereItem> = {}): HereItem => ({
  id,
  readable: true,
  root: id,
  hash: 'h',
  alone: false,
  link: false,
  rec: id,
  ...more,
});
const held = (id: string, sha = id): Partial<HereItem> => ({
  link: true,
  rec: id,
  blob: 10,
  sha,
});
const run = (
  here: Partial<Here>,
  files: DriveFile[],
  marks: DriveMark[] = [],
) => {
  const gone = here.gone ?? new Set<string>();
  const d = { files, marks };
  return plan(
    {
      items: [],
      goal: null,
      allowAudio: true,
      ...here,
      gone,
      entries: reconcile(here.entries ?? {}, d, gone, ['S']),
    },
    d,
    ['S'],
  );
};
const kinds = (steps: ReturnType<typeof plan>) => steps.map((s) => s.do);

describe('sending', () => {
  const entries: Entries = {
    'progress/a': { want: true, stores: [] },
    'recording/a': { want: true, stores: [] },
  };
  it('sends a session before its recording, and lets go of the recording only when Drive shows it', () => {
    const items = [item('a', held('a'))];
    expect(run({ items, entries }, [])).toEqual([
      { do: 'send', kind: 'progress', id: 'a', of: 'a' },
    ]);
    expect(run({ items, entries }, [session('a')])).toEqual([
      { do: 'send', kind: 'recording', id: 'a', of: 'a' },
    ]);
    const there = recording('a', 'a');
    expect(run({ items, entries }, [session('a'), there])).toEqual([
      { do: 'release', id: 'a', of: there },
    ]);
  });
  it('does nothing with what was not chosen', () => {
    expect(run({ items: [item('a', held('a'))] }, [])).toEqual([]);
  });
});

describe('one session with two recordings', () => {
  it('keeps the one here under the id in Drive when the sound is the same', () => {
    expect(
      run({ items: [item('a', held('r1', 'same'))] }, [
        session('a'),
        recording('r2', 'a', 'same'),
      ]),
    ).toEqual([{ do: 'relabel', id: 'a', from: 'r1', to: 'r2' }]);
  });
  it('gives another one in Drive a session of its own, on a device that has the session', () => {
    const files = [session('a'), recording('a', 'a'), recording('r2', 'a')];
    const link = { link: true, rec: 'a' };
    expect(run({ items: [item('a', link)] }, files)).toEqual([
      { do: 'split', id: 'a', own: 'r2', with: files[2] },
    ]);
    const after = [...files, session('r2')];
    expect([
      ...liveFiles({ files: after, marks: [] }).recordings.keys(),
    ]).toEqual(['a', 'r2']);
  });
  it('that session goes up although it has no results and its recording is only in Drive', () => {
    const files = [
      session('a', { alone: true }),
      recording('a', 'a'),
      recording('r2', 'a'),
    ];
    const items = [
      item('a', { alone: true, link: true }),
      item('r2', { alone: true, link: true }),
    ];
    const entries = { 'progress/r2': { want: true, stores: [] } };
    expect(run({ items, entries }, files)).toContainEqual({
      do: 'send',
      kind: 'progress',
      id: 'r2',
      of: 'r2',
    });
  });
  it('gives up the greater id of two that sound the same, whatever the session is called', () => {
    const files = [
      session('m'),
      recording('m', 'm', 'x'),
      recording('b', 'm', 'x'),
    ];
    expect(run({ items: [item('m', { link: true })] }, files)).toEqual([
      {
        do: 'mark',
        mark: { of: 'recording', id: 'm', why: 'copy', into: 'b' },
        keep: 'R-b',
      },
    ]);
  });
});

describe('copies', () => {
  const files = [session('a'), session('c', { root: 'a' })];
  it('become the original, and only while that is there', () => {
    expect(run({ items: [item('a')] }, files)).toContainEqual({
      do: 'mark',
      mark: { of: 'progress', id: 'c', why: 'copy', into: 'a' },
      keep: 'F-a',
    });
  });
  it('are no copies while a recording that may differ is still to come', () => {
    const marked = (
      list: DriveFile[],
      marks: DriveMark[] = [],
      here: Partial<Here> = {},
    ) =>
      run(here, list, marks).some(
        (s) => s.do === 'mark' && s.mark.why === 'copy',
      );
    const [a, c] = files;
    const waiting = { ...c, awaits: 'c' };
    const heard = recording('a', 'a', 'x');
    expect(marked([a, heard, waiting])).toBe(false);
    expect(marked([a, heard, waiting, recording('c', 'c', 'x')])).toBe(true);
    // it will not come any more
    expect(
      marked([a, heard, waiting], [mark('deleted', 'recording', 'c')]),
    ).toBe(true);
    // the original's own is still to come
    const first = { ...a, awaits: 'a' };
    expect(marked([first, c, recording('c', 'c', 'x')])).toBe(false);
    // an import has given the copy one since
    const items = [item('c', { root: 'a', ...held('c', 'y') })];
    expect(marked([a, heard, c], [], { items })).toBe(false);
  });
  it('that are only here keep their id while their recording is, or may be, a different one', () => {
    const joins = (top: DriveFile[], c: HereItem) =>
      run({ items: [item('a'), c] }, top).some((s) => s.do === 'adopt');
    const c = (sha: string) => item('c', { root: 'a', ...held('c', sha) });
    const heard = [session('a'), recording('a', 'a', 'x')];
    expect(joins(heard, c('x'))).toBe(true);
    expect(joins(heard, c('y'))).toBe(false);
    expect(joins([session('a')], c('y'))).toBe(true);
    expect(joins([session('a', { awaits: 'a' })], c('y'))).toBe(false);
  });
  it('stay apart when their recordings differ', () => {
    const both = [...files, recording('a', 'a'), recording('c', 'c')];
    const items = [
      item('a', { link: true }),
      item('c', { root: 'a', link: true, rec: 'c' }),
    ];
    expect(run({ items }, both)).toEqual([]);
  });
  it('a delete of either reaches the other, through every id it went on under', () => {
    const marks = [
      mark('copy', 'progress', 'c', 'b'),
      mark('copy', 'progress', 'b', 'a'),
      mark('deleted', 'progress', 'c'),
    ];
    const steps = run({ items: [item('a')] }, [session('a')], marks);
    expect(steps).toContainEqual({ do: 'forget', kind: 'progress', id: 'a' });
    expect(steps).toContainEqual({
      do: 'erase',
      why: 'deleted',
      files: ['F-a'],
      mark: { of: 'progress', id: 'a', why: 'deleted' },
    });
  });
  it('marks that point in a circle, as only a damaged folder has, end', () => {
    const marks = [
      mark('copy', 'progress', 'a', 'b'),
      mark('copy', 'progress', 'b', 'a'),
    ];
    expect(() => run({ items: [item('a')] }, files, marks)).not.toThrow();
  });
});

describe('a delete', () => {
  it('takes the recordings of a session with it', () => {
    expect(
      run({ gone: new Set(['progress/a']) }, [
        session('a'),
        recording('a', 'a'),
        recording('r2', 'a'),
      ]),
    ).toEqual([
      {
        do: 'erase',
        why: 'deleted',
        files: ['F-a', 'R-a', 'R-r2'],
        mark: { of: 'progress', id: 'a', why: 'deleted' },
      },
    ]);
  });
  it('that was only announced on the file is finished by any device', () => {
    const out = { ...recording('a', 'a'), out: 'deleted' as const };
    const steps = run({ items: [item('a', { link: true })] }, [
      session('a'),
      out,
    ]);
    expect(kinds(steps)).toEqual(['forget', 'erase']);
  });
});

describe('the list of what is remembered', () => {
  it('keeps a delete until every store has heard of it', () => {
    const gone = new Set(['progress/a']);
    const entries = { 'progress/a': { stores: ['S', 'T'] } };
    const d = { files: [], marks: [mark('deleted', 'progress', 'a')] };
    expect(reconcile(entries, d, gone, ['S'])).toEqual({
      'progress/a': { stores: ['T'] },
    });
    expect(untold(entries, gone, ['S'])).toEqual({
      'progress/a': { stores: ['T'] },
    });
    expect(untold(entries, new Set(), [])).toEqual({});
  });
  it('a file that is missing from the list is still remembered; one taken out is not chosen any more', () => {
    const e = { want: true, up: true, file: 'F-a', stores: ['S'] };
    const entries = { 'progress/a': e };
    const missing = reconcile(entries, { files: [], marks: [] }, new Set(), []);
    expect(missing['progress/a']).toEqual({
      want: true,
      file: 'F-a',
      stores: ['S'],
    });
    const out = { ...mark('removed', 'progress', 'a'), gone: 'F-a' };
    const taken = reconcile(
      entries,
      { files: [], marks: [out] },
      new Set(),
      [],
    );
    expect(taken['progress/a']).toEqual({ file: 'F-a', stores: ['S'] });
    expect(choose(taken['progress/a'])).toEqual({ want: true, stores: ['S'] });
  });
  it('for another store keeps only where an item was', () => {
    expect(
      leaveStore({
        'progress/a': { want: true, up: true, file: 'F', stores: ['S'] },
        'progress/b': { want: true, stores: [] },
      }),
    ).toEqual({
      'progress/a': { stores: ['S'] },
      'progress/b': { stores: [] },
    });
  });
});
