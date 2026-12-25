// The sync engine: this browser's rows (IndexedDB) against the app folder in Google Drive.
//
// Model (docs/architecture.md, "Deletes and the cloud"; docs/design/drive-security-review.md section 3.9):
//   - Items are sessions ("progress"), recordings and the goal. Each has a stable id; each Drive file a revision.
//   - The list of what is synced (`state.ts`) records, per item, the revision and a fingerprint of the local copy at the
//     last sync. Comparing both sides to that record tells what changed where.
//   - Something missing here (never downloaded, damaged, lost, stripped by an export) is unknown, never a delete. Drive
//     loses an item only through a delete the person made on some device, recorded with the removal (`Mark`).
//   - That delete leaves a marker on Drive, so other devices remove their copy. A marker with `keep` means only the
//     Drive copy is gone: copies on devices stay and stop syncing.
//   - Conflicts (both sides changed): the Drive copy is kept.
//   - Every upload is read back and compared before the local recording is released.
//   - Recordings upload only when allowed (Keep recordings on, or chosen by Move); after a verified upload the local
//     copy is removed, the recording lives in Drive and is fetched when played.
import {
  db,
  isDamaged,
  isRecordingOnly,
  markKey,
  setHeldElsewhere,
  type Mark,
  type MarkKind,
  type StoredRow,
} from '../storage';
import { announceSessionsChanged } from '../crosstab';
import { STORE_RATE } from '../pcm';
import * as api from './api';
import { DriveError } from './errors';
import { hasToken } from './gis';
import {
  fingerprint,
  itemKey,
  loadDriveState,
  updateDriveState,
  type Entry,
} from './state';
import { checkRecordingBytes, parseRow } from './validate';
import {
  goalDeletedAt,
  loadGoal,
  parseGoal,
  saveGoal,
  type Goal,
} from '../goal';
import { reloadGoal } from '../goalStore.svelte';

export interface SyncSummary {
  pushed: number;
  pulled: number;
  removed: number;
  conflicts: number;
  /** Session ids of the conflicts (progress items only). */
  conflictIds: string[];
  skipped: number;
}

export type Action = 'none' | 'push' | 'pull' | 'remove-here' | 'drop';

export interface Decision {
  action: Action;
  conflict: boolean;
}
const act = (action: Action, conflict = false): Decision => ({
  action,
  conflict,
});

export interface LocalSide {
  hash: string;
  damaged?: boolean;
  /// When the person brought it back from a backup file.
  restoredAt?: number;
}
export interface DriveSide {
  rev: number;
  deleted: boolean;
  keep?: boolean;
  at?: number;
}

/// What to do with one session, from the copy here `L` (null: absent), the Drive file `R` (null: absent) and the last
/// agreed state `B` (null: never synced). The person's own deletes are carried out before this is asked, so an absent
/// copy says nothing. Pure, so the whole table is tested.
export function decide(
  L: LocalSide | null,
  R: DriveSide | null,
  B: { rev: number; hash: string } | null,
): Decision {
  if (!L) return act(R && !R.deleted ? 'pull' : 'drop');
  const back = !!R && (L.restoredAt ?? 0) > (R.at ?? 0);
  if (R?.deleted && !R.keep && !back) return act('remove-here');
  // only the Drive copy was removed: an item chosen again since (Move) goes up, any other stays here
  if (R?.deleted && R.keep && !back && !(B && B.rev === 0)) return act('drop');
  if (L.damaged) return act(R && !R.deleted ? 'pull' : 'none');
  if (!R || R.deleted) return act('push');
  const lChanged = !B || B.hash !== L.hash;
  const rChanged = !B || R.rev !== B.rev;
  if (!lChanged) return act(rChanged ? 'pull' : 'none');
  return rChanged ? act('pull', true) : act('push');
}

const enc = new TextEncoder();

