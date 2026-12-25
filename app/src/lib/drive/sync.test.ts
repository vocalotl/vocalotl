// The Drive module against the fake Google: sign-in, upload, pull, recordings, retries, failures. What deletes do is in
// `deletes.test.ts`. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeGoogle } from '../../../e2e/support/fakeGoogle';
import { blobId } from '../destinationBase';
import {
  driveDestination,
  signIn,
  signOut,
  syncNow,
  deleteEverything,
  dismissConflicts,
  moveAllToDrive,
  deleteRemoteRecordings,
  remoteItems,
} from './destination';
import { resetGis, hasToken, dropToken } from './gis';
import { setSleep, backoffMs } from './api';
import {
  clearDriveState,
  fingerprint,
  loadDriveState,
  updateDriveState,
} from './state';
import { driveUi, refreshDriveUi, syncView } from './store.svelte';
import { enroll, pendingCount } from './sync';
import {
  installFetch,
  installGis,
  uninstallGis,
  type FakeGis,
} from './testsupport';
import { updateSettings, reloadSettings } from '../settingsStore.svelte';
import {
  countDamaged,
  db,
  deleteAudio,
  deleteSession,
  listSessions,
  loadAudio,
  memoryAudio,
  resetDb,
  saveSession,
} from '../storage';
import { mkSession } from '../testkit';
import { loadGoal, newGoal, parseGoal, saveGoal, setAim } from '../goal';
import { goalState, reloadGoal, setGoal } from '../goalStore.svelte';

const enc = new TextEncoder();
const dec = new TextDecoder();
const pcmBytes = (n = 800) =>
  new Uint8Array(Int16Array.from({ length: n }, (_, i) => i - 400).buffer);
const progBytes = (id: string, iso = '2026-01-01T00:00:00Z', audio = false) =>
  enc.encode(
    JSON.stringify({
      ...mkSession(id, iso),
      ...(audio ? { audio: { rate: 16000, samples: 800, bytes: 1600 } } : {}),
    }),
  );

let g: FakeGoogle;
let gis: FakeGis;
let sleeps: number[];

async function wipeLocal() {
  resetDb();
  const d = await db();
  await d.clear('sessions');
  await d.clear('audio');
  await d.clear('gone');
}
/// Save an item while signed out: it waits on this device (the sync starts at the next sign-in).
async function queue(id: string, o: { audio?: boolean; iso?: string } = {}) {
  const iso = o.iso ?? '2026-01-01T00:00:00Z';
  const row = {
    ...mkSession(id, iso),
    ...(o.audio ? { audio: { rate: 16000, samples: 800, bytes: 1600 } } : {}),
  };
  if (o.audio) {
    await driveDestination.put(blobId('recording', id), pcmBytes(), {
      kind: 'recording',
      id,
    });
  }
  await driveDestination.put(
    blobId('progress', id),
    enc.encode(JSON.stringify(row)),
    { kind: 'progress', id },
  );
}
async function settle() {
  await vi.waitFor(() => expect(driveUi.busy).toBe(false));
}

