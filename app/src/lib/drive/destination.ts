// Google Drive as a storage destination (docs/design/storage-architecture.md; security: docs/design/drive-security-review.md).
//
// The working copy of sessions stays in this browser (every screen reads it); Drive holds the synced copy. Recordings
// move: after a verified upload the local copy is removed and the recording is fetched from Drive when played.
// Nothing leaves this device until the person has signed in, and nothing is uploaded or deleted in Drive except as an
// effect of their own actions (a save, Sync now, Move, Delete).
import {
  browserDestination,
  parseBlobId,
  type BlobMeta,
  type DestinationStatus,
  type StorageDestination,
} from '../destinationBase';
import {
  db,
  onDelete,
  recordingOf,
  setRemoteAudio,
  type AudioRecord,
} from '../storage';
import { storageSettings } from '../settingsStore.svelte';
import { DriveError, isDriveError } from './errors';
import { connect, type Drive } from './api';
import { hasToken, loadGis, requestToken, signInNow } from './gis';
import { loadDriveState, updateDriveState } from './state';
import { driveUi, refreshDriveUi } from './store.svelte';
import {
  chooseAll,
  allInDrive,
  chooseGoal,
  clearHere,
  dropWipe,
  enroll,
  fetchRemote,
  listRemoteItems,
  recordingOnlyInDrive,
  recordingPlaces,
  runSync,
  takeOut,
  wipe,
} from './sync';
import { confirmNow, deleteAllVocalotlData } from '../reset';
import { onGoalChange } from '../goalStore.svelte';
import { ID_RE } from './validate';

const framed = () => {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
};

/// Sign in with Google. Call from a click handler. The first sign-in, and the first one after a sign-out, shows the
/// account chooser; later ones reconnect quietly.
export async function signIn(): Promise<void> {
  if (framed())
    throw new DriveError('framed', 'Open Vocalotl in its own tab to sign in.');
  const st = loadDriveState();
  await requestToken(!st.linked || st.signedOut ? 'select_account' : '');
  updateDriveState((s) => {
    s.allowSwitch = s.allowSwitch || s.signedOut;
    s.linked = true;
    s.signedOut = false;
    delete s.lastError;
  });
  await refreshDriveUi();
}

export type SyncOutcome = 'done' | 'needs-sign-in' | 'failed' | 'busy';

let inflight: Promise<unknown> | null = null;
let again = false;

/// Sync now. `interactive`: the call comes from a click, so a missing token may be requested. A sync that is already
/// running finishes first (this one then starts, so changes made before the call are included). Errors are recorded in
/// the state the Settings row shows; this never throws.
export async function syncNow(opts: {
  interactive?: boolean;
  /// The person chose Move: done only when Drive has everything.
  move?: boolean;
  /// The sign-in of the click, where there was one.
  drive?: Drive;
} = {}): Promise<SyncOutcome> {
  while (inflight) await inflight.catch(() => {});
  const run = syncOnce(opts);
  inflight = run;
  try {
    return await run;
  } finally {
    inflight = null;
    if (again) {
      again = false;
      void autoSync();
    }
  }
}

/// A "Delete everything" that Drive has heard of and that could not empty this browser: go on with it before anything else.
export async function resumeHere() {
  if (loadDriveState().wiping) clearAudioCache();
  await clearHere();
}

async function syncOnce(opts: {
  interactive?: boolean;
  move?: boolean;
  drive?: Drive;
}): Promise<SyncOutcome> {
  driveUi.busy = true;
  let { drive } = opts;
  try {
    await resumeHere();
    if (!drive && !hasToken()) {
      if (!opts.interactive) return 'needs-sign-in';
      await signIn();
    }
    drive ??= connect();
    if (!navigator.onLine) throw new DriveError('offline', 'You are offline.');
    await runSync(drive, {
      allowAudio: storageSettings.keepRecordings,
      move: opts.move,
    });
    if (opts.move && !(await allInDrive(drive).catch(() => false)))
      return 'failed';
    return 'done';
  } catch (e) {
    const err = isDriveError(e)
      ? e
      : new DriveError('other', 'Sync stopped. Try again.');
    // a closed popup and an expired token are not failures: the row says "Sign in again"
    if (err.kind === 'offline') {
      await refreshDriveUi();
      return 'failed';
    }
    if (err.signedOut || err.kind === 'popup-closed') return 'needs-sign-in';
    updateDriveState((s) => {
      s.lastError = { kind: err.kind, message: err.message };
    });
    return 'failed';
  } finally {
    driveUi.busy = false;
    await refreshDriveUi();
  }
}