// The list of synced items can change under a running sync (a save enrols a new item): every change reads the list
// fresh and touches only its own item.
const setEntry = (key: string, e: Entry) =>
  void updateDriveState((s) => {
    s.items[key] = e;
  });
const dropEntry = (key: string) =>
  void updateDriveState((s) => {
    delete s.items[key];
  });

async function getRow(id: string): Promise<StoredRow | undefined> {
  return (await db()).get('sessions', id);
}
const rowText = (r: StoredRow) => JSON.stringify(r);
const rowHash = (r: StoredRow | undefined) =>
  r ? fingerprint(rowText(r)) : '';
const hasRecording = (r: StoredRow | undefined) => !!r?.audio;
const metaOf = (bytes: number) => ({
  rate: STORE_RATE,
  samples: bytes / 2,
  bytes,
});

async function loadMarks(): Promise<Map<string, Mark>> {
  return new Map((await (await db()).getAll('marks')).map((m) => [m.key, m]));
}
/// Forget a record that was carried out, unless the person has done something newer since.
async function clearMark(m: Mark) {
  const tx = (await db()).transaction('marks', 'readwrite');
  if ((await tx.store.get(m.key))?.at === m.at) await tx.store.delete(m.key);
  await tx.done;
}

/// Write a row pulled from Drive, unless the one here changed or was deleted since the sync looked at it (`seen`: its
/// fingerprint then). A pull never removes a recording: one stored here keeps its link to the row.
async function writeRow(row: StoredRow, seen: string): Promise<boolean> {
  const tx = (await db()).transaction(
    ['sessions', 'audio', 'marks'],
    'readwrite',
  );
  const sessions = tx.objectStore('sessions');
  const now = await sessions.get(row.id);
  const m = await tx.objectStore('marks').get(markKey('progress', row.id));
  const stale = rowHash(now) !== seen || m?.op === 'delete';
  if (!stale) {
    const a = row.audio ? undefined : await tx.objectStore('audio').get(row.id);
    await sessions.put(
      a && !isRecordingOnly(row)
        ? { ...row, audio: metaOf(a.pcm.byteLength) }
        : row,
    );
  }
  await tx.done;
  if (!stale) announceSessionsChanged();
  return !stale;
}

/// Follow a delete made on another device (marker time `at`): remove the session and its recording, or only the
/// recording. Nothing happens if the person has brought the item back since.
async function removeHere(kind: MarkKind, id: string, at: number) {
  const tx = (await db()).transaction(
    ['sessions', 'audio', 'marks'],
    'readwrite',
  );
  const m = await tx.objectStore('marks').get(markKey(kind, id));
  let changed = false;
  if (!(m?.op === 'restore' && m.at > at)) {
    const sessions = tx.objectStore('sessions');
    const row = await sessions.get(id);
    if (row && (kind === 'progress' || isRecordingOnly(row))) {
      await sessions.delete(id);
      changed = true;
    } else if (row?.audio) {
      await sessions.put({ ...row, audio: undefined });
      changed = true;
    }
    await tx.objectStore('audio').delete(id);
  }
  await tx.done;
  if (changed) announceSessionsChanged();
}

/// A recording in Drive whose session here has lost the link to it (a repaired or imported row) gets the link back.
async function relink(remote: api.RemoteFile[]) {
  for (const r of remote) {
    if (r.kind !== 'recording' || r.deleted || r.size % 2) continue;
    const tx = (await db()).transaction('sessions', 'readwrite');
    const row = await tx.store.get(r.id);
    if (row && !isRecordingOnly(row) && !row.audio && !isDamaged(row))
      await tx.store.put({ ...row, audio: metaOf(r.size) });
    await tx.done;
  }
}