beforeEach(async () => {
  localStorage.clear();
  reloadSettings();
  updateSettings({
    keepRecordings: true,
    keepProgress: true,
    destinationId: 'drive',
  });
  await wipeLocal();
  g = new FakeGoogle();
  installFetch(g);
  gis = installGis();
  sleeps = [];
  setSleep(async (ms) => void sleeps.push(ms));
  resetGis();
  await refreshDriveUi();
});
afterEach(() => {
  uninstallGis();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sign-in', () => {
  it('asks for the account chooser the first time and keeps only the drive.appdata scope; the token stays in memory', async () => {
    await signIn();
    expect(hasToken()).toBe(true);
    expect(gis.requests).toEqual([
      expect.objectContaining({
        prompt: 'select_account',
        scope: 'https://www.googleapis.com/auth/drive.appdata',
        include_granted_scopes: false,
      }),
    ]);
    expect(loadDriveState().linked).toBe(true);
    // a later sign-in is quiet
    dropToken();
    await signIn();
    expect(gis.requests[1].prompt).toBe('');
  });

  it('never writes the token anywhere it could be read later', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (m) => vi.spyOn(console, m),
    );
    await signIn();
    updateSettings({ keepRecordings: true });
    await driveDestination.put(blobId('progress', 's1'), progBytes('s1'), {
      kind: 'progress',
      id: 's1',
    });
    await settle();
    await syncNow();
    const token = 'tok:A:1';
    expect(hasToken()).toBe(true);
    const dump = (s: Storage) => Object.keys(s).map((k) => k + s.getItem(k));
    expect(dump(localStorage).join()).not.toContain(token);
    expect(dump(sessionStorage).join()).not.toContain(token);
    expect(location.href).not.toContain(token);
    expect(JSON.stringify(await (await db()).getAll('sessions'))).not.toContain(
      token,
    );
    expect(JSON.stringify(spies.flatMap((s) => s.mock.calls))).not.toContain(
      token,
    );
    expect(JSON.stringify(loadDriveState())).not.toContain(token);
  });

  it('gives up on a closing request that hangs, and nothing is deleted', async () => {
    await queue('s1');
    await signIn();
    expect(await syncNow()).toBe('done');
    const answers = globalThis.fetch;
    let gaveUp = 0;
    let end = () => {};
    globalThis.fetch = ((url: string, init: RequestInit) =>
      String(init.body).includes('"closing"')
        ? new Promise((_, fail) => {
            end = () => fail(new DOMException('aborted', 'AbortError'));
            init.signal!.addEventListener('abort', () => {
              gaveUp++;
              end();
            });
          })
        : answers(url, init)) as typeof fetch;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const said = deleteEverything().catch((e: Error) => e.message);
    for (let n = 0; n < 20 && !gaveUp; n++)
      await vi.advanceTimersByTimeAsync(3_000);
    vi.useRealTimers();
    end();
    expect(gaveUp).toBe(1);
    expect(await said).toBe('Google Drive did not answer.');
    expect(await listSessions()).toHaveLength(1);
    expect(Object.keys(loadDriveState().wiping!)).toHaveLength(1);
  });

  it('drops the token when it expires, on a 401, on sign-out and on pagehide', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    gis.expiresIn = 120;
    const p = signIn();
    await vi.advanceTimersByTimeAsync(10);
    await p;
    expect(hasToken()).toBe(true);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(hasToken()).toBe(true);
    await vi.advanceTimersByTimeAsync(2_000); // 60 s before expiry
    expect(hasToken()).toBe(false);
    vi.useRealTimers();

    gis.expiresIn = 3599;
    await signIn();
    expect(await syncNow()).toBe('done');
    g.expireTokens();
    expect(await syncNow()).toBe('needs-sign-in');
    expect(hasToken()).toBe(false);
    expect(syncView().key).toBe('reconnect');

    await signIn();
    expect(hasToken()).toBe(true);
    window.dispatchEvent(new Event('pagehide'));
    expect(hasToken()).toBe(false);

    await signIn();
    await signOut();
    expect(hasToken()).toBe(false);
    expect(gis.revoked.length).toBe(1);
    expect(loadDriveState()).toMatchObject({ linked: false, signedOut: true });
  });

  it('a sign-out that Google is slow to answer does not undo the sign-in after it', async () => {
    await signIn();
    let answer = () => {};
    const { oauth2 } = (
      globalThis as unknown as {
        google: { accounts: { oauth2: { revoke: unknown } } };
      }
    ).google.accounts;
    oauth2.revoke = (_: string, done: () => void) => {
      answer = done;
    };
    const out = signOut();
    await signIn();
    answer();
    await out;
    expect(hasToken()).toBe(true);
    expect(loadDriveState()).toMatchObject({ linked: true, signedOut: false });
  });

  it('is not connected when the Drive permission was unticked', async () => {
    gis.noScope = true;
    await expect(signIn()).rejects.toMatchObject({ kind: 'scope' });
    expect(hasToken()).toBe(false);
    expect(driveDestination.status().state).toBe('needs-reconnect');
  });

  it('maps each way the popup can fail to its own state', async () => {
    gis.popup = 'blocked';
    await expect(signIn()).rejects.toMatchObject({
      kind: 'popup-blocked',
      message: expect.stringMatching(/pop-ups/),
    });
    gis.popup = 'closed';
    await expect(signIn()).rejects.toMatchObject({ kind: 'popup-closed' });
    gis.popup = 'denied';
    await expect(signIn()).rejects.toMatchObject({ kind: 'denied' });
    expect(hasToken()).toBe(false);
    expect(await syncNow({ interactive: true })).toBe('failed'); // denied is a failure with a message
    expect(syncView()).toMatchObject({
      key: 'reconnect',
      detail: expect.stringContaining('did not sign you in'),
    });
  });
});