/// After a save or a delete: sync in the background when signed in. A sync already running is followed by one more.
async function autoSync() {
  if (!(hasToken() && navigator.onLine)) return void (await refreshDriveUi());
  if (inflight) {
    again = true;
    return;
  }
  await syncNow();
}

// --- Immediate sync: the app syncs by itself when it opens, when the page is visible again and when the connection
// returns, but only while this page holds a token. Without one (a reload, or the token lapsed) nothing happens until the
// person taps "Tap to sync": a Google pop-up may only open from a tap, and no token or refresh token is stored.
export const LIVE_GAP_MS = 10_000;
let lastLive = 0;
/// One background sync, if signed in here and online. Debounced; never runs beside another sync.
export async function liveSync(
  now = Date.now(),
): Promise<'skipped' | SyncOutcome> {
  const st = loadDriveState();
  if (!st.linked || st.signedOut || !hasToken() || !navigator.onLine) {
    await refreshDriveUi();
    return 'skipped';
  }
  if (inflight) {
    again = true; // the sync running now is followed by one more
    return 'skipped';
  }
  if (now - lastLive < LIVE_GAP_MS) return 'skipped';
  lastLive = now;
  return syncNow();
}
/// Start the triggers (call once, when the app opens). Returns the function that stops them.
export function startLiveSync(): () => void {
  const onVisible = () => {
    if (document.visibilityState === 'visible') void liveSync();
  };
  const onOnline = () => void liveSync();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  void resumeHere()
    .catch(() => {})
    .then(refreshDriveUi)
    .then(() => liveSync());
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
  };
}
/// The "Tap to sync" tap: sign in, then sync.
export const tapSync = () => syncNow({ interactive: true });
export function resetLiveSync() {
  lastLive = 0;
}

/// A conflict notice was read: clear it.
export async function dismissConflicts() {
  updateDriveState((s) => {
    s.lastConflicts = 0;
  });
  await refreshDriveUi();
}

/// Sign out of this browser: the token is revoked (Google removes this app's access to the account) and dropped. What
/// is saved in Drive stays; what is waiting stays here.
export async function signOut(): Promise<void> {
  const revoked = signInNow()?.revoke();
  // at once: the next sign-in may come before Google answers
  updateDriveState((s) => {
    s.linked = false;
    s.signedOut = true;
  });
  await revoked;
  await refreshDriveUi();
}

/// The items Drive holds, for the "View" list.
export const remoteItems = listRemoteItems;
export { fetchRemote, recordingPlaces };

/// What needs Drive at once: a connection, and a token (the caller signs in first, from the click).
function needDrive(): Drive {
  if (!navigator.onLine)
    throw new DriveError(
      'offline',
      'You are offline. Google Drive was not touched.',
    );
  return connect();
}

/// "Delete everything": what is here now, and in Drive when it is connected. A `DriveError` means that nothing was deleted;
/// any other error, that Drive did not say whether it knows, or that this browser could not be emptied: it goes on at the
/// next sync. `left` says why Drive is not empty yet: the next sync goes on with that too.
export async function deleteEverything(): Promise<{
  sessions: number;
  left?: string;
}> {
  const { linked, signedOut } = loadDriveState();
  const withDrive = linked && !signedOut;
  const drive = withDrive ? needDrive() : null;
  const here = await confirmNow();
  clearAudioCache();
  if (!drive) {
    const sessions = await deleteAllVocalotlData(here);
    await refreshDriveUi();
    return { sessions };
  }
  const { sessions, left } = await wipe(drive, here).finally(refreshDriveUi);
  if (!left) return { sessions };
  return {
    sessions,
    left: isDriveError(left) ? left.message : 'Google Drive was not emptied.',
  };
}

/// The person does not want to wait any longer for a "Delete everything" in an account they do not use any more
/// (`driveUi.unfinishedElsewhere`). Only the note of it goes; nothing is deleted, here or in Drive.
export async function dismissUnfinished(store: string): Promise<void> {
  dropWipe(store);
  await refreshDriveUi();
}