/// Which of the files of one item counts: a delete the person made, else a live one, else a withdrawal.
function byItem(files: api.RemoteFile[]) {
  const weight = (r: api.RemoteFile) => (!r.deleted ? 1 : r.keep ? 0 : 2);
  const out = new Map<string, api.RemoteFile>();
  for (const r of files) {
    const key = `${r.kind}/${r.id}`;
    const old = out.get(key);
    if (
      !old ||
      weight(r) > weight(old) ||
      (weight(r) === weight(old) && r.rev > old.rev)
    )
      out.set(key, r);
  }
  return out;
}

/// Replace a Drive file with the marker of the person's delete.
async function markDeleted(r: api.RemoteFile, at: number) {
  await api.upload(
    r.fileId,
    {
      kind: r.kind as MarkKind,
      id: r.id,
      rev: r.rev + 1,
      deleted: true,
      at,
    },
    api.TOMBSTONE,
    false,
  );
  Object.assign(r, { rev: r.rev + 1, deleted: true, keep: false, at });
}

/// Carry out the deletes the person made here, first of all. `remote` is brought up to date with them.
async function carryOutDeletes(remote: api.RemoteFile[], sum: SyncSummary) {
  const marks = await loadMarks();
  for (const m of marks.values()) {
    if (m.op !== 'delete') continue;
    const [kind, id] = m.key.split('/') as [MarkKind, string];
    const files = remote.filter((r) => r.kind === kind && r.id === id);
    for (const r of files) if (!r.deleted || r.keep) await markDeleted(r, m.at);
    // no file yet: the marker still stops a copy on another device from going up. A recording that goes with its
    // session needs none, since the session's marker removes it.
    if (
      !files.length &&
      !(
        kind === 'recording' &&
        marks.get(markKey('progress', id))?.op === 'delete'
      )
    ) {
      const fileId = await api.generateId();
      await api.upload(
        fileId,
        { kind, id, rev: 1, deleted: true, at: m.at },
        api.TOMBSTONE,
        true,
      );
      remote.push({
        fileId,
        kind,
        id,
        rev: 1,
        deleted: true,
        keep: false,
        at: m.at,
        size: api.TOMBSTONE.length,
      });
    }
    dropEntry(itemKey(kind, id));
    await clearMark(m);
    if (kind === 'progress' && files.length) sum.removed++;
  }
  // a second file of a deleted item (two devices wrote at once) goes too
  const items = byItem(remote);
  for (const r of remote) {
    const top = items.get(`${r.kind}/${r.id}`)!;
    if (top !== r && !r.deleted && top.deleted && !top.keep) {
      const back = marks.get(`${r.kind}/${r.id}`);
      if (!(back?.op === 'restore' && back.at > top.at))
        await markDeleted(r, top.at);
    }
  }
}

let running: Promise<SyncSummary> | null = null;

/// Run one sync (one at a time here, and one at a time across tabs where the browser has Web Locks).
export function runSync(opts: { allowAudio: boolean }): Promise<SyncSummary> {
  if (running) return running;
  const go = () => doSync(opts);
  const locks = (navigator as { locks?: LockManager }).locks;
  running = (locks ? locks.request('vocalotl-drive-sync', go) : go()).finally(
    () => {
      running = null;
    },
  );
  return running;
}