describe('the Drive destination (contract)', () => {
  it('puts, gets, lists and deletes progress and recordings', async () => {
    await signIn();
    const d = driveDestination;
    await queue('s1', { audio: true });
    await settle();
    await syncNow();
    expect(JSON.parse(dec.decode(await d.get('progress/s1'))).id).toBe('s1');
    expect(
      new Int16Array((await d.get('recording/s1')).slice().buffer)[0],
    ).toBe(-400);
    expect((await d.list()).map((m) => `${m.kind}/${m.id}`).sort()).toEqual([
      'progress/s1',
      'recording/s1',
    ]);
    await d.delete('recording/s1');
    await d.delete('progress/s1');
    await settle();
    await syncNow();
    expect(await d.list()).toEqual([]);
    expect(g.drive('A').count('mark')).toBeGreaterThan(0); // for the other devices
    expect(g.drive('A').count('progress')).toBe(0);
  });

  it('fails on a bad id, a mismatched id, and a missing item', async () => {
    await signIn();
    await expect(
      driveDestination.put('progress/../x', new Uint8Array(1), {
        kind: 'progress',
        id: '../x',
      }),
    ).rejects.toThrow();
    await expect(
      driveDestination.put('recording/a', new Uint8Array(2), {
        kind: 'recording',
        id: 'b',
      }),
    ).rejects.toThrow();
    await expect(driveDestination.get('progress/nope')).rejects.toBeTruthy();
    await expect(driveDestination.get('weird/x')).rejects.toThrow();
  });

  it('is cloud kind, needs a connection, and reports its status', async () => {
    expect(driveDestination).toMatchObject({
      id: 'drive',
      displayName: 'Google Drive',
      kind: 'cloud',
      needsConnection: true,
    });
    expect(driveDestination.status()).toEqual({ state: 'needs-reconnect' });
    await signIn();
    expect(driveDestination.status()).toEqual({ state: 'connected' });
  });
});

