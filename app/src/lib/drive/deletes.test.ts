// "Deletes and the cloud" (docs/architecture.md): the table of what a sync does, the ways data was lost before, and
// random sequences on two devices. The rule under test: nothing goes from Drive, or from a device, because something is
// missing somewhere; what the person deletes goes everywhere. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeGoogle } from '../../../e2e/support/fakeGoogle';
import { blobId } from '../destinationBase';
import { driveDestination, signIn, signOut, syncNow } from './destination';
import { resetGis, dropToken } from './gis';
import { setSleep } from './api';
import { decide, type DriveSide, type LocalSide } from './sync';
import { driveUi, refreshDriveUi } from './store.svelte';
import { installFetch, installGis, uninstallGis } from './testsupport';
import { updateSettings, reloadSettings } from '../settingsStore.svelte';
import {
  db,
  deleteAllAudio,
  deleteAudio,
  deleteSession,
  exportJson,
  importSessions,
  listAudio,
  listRecordingOnly,
  listSessions,
  parseExportFull,
  resetDb,
} from '../storage';
import { mkSession } from '../testkit';

describe('the table: one session, what a sync does', () => {
  const B = { rev: 2, hash: 'h' };
  const fresh = { rev: 0, hash: '' };
  const here: LocalSide = { hash: 'h' };
  const changed: LocalSide = { hash: 'x' };
  const damaged: LocalSide = { hash: 'x', damaged: true };
  const back: LocalSide = { hash: 'x', restoredAt: 20 };
  const early: LocalSide = { hash: 'x', restoredAt: 5 };
  const live: DriveSide = { rev: 2, deleted: false };
  const newer: DriveSide = { rev: 3, deleted: false };
  const deleted: DriveSide = { rev: 3, deleted: true, at: 10 };
  const withdrawn: DriveSide = { rev: 3, deleted: true, keep: true };
  // [here, in Drive, last agreed, what happens]
  const table: [LocalSide | null, DriveSide | null, typeof B | null, string][] =
    [
      // missing here never deletes anything
      [null, null, null, 'drop'],
      [null, null, B, 'drop'],
      [null, live, null, 'pull'],
      [null, live, B, 'pull'],
      [null, newer, B, 'pull'],
      [null, deleted, B, 'drop'],
      [null, withdrawn, B, 'drop'],
      // damaged here: a live copy repairs it, and it never goes up
      [damaged, live, B, 'pull'],
      [damaged, live, null, 'pull'],
      [damaged, null, B, 'none'],
      [damaged, deleted, B, 'remove-here'],
      [damaged, withdrawn, B, 'drop'],
      // present on both
      [here, live, B, 'none'],
      [changed, live, B, 'push'],
      [here, newer, B, 'pull'],
      [changed, newer, B, 'pull'],
      [changed, live, null, 'pull'],
      // only here
      [here, null, null, 'push'],
      [here, null, B, 'push'],
      // deleted by the person on another device: goes, changed or not, unless brought back since
      [here, deleted, B, 'remove-here'],
      [changed, deleted, null, 'remove-here'],
      [early, deleted, null, 'remove-here'],
      [back, deleted, null, 'push'],
      // only the Drive copy removed: stays, and goes up again only if chosen again
      [here, withdrawn, B, 'drop'],
      [here, withdrawn, null, 'drop'],
      [here, withdrawn, fresh, 'push'],
    ];
  it.each(table)('here %j, Drive %j, agreed %j: %s', (L, R, b, action) => {
    expect(decide(L, R, b).action).toBe(action);
  });
});

const enc = new TextEncoder();
const META = { rate: 16000, samples: 800, bytes: 1600 };
const pcm = () => Int16Array.from({ length: 800 }, (_, i) => i - 400);

let g: FakeGoogle;

const idle = () => vi.waitFor(() => expect(driveUi.busy).toBe(false));