async function doSync(opts: { allowAudio: boolean }): Promise<SyncSummary> {
  if (!hasToken())
    throw new DriveError('auth', 'Sign in with Google to continue.');
  const sum: SyncSummary = {
    pushed: 0,
    pulled: 0,
    removed: 0,
    conflicts: 0,
    conflictIds: [],
    skipped: 0,
  };
  const remote = await api.listAll();
  const st = loadDriveState(); // the state as the sync starts; entries are read from it, changes go through setEntry
  let storeId = st.storeId;

  // --- which Google account: a random store id, written to Drive once (no email, no extra scope)
  const store = remote.find((r) => r.kind === 'store' && r.storeId);
  if (store) {
    if (!storeId) storeId = store.storeId;
    else if (storeId !== store.storeId) {
      if (!st.allowSwitch)
        throw new DriveError(
          'account',
          'This is a different Google account from the one used before. Nothing was uploaded. Sign out, then sign in with the account you want.',
        );
      storeId = store.storeId; // the person signed out and chose another account on purpose
      updateDriveState((s) => {
        for (const e of Object.values(s.items)) {
          e.rev = 0;
          e.hash = '';
          delete e.fileId;
        }
      });
      for (const e of Object.values(st.items)) {
        e.rev = 0;
        e.hash = '';
        delete e.fileId;
      }
    }
  } else {
    storeId ??= crypto.randomUUID().replaceAll('-', '');
    const fileId = await api.generateId();
    await api.upload(
      fileId,
      { kind: 'store', id: 'store', rev: 1, storeId },
      enc.encode('{"v":1}'),
      true,
    );
  }
  updateDriveState((s) => {
    s.storeId = storeId;
    s.allowSwitch = false;
  });

  await carryOutDeletes(remote, sum);
  await relink(remote);
  const byKey = byItem(remote);
  const marks = await loadMarks();
  const restoredAt = (key: string) => {
    const m = marks.get(key);
    return m?.op === 'restore' ? m.at : undefined;
  };

  // --- sessions
  const ids = new Set<string>();
  for (const e of Object.values(st.items))
    if (e.kind === 'progress') ids.add(e.id);
  for (const r of remote) if (r.kind === 'progress') ids.add(r.id);
  for (const id of ids) {
    const key = itemKey('progress', id);
    const B = st.items[key] ?? null;
    const R = byKey.get(key) ?? null;
    const row = await getRow(id);
    const hash = rowHash(row);
    const d = decide(
      row
        ? { hash, damaged: isDamaged(row), restoredAt: restoredAt(key) }
        : null,
      R,
      B,
    );
    if (d.conflict) {
      sum.conflicts++;
      sum.conflictIds.push(id);
    }
    try {
      if (d.action === 'drop') {
        dropEntry(key);
      } else if (d.action === 'remove-here' && R) {
        await removeHere('progress', id, R.at);
        dropEntry(key);
        sum.removed++;
      } else if (d.action === 'push' && row) {
        const rev = await put(
          key,
          'progress',
          id,
          enc.encode(rowText(row)),
          R,
          B,
        );
        setEntry(key, {
          ...(B ?? { kind: 'progress', id }),
          kind: 'progress',
          id,
          fileId: loadDriveState().items[key]?.fileId,
          rev,
          hash,
        });
        sum.pushed++;
      } else if (d.action === 'pull' && R) {
        const fresh = parseRow(await api.download(R.fileId), id);
        // a recording kept without results is nothing without its recording: it waits for one in Drive
        const rec = byKey.get(itemKey('recording', id));
        if (!row && isRecordingOnly(fresh) && !(rec && !rec.deleted)) continue;
        if (!(await writeRow(fresh, hash))) continue;
        setEntry(key, {
          kind: 'progress',
          id,
          fileId: R.fileId,
          rev: R.rev,
          hash: fingerprint(rowText(fresh)),
        });
        sum.pulled++;
      }
    } catch (e) {
      if (!(e instanceof Error) || e instanceof DriveError) throw e;
      sum.skipped++; // a damaged item from Drive: left alone, the rest goes on
    }
  }
  await relink(remote); // what was pulled
  // --- the goal
  await syncGoal(byKey, st, sum);

  // --- recordings (re-read: sessions above may have been pulled, and new items enrolled)
  const keys = new Set<string>();
  for (const e of Object.values(loadDriveState().items))
    if (e.kind === 'recording') keys.add(itemKey('recording', e.id));
  for (const r of remote)
    if (r.kind === 'recording') keys.add(itemKey('recording', r.id));
  for (const key of keys) {
    const id = key.slice('recording/'.length);
    const e = loadDriveState().items[key];
    let R = byKey.get(key) ?? null;
    const back = !!R && (restoredAt(key) ?? 0) > R.at;
    if (R?.deleted && !back) {
      if (!R.keep) {
        await removeHere('recording', id, R.at);
        dropEntry(key);
        continue;
      }
      if (!e || e.rev > 0) {
        // removed from Drive only: a copy here stays and stops syncing; a link to nothing goes
        dropEntry(key);
        await forgetDriveOnlyRecording(id);
        continue;
      }
    }
    if (!e) continue; // not on the list: nothing to upload
    const row = await getRow(id);
    const d = await db();
    const blob = await d.get('audio', id);
    if (!blob) {
      // in Drive, fetched when played; or nowhere, which deletes nothing
      if (R && !R.deleted) setEntry(key, { ...e, rev: R.rev });
      else if (!hasRecording(row)) dropEntry(key);
      continue;
    }
    if (!hasRecording(row) || isDamaged(row!)) continue;
    if (!(opts.allowAudio || e.explicit)) continue; // not allowed to upload it
    const bytes = new Uint8Array(
      blob.pcm.buffer.slice(
        blob.pcm.byteOffset,
        blob.pcm.byteOffset + blob.pcm.byteLength,
      ),
    );
    const rev = await put(key, 'recording', id, bytes, R, e);
    setEntry(key, { ...e, fileId: loadDriveState().items[key]?.fileId, rev });
    await d.delete('audio', id); // verified in Drive: the one copy is there
    sum.pushed++;
  }

  updateDriveState((s) => {
    s.lastSyncAt = Date.now();
    s.lastConflicts = sum.conflicts;
    s.lastConflictIds = sum.conflictIds.slice(0, 50);
    delete s.lastError;
  });
  return sum;
}

