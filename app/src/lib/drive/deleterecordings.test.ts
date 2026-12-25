// Settings, Delete, "Recordings on this device": only this browser's copies go. What Drive holds stays in Drive, stays
// linked to its item, can be fetched again, and is not downloaded again by a sync. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeGoogle } from '../../../e2e/support/fakeGoogle';
import { blobId } from '../destinationBase';
import { driveDestination, signIn, syncNow } from './destination';
import { resetGis, dropToken } from './gis';
import { setSleep } from './api';
import { clearDriveState, loadDriveState, updateDriveState } from './state';
import { driveUi, refreshDriveUi } from './store.svelte';
import { installFetch, installGis, uninstallGis } from './testsupport';
import { updateSettings, reloadSettings } from '../settingsStore.svelte';
import {
  db,
  deleteAllAudio,
  listRecordingOnly,
  listSessions,
  loadAudio,
  resetDb,
} from '../storage';
import { mkSession } from '../testkit';

const enc = new TextEncoder();
const META = { rate: 16000, samples: 800, bytes: 1600 };
const pcm = () => Int16Array.from({ length: 800 }, (_, i) => i - 400);

let g: FakeGoogle;

const idle = () => vi.waitFor(() => expect(driveUi.busy).toBe(false));

/// An empty browser (the Drive keeps what it has).
async function freshBrowser() {
  resetDb();
  const d = await db();
  await d.clear('sessions');
  await d.clear('audio');
  await d.clear('marks');
  clearDriveState();
  dropToken();
}
/// Everything this browser holds, to come back to it as "the first device".
async function snapshot() {
  const d = await db();
  return {
    rows: await d.getAll('sessions'),
    audio: await d.getAll('audio'),
    state: { ...localStorage },
  };
}
async function restore(s: Awaited<ReturnType<typeof snapshot>>) {
  await freshBrowser();
  const d = await db();
  for (const r of s.rows) await d.put('sessions', r);
  for (const a of s.audio) await d.put('audio', a);
  for (const [k, v] of Object.entries(s.state)) localStorage.setItem(k, v);
}

/// A take with its recording, saved while signed out.
async function save(id: string, alone = false) {
  await driveDestination.put(
    blobId('recording', id),
    new Uint8Array(pcm().buffer),
    { kind: 'recording', id },
  );
  const full = mkSession(id, '2026-01-01T00:00:00Z');
  const { createdAt, source, fileName, device, appVersion } = full;
  const row = alone
    ? {
        ...{ id, createdAt, source, fileName, device, appVersion },
        recordingOnly: true,
        durationS: 0.05,
      }
    : full;
  await driveDestination.put(
    blobId('progress', id),
    enc.encode(JSON.stringify({ ...row, audio: META })),
    { kind: 'progress', id },
  );
}
const sync = async (interactive = false) => {
  await idle();
  expect(await syncNow({ interactive })).toBe('done');
};
const row = async (id: string) => (await db()).get('sessions', id);
const blobs = async () => (await db()).getAllKeys('audio');
const inDrive = (id: string) =>
  g.drive('A').props('recording', id)?.appProperties;
const alive = (id: string) => {
  expect(inDrive(id)).toBeDefined();
  expect(inDrive(id)!.deleted).toBeUndefined();
};
/// Linked, not downloaded, and there when asked for.
async function keptInDriveOnly(id: string) {
  alive(id);
  expect((await row(id))?.audio).toEqual(META);
  expect(await blobs()).toEqual([]);
  expect((await loadAudio(id))?.pcm.length).toBe(800);
  expect(await blobs()).toEqual([]); // playing does not store it either
}

beforeEach(async () => {
  localStorage.clear();
  reloadSettings();
  updateSettings({
    keepRecordings: true,
    keepProgress: true,
    destinationId: 'drive',
  });
  await freshBrowser();
  g = new FakeGoogle();
  installFetch(g);
  installGis();
  setSleep(async () => {});
  resetGis();
  await refreshDriveUi();
});
afterEach(async () => {
  await idle();
  uninstallGis();
  vi.restoreAllMocks();
});

describe('Delete recordings on this device, with Drive', () => {
  it('leaves a recording that is only in Drive alone, with results and without', async () => {
    await save('s1');
    await save('r1', true);
    await sync(true);
    expect(await blobs()).toEqual([]); // moved there
    expect(await deleteAllAudio()).toBe(0);
    await sync();
    await sync();
    await keptInDriveOnly('s1');
    await keptInDriveOnly('r1');
    expect((await listSessions()).map((s) => s.id)).toEqual(['s1']);
    expect((await listRecordingOnly()).map((s) => s.id)).toEqual(['r1']);
  });

  it('removes the copy here of a recording that is on both sides, and keeps the link', async () => {
    await save('s1');
    await save('r1', true);
    await sync(true);
    const d = await db();
    for (const id of ['s1', 'r1'])
      await d.put('audio', { id, rate: 16000, pcm: pcm() });
    expect(await deleteAllAudio()).toBe(2);
    await sync();
    await keptInDriveOnly('s1');
    await keptInDriveOnly('r1');
  });

  it('on a second device takes nothing from Drive or from the first', async () => {
    await save('s1');
    await save('r1', true);
    await sync(true);
    const first = await snapshot();
    await freshBrowser();
    await signIn();
    await sync();
    expect(await blobs()).toEqual([]);
    expect(await deleteAllAudio()).toBe(0);
    await sync();
    await keptInDriveOnly('s1');
    await keptInDriveOnly('r1');
    await restore(first);
    await signIn();
    await sync();
    await keptInDriveOnly('s1');
    await keptInDriveOnly('r1');
  });

  it('forgets a recording that was never uploaded', async () => {
    await save('s1');
    updateSettings({ keepRecordings: false });
    // saved by the plain path, not chosen with Move: it waits
    await sync(true);
    expect(await blobs()).toEqual(['s1']);
    expect(await deleteAllAudio()).toBe(1);
    await sync();
    expect((await row('s1'))?.audio).toBeUndefined();
    expect(inDrive('s1')).toBeUndefined();
    expect(loadDriveState().items['recording/s1']).toBeUndefined();
  });

  /// As after an upload whose answer was lost: the id is known, the revision is not.
  it('gets the link back when an upload that was never confirmed got through', async () => {
    await save('s1');
    await sync(true);
    await (await db()).put('audio', { id: 's1', rate: 16000, pcm: pcm() });
    updateDriveState((s) => {
      s.items['recording/s1'].rev = 0;
    });
    expect(await deleteAllAudio()).toBe(1);
    await sync();
    await keptInDriveOnly('s1');
    expect(loadDriveState().items['recording/s1'].rev).toBe(1);
  });
});
