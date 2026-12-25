// Saved items this app cannot read: they are counted and deleted from the store itself, their recordings are counted as
// stored, and a valid backup repairs them.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateRow } from './drive/validate';
import { downloadExport } from './download';
import { enrollAllLocal } from './drive/sync';
import { clearDriveState, loadDriveState } from './drive/state';
import { ownedSummary } from './reset';
import {
  countDamaged,
  db,
  deleteAllAudio,
  importSessions,
  listSessions,
  resetDb,
  storageStats,
  type StoredRow,
} from './storage';
import { sessionOf } from './takeresult';
import { mkSession } from './testkit';

const good = (id: string) => mkSession(id, '2026-01-01T00:00:00Z');
const broken = (id: string) => {
  const s = good(id);
  delete (s.result as Partial<typeof s.result>).quality;
  return s;
};
const meta = { rate: 16000, samples: 800, bytes: 1600 };
const blob = (id: string) => ({ id, rate: 16000, pcm: new Int16Array(800) });
const put = async (row: unknown) =>
  (await db()).put('sessions', row as StoredRow);

beforeEach(async () => {
  resetDb();
  const d = await db();
  await d.clear('sessions');
  await d.clear('audio');
});

describe('damaged saved items', () => {
  it('Move does not put a damaged item or its recording on the list', async () => {
    clearDriveState();
    await put({ ...broken('bad'), audio: meta });
    await (await db()).put('audio', blob('bad'));
    await put(good('fine'));
    await enrollAllLocal();
    expect(Object.keys(loadDriveState().items)).toEqual(['progress/fine']);
    clearDriveState();
  });

  it('an export with recordings leaves out a damaged item’s recording', async () => {
    for (const row of [broken('bad'), good('fine')]) {
      await put({ ...row, audio: meta });
      await (await db()).put('audio', blob(row.id));
    }
    let file: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => ((file = b), 'blob:x'));
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    expect(await downloadExport(true)).toBe(1);
    expect(Object.keys(JSON.parse(await file!.text()).recordings)).toEqual([
      'fine',
    ]);
    vi.restoreAllMocks();
  });
  it('a row without a date and a damaged recording kept alone are counted', async () => {
    const undated: Partial<ReturnType<typeof good>> = good('undated');
    delete undated.createdAt;
    await put(undated);
    await put({
      id: 'alone',
      createdAt: '2026-01-01T00:00:00Z',
      recordingOnly: true,
    });
    expect(await countDamaged()).toBe(2);
    expect((await ownedSummary()).sessions).toBe(2);
    expect(await listSessions()).toEqual([]);
  });

  it('their recordings are counted as stored, and Delete removes them', async () => {
    await put({ ...broken('bad'), audio: meta });
    await (await db()).put('audio', blob('bad'));
    // a recording moved to Drive is not one stored here
    await put({ ...good('moved'), audio: meta });
    expect(await storageStats()).toMatchObject({
      recordings: 1,
      recordingBytes: 1600,
      elsewhere: 1,
    });
    expect(await deleteAllAudio()).toBe(1);
    expect(await storageStats()).toMatchObject({
      recordings: 0,
      recordingBytes: 0,
    });
    expect(await countDamaged()).toBe(1);
  });

  it('a recording alone is data to delete', async () => {
    await (await db()).put('audio', blob('alone'));
    expect(await ownedSummary()).toMatchObject({ sessions: 0, recordings: 1 });
  });

  it('a valid backup replaces a damaged item, keeping its recording, and counts it', async () => {
    await put({ ...broken('bad'), audio: meta });
    await (await db()).put('audio', blob('bad'));
    await put(good('fine'));
    expect(
      await importSessions([good('bad'), { ...good('fine'), fileName: 'x' }]),
    ).toBe(1);
    expect(await countDamaged()).toBe(0);
    const rows = await listSessions();
    expect(rows.find((s) => s.id === 'bad')?.audio).toEqual(meta);
    expect(rows.find((s) => s.id === 'fine')?.fileName).toBeUndefined();
  });

  it('a very long browser id is cut when saved, so the session stays readable', () => {
    const long = 'x'.repeat(5000);
    Object.defineProperty(navigator, 'userAgent', {
      value: long,
      configurable: true,
    });
    const s = sessionOf({
      result: good('a').result,
      passage: 'rainbow',
      rate: 48000,
      appVersion: 'test',
    });
    expect(() => validateRow(s)).not.toThrow();
  });
});