const GOAL_ITEM = itemKey('goal', 'goal');
const goalText = (g: Goal) => JSON.stringify(g);

/// The goal is one more item, id `goal`, moved by the same rules as a session (`decide`). Where both sides changed, the
/// newer goal (`updatedAt`) wins instead of always the Drive copy: it is one small object a person edits on purpose.
async function syncGoal(
  byKey: Map<string, api.RemoteFile>,
  st: ReturnType<typeof loadDriveState>,
  sum: SyncSummary,
) {
  const B = st.items[GOAL_ITEM] ?? null;
  const R = byKey.get(GOAL_ITEM) ?? null;
  const g = loadGoal();
  const hash = g ? fingerprint(goalText(g)) : '';
  const goneAt = goalDeletedAt();
  let remote: Goal | null = null;
  const readRemote = async () => {
    if (!R) return null;
    try {
      remote = parseGoal(
        JSON.parse(new TextDecoder().decode(await api.download(R.fileId))),
      );
    } catch {
      remote = null;
    }
    return remote;
  };
  try {
    if (!g && goneAt !== null) {
      // removed here on purpose, unless a newer one was set on another device since
      const r = R && !R.deleted ? await readRemote() : null;
      if (!(r && r.updatedAt > goneAt)) {
        const fileId = R?.fileId ?? (await api.generateId());
        if (!R?.deleted)
          await api.upload(
            fileId,
            {
              kind: 'goal',
              id: 'goal',
              rev: (R?.rev ?? 0) + 1,
              deleted: true,
              at: goneAt,
            },
            api.TOMBSTONE,
            !R,
          );
        saveGoal(null);
        dropEntry(GOAL_ITEM);
        sum.removed++;
        return;
      }
    }
    let d = decide(g ? { hash, restoredAt: g.updatedAt } : null, R, B);
    if (d.action === 'pull' && d.conflict && g) {
      const r = await readRemote();
      if (!r || g.updatedAt > r.updatedAt)
        d = { action: 'push', conflict: true }; // the newer one, or the only readable one
    }
    if (d.conflict) sum.conflicts++;
    if (d.action === 'drop') {
      dropEntry(GOAL_ITEM);
    } else if (d.action === 'push' && g) {
      const rev = await put(
        GOAL_ITEM,
        'goal',
        'goal',
        enc.encode(goalText(g)),
        R,
        B,
      );
      setEntry(GOAL_ITEM, {
        ...(B ?? { kind: 'goal', id: 'goal' }),
        kind: 'goal',
        id: 'goal',
        fileId: loadDriveState().items[GOAL_ITEM]?.fileId,
        rev,
        hash,
      });
      sum.pushed++;
    } else if (d.action === 'pull' && R) {
      const fresh = remote ?? (await readRemote());
      if (!fresh) {
        sum.skipped++; // a damaged goal in Drive: left alone
        return;
      }
      saveGoal(fresh);
      reloadGoal();
      const back = loadGoal();
      setEntry(GOAL_ITEM, {
        kind: 'goal',
        id: 'goal',
        fileId: R.fileId,
        rev: R.rev,
        hash: fingerprint(goalText(back ?? fresh)),
      });
      sum.pulled++;
    } else if (d.action === 'remove-here') {
      saveGoal(null);
      reloadGoal();
      dropEntry(GOAL_ITEM);
      sum.removed++;
    }
  } catch (e) {
    if (!(e instanceof Error) || e instanceof DriveError) throw e;
    sum.skipped++;
  }
}