describe('sync', () => {
  it('keeps data on this device until sign-in, then uploads it, and moves the recording to Drive', async () => {
    await queue('s1', { audio: true });
    expect(g.log).toEqual([]); // nothing left the device
    expect(driveUi.pending).toBe(2);
    expect(syncView().key).toBe('reconnect');
    expect(await syncNow({ interactive: true })).toBe('done');
    expect(g.drive('A').count('progress')).toBe(1);
    expect(g.drive('A').count('recording')).toBe(1);
    expect(g.drive('A').count('store')).toBe(1);
    // the one copy of the recording is in Drive: the local blob is gone, the player fetches it
    expect(await (await db()).get('audio', 's1')).toBeUndefined();
    const a = await loadAudio('s1');
    expect(a?.pcm.length).toBe(800);
    expect(a?.pcm[0]).toBe(-400);
    expect(driveUi.pending).toBe(0);
    expect(syncView().key).toBe('ok');
  });

  it('uploads a recording only with the opt-in (Keep recordings); a Move is an explicit opt-in', async () => {
    updateSettings({ keepRecordings: false });
    await saveSession({
      ...mkSession('s1', '2026-01-01T00:00:00Z'),
      audio: { rate: 16000, samples: 800, bytes: 1600 },
    });
    await (
      await db()
    ).put('audio', { id: 's1', rate: 16000, pcm: new Int16Array(800) });
    await queue('s1', { audio: true });
    await syncNow({ interactive: true });
    expect(g.drive('A').count('progress')).toBe(1);
    expect(g.drive('A').count('recording')).toBe(0);
    expect(await (await db()).get('audio', 's1')).toBeTruthy(); // still here, and not counted as waiting: it may not upload
    expect(driveUi.pending).toBe(0);
    expect(await moveAllToDrive()).toBe('done');
    expect(g.drive('A').count('recording')).toBe(1);
  });

  it("a second device gets the first one's items, and what it deletes goes from Drive", async () => {
    await queue('s1');
    await syncNow({ interactive: true });
    expect(g.drive('A').files.size).toBe(2); // store + session
    // device 2: an empty browser, same account
    await wipeLocal();
    clearDriveState();
    dropToken();
    await signIn();
    expect(await syncNow()).toBe('done');
    expect((await listSessions()).map((s) => s.id)).toEqual(['s1']);
    await driveDestination.delete('progress/s1');
    await settle();
    await syncNow();
    expect(g.drive('A').count('progress')).toBe(0);
    expect(await listSessions()).toEqual([]);
  });

  it('never deletes local data because a Drive file is missing', async () => {
    await queue('s1');
    await syncNow({ interactive: true });
    const { files } = g.drive('A');
    files.delete(g.drive('A').props('progress', 's1')!.id);
    await syncNow();
    expect((await listSessions()).length).toBe(1);
    // the hidden folder was deleted in Google's own settings: that looks like another account, and nothing moves
    files.clear();
    expect(await syncNow()).toBe('failed');
    expect(files.size).toBe(0);
    expect((await listSessions()).length).toBe(1);
  });

  it('deleting only the recording removes it from Drive and keeps the session', async () => {
    await queue('s1', { audio: true });
    await syncNow({ interactive: true });
    await deleteAudio('s1'); // deletes the (already moved) recording: clears the session's recording
    await refreshDriveUi();
    await settle();
    expect(g.drive('A').count('recording')).toBe(0);
    expect(g.drive('A').count('progress')).toBe(1);
    expect((await listSessions())[0].audio).toBeUndefined();
  });

  it('a retry after a lost answer reuses the file id: one file, no duplicate (409 treated as success)', async () => {
    await queue('s1');
    // the first upload of the session reaches Drive but its answer is lost
    g.fail({
      when: (r) =>
        r.method === 'POST' &&
        r.url.includes('uploadType=multipart') &&
        g.drive('A').count('store') > 0,
      status: -1,
    });
    expect(await syncNow({ interactive: true })).toBe('failed');
    expect(g.drive('A').count('progress')).toBe(1); // it did arrive
    expect(await syncNow()).toBe('done');
    expect(g.drive('A').count('progress')).toBe(1);
    expect(g.drive('A').count('store')).toBe(1);
    expect(driveUi.pending).toBe(0);
  });

  it('retries rate limits with growing waits, then gives up with a message', async () => {
    await queue('s1');
    g.fail({
      when: 'GET https://www.googleapis.com/drive/v3/files?',
      status: 429,
      times: Infinity,
    });
    expect(await syncNow({ interactive: true })).toBe('failed');
    expect(sleeps.length).toBe(4);
    expect(sleeps[1]).toBeGreaterThan(sleeps[0]);
    expect(sleeps[3]).toBeGreaterThan(sleeps[2]);
    expect(syncView()).toMatchObject({
      key: 'failed',
      detail: expect.stringContaining('Google is busy'),
    });
    expect(backoffMs(10, 0)).toBe(32000);
    g.faults = [];
    g.fail({
      status: 403,
      reason: 'userRateLimitExceeded',
      times: 2,
      when: 'files?',
    });
    expect(await syncNow()).toBe('done');
  });

  it('says "Your Google storage is full" on a storage quota error and keeps everything here', async () => {
    await queue('s1');
    g.fail({
      when: (r) => r.method === 'POST' && g.drive('A').count('store') > 0,
      status: 403,
      reason: 'storageQuotaExceeded',
      times: Infinity,
    });
    expect(await syncNow({ interactive: true })).toBe('failed');
    expect(syncView().detail).toContain('Your Google storage is full.');
    expect((await listSessions()).length).toBe(1);
    expect(driveUi.pending).toBe(1);
  });

  it('keeps the local recording when the copy read back differs', async () => {
    await queue('s1', { audio: true });
    await (
      await db()
    ).put('audio', { id: 's1', rate: 16000, pcm: new Int16Array(800) });
    const d = g.drive('A');
    const orig = d.handle.bind(d);
    d.handle = (r) => {
      if (r.url.includes('alt=media') && d.props('recording', 's1'))
        d.corruptNextDownload = true;
      return orig(r);
    };
    expect(await syncNow({ interactive: true })).toBe('failed');
    expect(syncView().detail).toContain('did not match');
    expect(await (await db()).get('audio', 's1')).toBeTruthy();
    expect(d.count('recording')).toBe(0); // the bad copy was removed
  });

  it('uses a resumable upload above 5 MB', async () => {
    await queue('s1');
    await driveDestination.put(
      blobId('recording', 's1'),
      new Uint8Array(6_000_000),
      { kind: 'recording', id: 's1' },
    );
    await (
      await db()
    ).put('audio', { id: 's1', rate: 16000, pcm: new Int16Array(3_000_000) });
    expect(await syncNow({ interactive: true })).toBe('done');
    expect(g.drive('A').resumable).toBe(1);
    expect(g.drive('A').props('recording', 's1')!.bytes.length).toBe(6_000_000);
  });

  it('blocks on a different Google account until the person signed out and chose it', async () => {
    await queue('s1');
    await syncNow({ interactive: true });
    expect(g.drive('A').count('progress')).toBe(1);
    // another account answers without a sign-out in between; it has its own Vocalotl folder
    g.drive('B').files.set('b1', {
      id: 'b1',
      name: 'store.json',
      appProperties: { v: '3', kind: 'store' },
      bytes: enc.encode('{}'),
    });
    dropToken();
    gis.account = 'B';
    await signIn();
    await queue('s2', { iso: '2026-01-02T00:00:00Z' });
    await settle();
    expect(await syncNow()).toBe('failed');
    expect(syncView().detail).toContain('different Google account');
    expect(g.drive('B').count('progress')).toBe(0); // nothing was uploaded
    // sign out, choose B on purpose: it is adopted and everything uploads there
    await signOut();
    await signIn();
    expect(await syncNow()).toBe('done');
    // nothing here was chosen for this account yet
    expect(g.drive('B').count('progress')).toBe(0);
    await moveAllToDrive();
    expect(g.drive('B').count('progress')).toBe(2);
  });

  it('does not sync a damaged item from Drive, and carries on with the rest', async () => {
    await queue('s1');
    await syncNow({ interactive: true });
    const d = g.drive('A');
    d.files.set('bad', {
      id: 'bad',
      name: 'x',
      appProperties: { kind: 'progress', id: 'bad1', v: '3' },
      bytes: enc.encode('{"id":"bad1","createdAt":"x"}'),
    });
    d.files.set('evil', {
      id: 'evil',
      name: 'x',
      appProperties: { kind: 'progress', id: '../etc', v: '3' },
      bytes: enc.encode('{}'),
    });
    expect(await syncNow()).toBe('done');
    expect((await listSessions()).map((s) => s.id)).toEqual(['s1']);
  });

  it('is offline when the network is gone, and resumes when it is back', async () => {
    await queue('s1');
    await signIn();
    await settle();
    g.log.length = 0;
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await refreshDriveUi();
    expect(syncView().key).toBe('offline');
    expect(driveDestination.status()).toEqual({ state: 'offline' });
    expect(await syncNow()).toBe('failed');
    expect(g.log).toEqual([]);
    online.mockReturnValue(true);
    await refreshDriveUi();
    expect(await syncNow()).toBe('done');
    expect(g.drive('A').count('progress')).toBe(1);
  });
});