interface Device {
  rows: unknown[];
  audio: unknown[];
  marks: unknown[];
  local: [string, string][];
}
const empty = (): Device => ({ rows: [], audio: [], marks: [], local: [] });
async function take(): Promise<Device> {
  const d = await db();
  return {
    rows: await d.getAll('sessions'),
    audio: await d.getAll('audio'),
    marks: await d.getAll('marks'),
    local: Object.entries({ ...localStorage }) as [string, string][],
  };
}
async function put(s: Device) {
  await idle();
  const d = await db();
  for (const store of ['sessions', 'audio', 'marks'] as const)
    await d.clear(store);
  for (const r of s.rows) await d.put('sessions', r as never);
  for (const a of s.audio) await d.put('audio', a as never);
  for (const m of s.marks) await d.put('marks', m as never);
  localStorage.clear();
  for (const [k, v] of s.local) localStorage.setItem(k, v);
  reloadSettings();
  updateSettings({
    keepRecordings: true,
    keepProgress: true,
    destinationId: 'drive',
  });
  dropToken();
  await refreshDriveUi();
}

/// Two browsers of one person. `use(n)` makes browser n the one the code sees.
const devices: Device[] = [];
let current = 0;
async function use(n: number) {
  if (n === current) return;
  devices[current] = await take();
  current = n;
  await put(devices[n]);
}

async function save(id: string) {
  await driveDestination.put(
    blobId('recording', id),
    new Uint8Array(pcm().buffer),
    { kind: 'recording', id },
  );
  await driveDestination.put(
    blobId('progress', id),
    enc.encode(
      JSON.stringify({
        ...mkSession(id, '2026-01-01T00:00:00Z'),
        audio: META,
      }),
    ),
    { kind: 'progress', id },
  );
  await idle();
}
async function sync() {
  await idle();
  await signIn();
  expect(await syncNow()).toBe('done');
  await idle();
}
const row = async (id: string) => (await db()).get('sessions', id);
const file = (kind: 'progress' | 'recording', id: string) =>
  g.drive('A').props(kind, id);
const liveFiles = (kind: 'progress' | 'recording', id: string) =>
  [...g.drive('A').files.values()].filter(
    (f) =>
      f.appProperties.kind === kind &&
      f.appProperties.id === id &&
      f.appProperties.deleted !== '1',
  );
/// A saved row the app cannot read, with or without its note of the recording.
async function damage(id: string, dropAudio = false) {
  const d = await db();
  const r = (await d.get('sessions', id)) as unknown as Record<string, unknown>;
  const bad: Record<string, unknown> = { ...r, source: 'nowhere' };
  if (dropAudio) delete bad.audio;
  await d.put('sessions', bad as never);
}
async function backup(withRecordings: boolean) {
  return exportJson(
    await listSessions(),
    withRecordings ? await listAudio() : undefined,
    withRecordings ? await listRecordingOnly() : [],
  );
}
async function restore(text: string) {
  const f = parseExportFull(text);
  await importSessions(f.sessions, f.recordings, f.recordingOnly);
}

beforeEach(async () => {
  localStorage.clear();
  resetDb();
  resetGis();
  devices.length = 0;
  devices.push(empty(), empty());
  current = 0;
  g = new FakeGoogle();
  installFetch(g);
  installGis();
  setSleep(async () => {});
  await put(empty());
});
afterEach(async () => {
  await idle();
  uninstallGis();
  vi.restoreAllMocks();
});