/// 1 when the goal waits to go to Drive (changed, removed, or never uploaded), else 0. No network.
function goalPending(): number {
  const e = loadDriveState().items[GOAL_ITEM];
  const g = loadGoal();
  if (g)
    return !e || e.rev === 0 || e.hash !== fingerprint(goalText(g)) ? 1 : 0;
  return e && e.rev > 0 && goalDeletedAt() !== null ? 1 : 0;
}

/// Upload `bytes` as the next revision, read them back and compare. Returns the new revision.
async function put(
  key: string,
  kind: 'progress' | 'recording' | 'goal',
  id: string,
  bytes: Uint8Array,
  R: api.RemoteFile | null,
  B: Entry | null,
): Promise<number> {
  const lost = !R && !!B && B.rev > 0; // it was on Drive and is gone: a new file id
  let fileId = R?.fileId ?? (lost ? undefined : B?.fileId);
  const rev = (R?.rev ?? B?.rev ?? 0) + 1;
  for (let attempt = 0; attempt < 2; attempt++) {
    fileId ??= await api.generateId();
    // remember the id first: a retry after a timeout reuses it and cannot make a duplicate
    setEntry(key, {
      ...(B ?? { kind, id, rev: 0, hash: '' }),
      kind,
      id,
      fileId,
    });
    const created = !R;
    try {
      await api.upload(fileId, { kind, id, rev }, bytes, created);
    } catch (e) {
      if (!(e instanceof DriveError && e.kind === 'exists' && created)) throw e;
      // the first try got through (a timeout hid the answer): replace it
      await api.upload(fileId, { kind, id, rev }, bytes, false);
    }
    if (api.sameBytes(await api.download(fileId), bytes)) return rev;
    if (created) {
      await api.remove(fileId).catch(() => {});
      fileId = undefined; // a fresh file next time
    }
  }
  throw new DriveError(
    'mismatch',
    'A copy in Google Drive did not match. Nothing was lost; try again.',
  );
}

// ---------------------------------------------------------------------------------------------------------------
// What is waiting, without the network.

export async function pendingParts(
  allowAudio: boolean,
): Promise<{ sessions: number; recordings: number }> {
  const st = loadDriveState();
  const d = await db();
  const n = { sessions: 0, recordings: 0 };
  const marks = await loadMarks();
  for (const e of Object.values(st.items)) {
    if (e.kind === 'goal') continue; // counted below
    if (marks.get(markKey(e.kind, e.id))?.op === 'delete') {
      if (e.rev > 0) n[e.kind === 'progress' ? 'sessions' : 'recordings']++;
      continue;
    }
    const row = (await d.get('sessions', e.id)) as StoredRow | undefined;
    if (!row || isDamaged(row)) continue; // nothing of it to upload
    if (e.kind === 'progress') {
      if (e.rev === 0 || e.hash !== fingerprint(rowText(row))) n.sessions++;
    } else if (hasRecording(row) && (await d.get('audio', e.id))) {
      if (allowAudio || e.explicit) n.recordings++;
    }
  }
  n.sessions += goalPending(); // the goal waits like one more progress item
  return n;
}