/// Move: every item on this device joins the sync (recordings by this explicit choice), then a sync runs. Done only when
/// Drive has them all.
export async function moveAllToDrive(): Promise<SyncOutcome> {
  const drive = hasToken() ? connect() : undefined;
  await chooseAll();
  await refreshDriveUi();
  return syncNow({ interactive: true, move: true, drive });
}
export async function keepHere() {
  updateDriveState((s) => {
    s.moveDeclined = true;
  });
  await refreshDriveUi();
}

/// Delete one item (`id`: of a recording, its own), or every recording, from Drive only: sessions and recordings on this device stay. The sync after it
/// takes away links to what is gone.
async function deleteInDrive(which: Parameters<typeof takeOut>[1]) {
  const drive = needDrive();
  clearAudioCache();
  const n = await takeOut(drive, which);
  await syncNow();
  return n;
}
export const deleteItem = (kind: 'progress' | 'recording', id: string) =>
  deleteInDrive({ kind, id });
export const deleteRemoteRecordings = () =>
  deleteInDrive({ kind: 'recording' });
export { recordingOnlyInDrive };
// --- playback of a recording that lives only in Drive

const cache = new Map<string, AudioRecord>();
async function loadRemoteAudio(id: string): Promise<AudioRecord | null> {
  const st = loadDriveState();
  if (!st.linked) return null;
  const row = await (await db()).get('sessions', id);
  if (!row?.audio) return null;
  const of = recordingOf(id, row);
  const hit = cache.get(of);
  if (hit) return hit;
  if (!hasToken())
    throw new DriveError('auth', 'Sign in with Google to play this recording.');
  const bytes = await fetchRemote('recording', of);
  const rec: AudioRecord = {
    id,
    rate: row.audio.rate,
    pcm: new Int16Array(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ),
  };
  cache.set(of, rec);
  if (cache.size > 3) cache.delete(cache.keys().next().value as string);
  return rec;
}
setRemoteAudio(loadRemoteAudio);
/// Drop cached recordings (sign-out, reset).
export const clearAudioCache = () => cache.clear();

function checkBlob(blob: string, meta?: BlobMeta) {
  const { kind, id } = parseBlobId(blob);
  if (!ID_RE.test(id)) throw new Error(`Not a valid item id: ${id}`);
  if (meta && (meta.kind !== kind || meta.id !== id))
    throw new Error('The blob id does not match its metadata.');
  return { kind, id };
}

export const driveDestination: StorageDestination = {
  id: 'drive',
  displayName: 'Google Drive',
  kind: 'cloud',
  needsConnection: true,
  status(): DestinationStatus {
    if (!driveUi.linked || !driveUi.signedIn)
      return { state: 'needs-reconnect' };
    if (!driveUi.online) return { state: 'offline' };
    if (driveUi.error && driveUi.error.kind !== 'auth')
      return { state: 'error', message: driveUi.error.message };
    return { state: 'connected' };
  },
  async connect() {
    await signIn();
    await syncNow();
  },
  disconnect: signOut,
  /// Saves here and joins the sync; the upload follows at once when signed in, else when the person signs in.
  async put(blob, bytes, meta) {
    const { kind, id } = checkBlob(blob, meta);
    await browserDestination.put(blob, bytes, meta);
    enroll(kind, id);
    await refreshDriveUi();
    void autoSync();
  },
  async get(blob) {
    const { kind, id } = checkBlob(blob);
    try {
      return await browserDestination.get(blob);
    } catch (e) {
      if (!driveUi.linked) throw e;
    }
    if (!hasToken())
      throw new DriveError('auth', 'Sign in with Google to continue.');
    const row = await (await db()).get('sessions', id);
    return fetchRemote(kind, kind === 'recording' ? recordingOf(id, row) : id);
  },
  async delete(blob) {
    checkBlob(blob);
    clearAudioCache();
    await browserDestination.delete(blob);
    await refreshDriveUi();
  },
  async list() {
    if (hasToken()) return remoteItems();
    return Object.entries(loadDriveState().items).flatMap(([key, e]) =>
      e.up && !key.startsWith('goal/') ? [parseBlobId(key)] : [],
    );
  },
};

// A changed goal and a delete sync like a saved session: in the background, when signed in.
const follow = () => {
  if (loadDriveState().linked) void autoSync();
};
onGoalChange(() => {
  if (storageSettings.destinationId === 'drive') chooseGoal();
  follow();
});
onDelete(follow);

export { loadGis };