describe('view, delete and reset', () => {
  it('lists what Drive holds, and deletes all recordings in Drive without touching sessions', async () => {
    await queue('s1', { audio: true });
    await syncNow({ interactive: true });
    expect((await remoteItems()).map((i) => i.kind).sort()).toEqual([
      'progress',
      'recording',
    ]);
    expect(await deleteRemoteRecordings()).toBe(1);
    expect((await remoteItems()).map((i) => i.kind)).toEqual(['progress']);
    expect((await listSessions())[0].audio).toBeUndefined();
    await syncNow();
    expect(g.drive('A').count('progress')).toBe(1);
  });

  it('delete everything: one failed delete means no revoke; success empties Drive, then revokes, then forgets the link', async () => {
    await queue('s1');
    await syncNow({ interactive: true });
    g.drive('A').files.set('old', {
      id: 'old',
      name: 'from an earlier version',
      appProperties: {},
      bytes: enc.encode('{}'),
    });
    g.fail({ when: 'DELETE', status: 403, times: Infinity });
    expect(await deleteEverything()).toMatchObject({
      sessions: 1,
      left: expect.any(String),
    });
    expect(gis.revoked).toEqual([]);
    expect(loadDriveState().linked).toBe(true);
    expect(hasToken()).toBe(true);
    g.faults = [];
    expect(await deleteEverything()).toEqual({ sessions: 0 });
    expect(g.drive('A').files.size).toBe(0);
    expect(gis.revoked.length).toBe(1);
    expect(loadDriveState()).toMatchObject({ linked: false, items: {} });
    expect(hasToken()).toBe(false);
  });

  const damage = async (id: string) => {
    const row = (await (await db()).get('sessions', id)) as ReturnType<
      typeof mkSession
    >;
    delete (row.result as Partial<typeof row.result>).quality;
    await saveSession(row);
  };
  const stored = async () => (await (await db()).getAllKeys('sessions')).sort();
  const inDrive = (id: string) =>
    dec.decode(g.drive('A').props('progress', id)!.bytes);

  it('a damaged row never overwrites the good copy in Drive: the copy repairs it', async () => {
    await queue('s1');
    await syncNow({ interactive: true });
    const copy = inDrive('s1');
    await damage('s1');
    expect(await countDamaged()).toBe(1);
    await syncNow();
    expect(inDrive('s1')).toBe(copy);
    expect(await countDamaged()).toBe(0);
    expect((await listSessions()).map((s) => s.id)).toEqual(['s1']);
  });

  it('a damaged row is not enrolled, uploaded or counted as waiting, nor is its recording', async () => {
    await saveSession({
      ...mkSession('bad', '2026-01-02T00:00:00Z'),
      audio: { rate: 16000, samples: 800, bytes: 1600 },
    });
    await (
      await db()
    ).put('audio', { id: 'bad', rate: 16000, pcm: new Int16Array(800) });
    await damage('bad');
    await queue('good');
    await signIn();
    await moveAllToDrive();
    expect(g.drive('A').count('progress')).toBe(1);
    expect(g.drive('A').count('recording')).toBe(0);
    // also when it was on the list before it was damaged
    enroll('progress', 'bad');
    enroll('recording', 'bad', true);
    await syncNow();
    expect(g.drive('A').count('progress')).toBe(1);
    expect(g.drive('A').count('recording')).toBe(0);
    expect(await pendingCount(true)).toBe(0);
    await deleteEverything();
    await signIn();
    await syncNow();
    expect(await stored()).toEqual([]);
  });

  it('a damaged copy already in Drive is taken by no device, also after a Delete everything that leaves it there', async () => {
    await queue('s1');
    await syncNow({ interactive: true });
    const row = JSON.parse(inDrive('s1'));
    delete row.result.quality; // as an earlier version would have uploaded it
    g.drive('A').props('progress', 's1')!.bytes = enc.encode(
      JSON.stringify(row),
    );
    await wipeLocal();
    clearDriveState();
    await signIn();
    await syncNow();
    expect(await stored()).toEqual([]);
    g.fail({ when: 'DELETE', status: 403, times: Infinity });
    expect((await deleteEverything()).left).toBeTruthy();
    g.faults = [];
    await syncNow({ interactive: true });
    expect(await stored()).toEqual([]);
  });

  it('refuses to start the Drive part offline', async () => {
    await signIn();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(deleteEverything()).rejects.toMatchObject({ kind: 'offline' });
    expect(g.log).toEqual([]);
  });
});