describe('ways a copy was lost before', () => {
  const kept = async () => {
    expect(liveFiles('recording', 's1')).toHaveLength(1);
    expect(liveFiles('progress', 's1')).toHaveLength(1);
    expect((await row('s1'))?.audio).toEqual(META);
  };

  it('a backup without recordings, imported over a damaged row, then a sync', async () => {
    await save('s1');
    await sync();
    const file_ = await backup(false);
    await damage('s1');
    await signOut();
    await restore(file_);
    await sync();
    await sync();
    await kept();
  });

  it('a damaged row that lost its recording note, and an unreadable session in Drive', async () => {
    await save('s1');
    await sync();
    await damage('s1', true);
    file('progress', 's1')!.bytes = enc.encode('not json');
    file('progress', 's1')!.appProperties.rev = '9';
    await sync();
    expect(liveFiles('recording', 's1')).toHaveLength(1);
    // and with the session file gone altogether
    for (const [k, f] of g.drive('A').files)
      if (f.appProperties.kind === 'progress') g.drive('A').files.delete(k);
    await sync();
    expect(liveFiles('recording', 's1')).toHaveLength(1);
  });

  it('“Delete recordings” on a damaged, synced session takes nothing from Drive, like on a healthy one', async () => {
    await save('s1');
    await sync();
    await damage('s1');
    await deleteAllAudio();
    await sync();
    await sync();
    await kept();
  });

  it('a pull that repairs a row keeps the recording stored here', async () => {
    await save('s1');
    updateSettings({ keepRecordings: false }); // the recording waits here
    await sync();
    expect(await (await db()).getAllKeys('audio')).toEqual(['s1']);
    const f = file('progress', 's1')!;
    const sent = JSON.parse(new TextDecoder().decode(f.bytes));
    delete sent.audio;
    f.bytes = enc.encode(JSON.stringify(sent));
    f.appProperties.rev = '2';
    updateSettings({ keepRecordings: false });
    await sync();
    expect(await (await db()).getAllKeys('audio')).toEqual(['s1']);
    expect((await row('s1'))?.audio).toEqual(META);
  });

  it('an import made while a pull is downloading is not overwritten', async () => {
    await save('s1');
    await sync();
    await use(1);
    await sync();
    const mine = await backup(false);
    await (await db()).delete('sessions', 's1');
    const real = globalThis.fetch;
    let done = false;
    globalThis.fetch = (async (u: string, init?: RequestInit) => {
      const res = await real(u, init);
      if (!done && String(u).includes('alt=media')) {
        done = true;
        const f = JSON.parse(mine);
        f.sessions[0].fileName = 'from-the-backup.wav';
        await restore(JSON.stringify(f));
      }
      return res;
    }) as typeof fetch;
    await sync();
    expect(done).toBe(true);
    expect((await listSessions())[0].fileName).toBe('from-the-backup.wav');
  });
});

describe('a delete the person made', () => {
  it('reaches Drive and the other device, also for a session that was never uploaded before', async () => {
    await save('s1');
    await sync();
    await use(1);
    await sync();
    await use(0);
    await signOut();
    await deleteSession('s1');
    await sync();
    expect(liveFiles('progress', 's1')).toEqual([]);
    expect(liveFiles('recording', 's1')).toEqual([]);
    await use(1);
    await sync();
    expect(await row('s1')).toBeUndefined();
  });

  it('of a recording only leaves the session on both devices', async () => {
    await save('s1');
    await sync();
    await use(1);
    await sync();
    await deleteAudio('s1');
    await sync();
    expect(liveFiles('recording', 's1')).toEqual([]);
    await use(0);
    await sync();
    expect((await row('s1'))?.audio).toBeUndefined();
    expect(await listSessions()).toHaveLength(1);
  });

  it('is undone by importing a backup afterwards, not by one imported before', async () => {
    await save('s1');
    const file_ = await backup(true);
    await sync();
    await use(1);
    await restore(file_); // before the delete
    await use(0);
    await deleteSession('s1');
    await sync();
    await use(1);
    await sync();
    expect(await row('s1')).toBeUndefined();
    await restore(file_); // after it
    await sync();
    expect(liveFiles('progress', 's1')).toHaveLength(1);
    expect(await row('s1')).toBeDefined();
  });
});