export async function pendingCount(allowAudio: boolean): Promise<number> {
  const p = await pendingParts(allowAudio);
  return p.sessions + p.recordings;
}

/// Is this item (a session id) fully in Drive? Used by the status line on the result: 'synced' | 'waiting'.
export async function itemSynced(id: string): Promise<boolean> {
  const st = loadDriveState();
  const p = st.items[itemKey('progress', id)];
  if (!p || p.rev === 0) return false;
  const row = await getRow(id);
  if (row && p.hash !== fingerprint(rowText(row))) return false;
  const r = st.items[itemKey('recording', id)];
  if (r && row?.audio && (await (await db()).get('audio', id))) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// Joining the sync, and reading what is in Drive.

/// Put an item on the list of what syncs. A new item (rev 0) uploads at the next sync.
export function enroll(
  kind: 'progress' | 'recording',
  id: string,
  explicit = false,
) {
  const key = itemKey(kind, id);
  updateDriveState((st) => {
    const old = st.items[key];
    st.items[key] = old
      ? { ...old, ...(explicit ? { explicit: true } : {}) }
      : { kind, id, rev: 0, hash: '', ...(explicit ? { explicit: true } : {}) };
  });
}

/// Local rows that are not on the sync list (data from before Drive was chosen).
export async function unenrolled(): Promise<{
  sessions: number;
  recordings: number;
}> {
  const st = loadDriveState();
  const d = await db();
  let sessions = 0;
  let recordings = 0;
  for (const r of (await d.getAll('sessions')) as StoredRow[]) {
    if (!st.items[itemKey('progress', r.id)] && !isDamaged(r))
      if (isRecordingOnly(r)) {
        // a recording kept alone counts as a recording
        if (await d.get('audio', r.id)) recordings++;
      } else {
        sessions++;
        if (r.audio && (await d.get('audio', r.id))) recordings++;
      }
  }
  return { sessions, recordings };
}

/// Move: every local item joins the sync, recordings by explicit choice.
export async function enrollAllLocal() {
  const d = await db();
  const add: Entry[] = [];
  for (const r of (await d.getAll('sessions')) as StoredRow[]) {
    if (isDamaged(r)) continue;
    add.push({ kind: 'progress', id: r.id, rev: 0, hash: '' });
    if (r.audio && (await d.get('audio', r.id)))
      add.push({
        kind: 'recording',
        id: r.id,
        rev: 0,
        hash: '',
        explicit: true,
      });
  }
  updateDriveState((st) => {
    for (const e of add) {
      const k = itemKey(e.kind, e.id);
      if (!st.items[k]) st.items[k] = e;
      else if (e.explicit) st.items[k].explicit = true; // chosen on purpose now
    }
  });
}

export interface RemoteItem {
  kind: 'progress' | 'recording';
  id: string;
  bytes: number;
}

/// What Drive holds now (delete markers and the store file left out).
export async function listRemoteItems(): Promise<RemoteItem[]> {
  return (await api.listAll())
    .filter((r) => r.kind !== 'store' && r.kind !== 'goal' && !r.deleted)
    .map((r) => ({
      kind: r.kind as 'progress' | 'recording',
      id: r.id,
      bytes: r.size,
    }));
}

// "Recordings on this device": a recording whose upload was confirmed keeps its link. With no entry for the recording,
// a session that came from Drive may have one another device uploaded.
setHeldElsewhere((id) => {
  const { items } = loadDriveState();
  const r = items[itemKey('recording', id)];
  return r ? r.rev > 0 : (items[itemKey('progress', id)]?.rev ?? 0) > 0;
});

/// Whether the recording of a session exists only in Drive (moved there; no audio blob on this device).
export async function recordingOnlyInDrive(id: string): Promise<boolean> {
  const d = await db();
  const row = (await d.get('sessions', id)) as StoredRow | undefined;
  if (!row?.audio) return false;
  return (await d.getKey('audio', id)) === undefined;
}

/// A recording that lived only in Drive is gone: its session loses the pointer to it (the results stay).
async function forgetDriveOnlyRecording(id: string) {
  const d = await db();
  const row = (await d.get('sessions', id)) as StoredRow | undefined;
  if (row?.audio && (await d.getKey('audio', id)) === undefined) {
    if (isRecordingOnly(row)) await d.delete('sessions', id);
    else await d.put('sessions', { ...row, audio: undefined });
  }
}

/// Delete one item from Drive only: the Drive file becomes a "keep" delete marker, so other devices keep their local copy
/// and stop syncing it instead of uploading it again. Local sessions and local audio are never touched here. The one
/// local change: a recording that lived only in Drive is gone for good, so its session loses the pointer to it.
export async function deleteRemoteItem(
  kind: 'progress' | 'recording',
  id: string,
): Promise<void> {
  for (const f of await api.listAll())
    if (f.kind === kind && f.id === id && !f.deleted)
      await api.upload(
        f.fileId,
        { kind, id, rev: f.rev + 1, deleted: true, keep: true },
        api.TOMBSTONE,
        false,
      );
  dropEntry(itemKey(kind, id));
  if (kind === 'recording') await forgetDriveOnlyRecording(id);
}

/// The bytes of one item in Drive.
export async function fetchRemote(
  kind: 'progress' | 'recording',
  id: string,
): Promise<Uint8Array> {
  const f = byItem(await api.listAll()).get(`${kind}/${id}`);
  if (!f || f.deleted)
    throw new DriveError('notfound', 'Not found in Google Drive.');
  const bytes = await api.download(f.fileId);
  if (kind === 'recording') checkRecordingBytes(bytes);
  else parseRow(bytes, id);
  return bytes;
}

/// Delete every recording in Drive (their sessions stay, without a recording). Returns how many.
export async function deleteRemoteRecordings(): Promise<number> {
  const remote = (await api.listAll()).filter(
    (r) => r.kind === 'recording' && !r.deleted,
  );
  const d = await db();
  for (const r of remote) {
    await api.upload(
      r.fileId,
      {
        kind: 'recording',
        id: r.id,
        rev: r.rev + 1,
        deleted: true,
        keep: true,
      },
      api.TOMBSTONE,
      false,
    );
    dropEntry(itemKey('recording', r.id));
    const row = (await d.get('sessions', r.id)) as StoredRow | undefined;
    if (row?.audio) {
      const tx = d.transaction(['sessions', 'audio'], 'readwrite');
      if (isRecordingOnly(row)) await tx.objectStore('sessions').delete(r.id);
      else await tx.objectStore('sessions').put({ ...row, audio: undefined });
      await tx.objectStore('audio').delete(r.id);
      await tx.done;
    }
  }
  return remote.length;
}

/// Delete every file in the app folder (ours or not), check it is empty, and return how many were deleted. Throws with the
/// count left when something failed, so the caller does not revoke access too early.
export async function deleteEverythingInDrive(): Promise<number> {
  let n = 0;
  let failed = 0;
  for (const id of await api.listIds()) {
    try {
      await api.remove(id);
      n++;
    } catch (e) {
      if (
        e instanceof DriveError &&
        (e.kind === 'auth' || e.kind === 'offline')
      )
        throw e;
      failed++;
    }
  }
  const left = await api.countAll();
  if (failed || left)
    throw new DriveError(
      'other',
      `Some files were not deleted (${left} left).`,
    );
  return n;
}