describe('pending count', () => {
  it('counts new and deleted items, and nothing once synced', async () => {
    await queue('s1');
    expect(await pendingCount(true)).toBe(1);
    await syncNow({ interactive: true });
    expect(await pendingCount(true)).toBe(0);
    dropToken();
    await deleteSession('s1');
    expect(await pendingCount(true)).toBe(1);
    await syncNow({ interactive: true });
    expect(await pendingCount(true)).toBe(0);
  });
});

describe('the goal', () => {
  const put = (goal = setAim(newGoal('custom'), 'f0', 'raise')) => {
    saveGoal(goal);
    reloadGoal();
    return goal;
  };
  const files = () =>
    [...g.drive('A').files.values()].filter(
      (f) => f.appProperties?.kind === 'goal',
    );

  it('goes to Drive with the first sync, and a second device gets it', async () => {
    const goal = put();
    await syncNow({ interactive: true });
    expect(files()).toHaveLength(1);
    expect(dec.decode(files()[0].bytes)).toContain(goal.id);
    // device 2: nothing here yet
    localStorage.removeItem('vocalotl-goal');
    reloadGoal();
    clearDriveState();
    dropToken();
    await signIn();
    expect(await syncNow()).toBe('done');
    expect(loadGoal()?.id).toBe(goal.id);
    expect(goalState.goal?.id).toBe(goal.id);
  });

  /// The goal as another device changed it, in Drive.
  const change = (goal: ReturnType<typeof put>, bytes?: string) => {
    const f = files()[0];
    const text = bytes ?? JSON.stringify(parseGoal(goal));
    f.bytes = enc.encode(text);
    f.appProperties = {
      ...f.appProperties,
      n: String(goal.n ?? 0),
      hash: fingerprint(text),
    };
  };
  const edit = async (patch: Partial<ReturnType<typeof put>>) => {
    setGoal({ ...loadGoal()!, ...patch });
    await settle();
  };

  it('an edit here goes to the same file', async () => {
    put();
    await syncNow({ interactive: true });
    dropToken();
    await edit({ name: 'Edited' });
    expect(await pendingCount(true)).toBe(1);
    await syncNow({ interactive: true });
    expect(files()).toHaveLength(1);
    expect(dec.decode(files()[0].bytes)).toContain('Edited');
    expect(await pendingCount(true)).toBe(0);
    expect(loadDriveState().lastConflicts).toBe(0);
  });

  it('removing the goal removes it from Drive and leaves a mark for the other devices', async () => {
    const { id } = put();
    await syncNow({ interactive: true });
    setGoal(null);
    await settle();
    expect(files()).toEqual([]);
    expect(
      [...g.drive('A').files.values()].map((f) => f.appProperties),
    ).toContainEqual({
      v: '3',
      kind: 'mark',
      of: 'goal',
      id,
      why: 'deleted',
      in: g.drive('A').storeId(),
    });
    expect(loadDriveState().items).toEqual({});
  });

  it('one changed on another device replaces an unchanged one here', async () => {
    const mine = put();
    await syncNow({ interactive: true });
    change({ ...mine, name: 'From elsewhere', n: 1 });
    await syncNow();
    expect(loadGoal()?.name).toBe('From elsewhere');
    expect(loadDriveState().lastConflicts).toBe(0);
  });

  it('when both changed, the one in Drive stays, and the notice stays until it is read', async () => {
    const mine = put();
    await syncNow({ interactive: true });
    dropToken();
    await edit({ name: 'Here' });
    await edit({ name: 'Here again' });
    change({ ...mine, name: 'There', n: 1 });
    await syncNow({ interactive: true });
    expect(dec.decode(files()[0].bytes)).toContain('There');
    expect(loadGoal()?.name).toBe('There');
    await syncNow();
    expect(driveUi.conflicts).toBe(1);
    await edit({ name: 'Here, after that' });
    expect(dec.decode(files()[0].bytes)).toContain('Here, after that');
    await dismissConflicts();
    await syncNow();
    expect(driveUi.conflicts).toBe(0);
  });

  it('an unreadable goal on Drive never replaces the one here, and a readable one is not removed for it', async () => {
    const mine = put();
    await syncNow({ interactive: true });
    change({ ...mine, n: 5 }, 'not json');
    await syncNow();
    expect(loadGoal()?.name).toBe(mine.name);
    // on a device with another goal, that one goes up beside it
    clearDriveState();
    localStorage.removeItem('vocalotl-goal');
    reloadGoal();
    const other = put();
    await syncNow({ interactive: true });
    expect(loadGoal()?.id).toBe(other.id);
    expect(
      files()
        .map((f) => f.appProperties.id)
        .sort(),
    ).toEqual([mine.id, other.id].sort());
  });

  it('is not listed among the items you can view or delete one by one', async () => {
    put();
    await syncNow({ interactive: true });
    expect(
      (await driveDestination.list()).some((x) => x.id.includes('goal')),
    ).toBe(false);
  });
});