/// A small seeded generator, so a failure repeats.
function random(seed: number) {
  return (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

describe('random sequences on two devices', () => {
  it.each(Array.from({ length: 30 }, (_, i) => i + 1))(
    'seed %i: nothing is lost without a delete, and a delete reaches everything',
    async (seed) => {
      const pick = random(seed);
      const log: string[] = [];
      const made: string[] = [];
      const files: { text: string; ids: string[] }[] = [];
      /// Deleted by the person, and not imported again since.
      const sessionGone = new Set<string>();
      const recordingGone = new Set<string>();
      /// Ever deleted, or given up by “Delete recordings” where it was the only copy.
      const sessionReleased = new Set<string>();
      const recordingReleased = new Set<string>();

      const blobsOn = async (n: number): Promise<string[]> =>
        n === current
          ? ((await (await db()).getAllKeys('audio')) as string[])
          : (devices[n].audio as { id: string }[]).map((a) => a.id);
      const rowsOn = async (n: number): Promise<string[]> =>
        n === current
          ? ((await (await db()).getAllKeys('sessions')) as string[])
          : (devices[n].rows as { id: string }[]).map((a) => a.id);
      const where = async () => ({
        audio: new Set([...(await blobsOn(0)), ...(await blobsOn(1))]),
        rows: new Set([...(await rowsOn(0)), ...(await rowsOn(1))]),
      });
      const nothingLost = async () => {
        const at = await where();
        for (const id of made) {
          if (!recordingReleased.has(id) && !liveFiles('recording', id).length)
            expect(at.audio, `${log.join(', ')}: recording ${id}`).toContain(
              id,
            );
          if (!sessionReleased.has(id) && !liveFiles('progress', id).length)
            expect(at.rows, `${log.join(', ')}: session ${id}`).toContain(id);
        }
      };
      const healthy = async () =>
        (await listSessions()).map((s) => ({ id: s.id, audio: !!s.audio }));

      for (let step = 0; step < 30; step++) {
        const what = pick(11);
        if (what === 0 && made.length < 4) {
          const id = `s${made.length + 1}`;
          made.push(id);
          log.push(`save ${id}`);
          await save(id);
        } else if (what === 1 || what === 2) {
          log.push('sync');
          await sync();
        } else if (what === 3) {
          const to = 1 - current;
          log.push(`device ${to}`);
          await use(to);
        } else if (what === 4) {
          const all = await healthy();
          if (!all.length) continue;
          const id = all[pick(all.length)].id;
          const lose = !!pick(2);
          log.push(`damage ${id}${lose ? ' and its recording note' : ''}`);
          await damage(id, lose);
        } else if (what === 5) {
          const audio = !!pick(2);
          const ids = (await healthy()).map((s) => s.id);
          if (!ids.length) continue;
          log.push(`export${audio ? ' with recordings' : ''}`);
          files.push({
            text: await backup(audio),
            ids,
          });
        } else if (what === 6) {
          if (!files.length) continue;
          const i = pick(files.length);
          log.push(`import ${i}`);
          // a readable row is left as it is; only what the import adds or repairs counts
          const readable = (await healthy()).map((s) => s.id);
          await restore(files[i].text);
          const brought = JSON.parse(files[i].text);
          for (const s of brought.sessions as { id: string }[]) {
            if (readable.includes(s.id)) continue;
            sessionGone.delete(s.id);
            if (brought.recordings?.[s.id]) recordingGone.delete(s.id);
          }
        } else if (what === 7) {
          const all = await healthy();
          if (!all.length) continue;
          const id = all[pick(all.length)].id;
          log.push(`delete ${id}`);
          await deleteSession(id);
          for (const set of [
            sessionGone,
            sessionReleased,
            recordingGone,
            recordingReleased,
          ])
            set.add(id);
        } else if (what === 8) {
          const all = (await healthy()).filter((s) => s.audio);
          if (!all.length) continue;
          const id = all[pick(all.length)].id;
          log.push(`delete the recording of ${id}`);
          await deleteAudio(id);
          recordingGone.add(id);
          recordingReleased.add(id);
        } else if (what === 9) {
          log.push('delete recordings on this device');
          const mine = await blobsOn(current);
          const other = await blobsOn(1 - current);
          for (const id of mine)
            if (!other.includes(id) && !liveFiles('recording', id).length)
              recordingReleased.add(id);
          await deleteAllAudio();
        } else if (what === 10) {
          log.push('sign out');
          await signOut();
        }
        await nothingLost();
      }

      // both devices sync until nothing moves
      for (let round = 0; round < 3; round++)
        for (const n of [0, 1]) {
          await use(n);
          await sync();
        }
      await nothingLost();
      const at = await where();
      for (const id of sessionGone) {
        const msg = `${log.join(', ')}: session ${id} was deleted`;
        expect(liveFiles('progress', id), msg).toEqual([]);
        expect(at.rows, msg).not.toContain(id);
      }
      for (const id of recordingGone) {
        const msg = `${log.join(', ')}: recording ${id} was deleted`;
        expect(liveFiles('recording', id), msg).toEqual([]);
        expect(at.audio, msg).not.toContain(id);
      }
    },
    60_000,
  );
});
