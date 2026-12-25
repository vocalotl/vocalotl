// The sync: carries out what `plan.ts` says for this browser's rows (IndexedDB) and the app folder in Google Drive, and
// asks again until nothing is left to do. The rules are in docs/architecture.md, "Deletes and the cloud".
//
// The person and other tabs act between any two awaits here. So every write to this browser looks at the row again in its
// own transaction, and every change of the list of items (`state.ts`) reads it afresh.
import {
  db,
  forgetItem,
  goneKey,
  isDamaged,
  isRecordingOnly,
  newId,
  rootOf,
  setHeldElsewhere,
  type StoredRow,
} from '../storage';
import { announceSessionsChanged } from '../crosstab';
import { STORE_RATE } from '../pcm';
import * as api from './api';
import { DriveError } from './errors';
import { hasToken, revokeToken } from './gis';
import {
  clearDriveState,
  emptyState,
  fingerprint,
  KEY_RE,
  loadDriveState,
  saveDriveState,
  updateDriveState,
} from './state';
import {
  choose,
  idOf,
  keyOf,
  kindOf,
  leaveStore,
  liveFiles,
  plan,
  reconcile,
  type DriveFile,
  type Entry,
  type Here,
  type HereItem,
  type Step,
} from './plan';
import {
  MAX_RATE,
  MIN_RATE,
  checkRecordingBytes,
  parseRow,
  validateRow,
} from './validate';
import {
  forgetGoal,
  goneGoals,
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
  skipped: number;
}
type ItemKind = 'progress' | 'recording';

const enc = new TextEncoder();
const setEntry = (key: string, f: (e: Entry) => void) =>
  void updateDriveState((s) => {
    f((s.items[key] ??= { stores: [] }));
  });
const metaOf = (bytes: number, rate = STORE_RATE) => ({
  rate,
  samples: bytes / 2,
  bytes,
});

/// Whether a session has a recording says something about this device, so it is no part of the session in Drive.
const rowText = (r: StoredRow) =>
  JSON.stringify(isRecordingOnly(r) ? r : { ...r, audio: undefined });
/// The same for a session and an untouched copy of it.
const rowHash = (r: StoredRow) =>
  fingerprint(
    JSON.stringify({
      ...validateRow(r),
      id: undefined,
      origin: undefined,
      audio: undefined,
    }),
  );
const goalText = (g: Goal) => JSON.stringify(g);
const pcmBytes = (pcm: Int16Array) =>
  new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength).slice();

/// What this browser holds now.
async function look(): Promise<Omit<Here, 'entries' | 'allowAudio'>> {
  const tx = (await db()).transaction(['sessions', 'audio', 'gone']);
  const audio = tx.objectStore('audio');
  const [rows, blobs, gone] = await Promise.all([
    tx.objectStore('sessions').getAll(),
    audio.getAllKeys(),
    tx.objectStore('gone').getAllKeys(),
  ]);
  const held = new Set(blobs);
  const items: HereItem[] = [];
  for (const r of rows) {
    const readable = !isDamaged(r);
    const blob = !held.has(r.id)
      ? undefined
      : readable && r.audio
        ? r.audio.bytes
        : (await audio.get(r.id))?.pcm.byteLength;
    items.push({
      id: r.id,
      row: true,
      readable,
      root: readable ? rootOf(r) : r.id,
      hash: readable ? rowHash(r) : '',
      alone: isRecordingOnly(r),
      link: !!r.audio,
      blob,
    });
    held.delete(r.id);
  }
  for (const id of held)
    items.push({
      id,
      row: false,
      readable: false,
      root: id,
      hash: '',
      alone: false,
      link: false,
      blob: (await audio.get(id))?.pcm.byteLength,
    });
  await tx.done;
  const g = loadGoal();
  return {
    items,
    goal: g && { id: g.id, n: g.n ?? 0, hash: fingerprint(goalText(g)) },
    gone: new Set([
      // a damaged record says nothing
      ...gone.filter((k) => typeof k === 'string' && KEY_RE.test(k)),
      ...goneGoals().map((id) => keyOf('goal', id)),
    ]),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// One thing at a time: here, and across tabs where the browser has Web Locks.

let last: Promise<unknown> = Promise.resolve();
function exclusive<T>(f: () => Promise<T>): Promise<T> {
  const go = async (): Promise<T> => {
    if (!hasToken())
      throw new DriveError('auth', 'Sign in with Google to continue.');
    const locks = (navigator as { locks?: LockManager }).locks;
    return locks ? await locks.request('vocalotl-drive-sync', f) : await f();
  };
  const run = last.then(go, go);
  last = run.catch(() => {});
  return run;
}

// ---------------------------------------------------------------------------------------------------------------
// The store: which Google account this is, and "Delete everything".

const closing = (d: api.Folder) => d.stores.some((s) => s.closing);
const isOurs = (d: api.Folder) => {
  const { storeId } = loadDriveState();
  return d.stores.some((s) => s.storeId === storeId);
};
/// What a device does when the store it knows is not there: another account, or one emptied by "Delete everything" on
/// another device. It keeps what it has, and neither sends nor removes anything until the person signs out and in again.
const otherStore = () =>
  new DriveError(
    'account',
    'This is a different Google account from the one used before. Nothing was uploaded. Sign out, then sign in with the account you want.',
  );

/// Carry a confirmed "Delete everything" through: every file goes, the one that says so last, so that any device can
/// finish what another began.
async function empty() {
  for (;;) {
    const d = await api.listAll();
    if (!closing(d)) return;
    const stores = d.stores
      .sort((a, b) => Number(a.closing) - Number(b.closing))
      .map((s) => s.file);
    const files = d.all.filter((id) => !stores.includes(id));
    let failed = 0;
    for (const id of files.length ? files : stores)
      await api.remove(id).catch((e) => {
        if (!(e instanceof DriveError) || ['auth', 'offline'].includes(e.kind))
          throw e;
        failed++;
      });
    if (failed)
      throw new DriveError(
        'other',
        `Some files were not deleted (${(await api.listAll()).all.length} left).`,
      );
  }
}
/// Drive is empty: this browser lets go of it.
async function unlink() {
  await revokeToken();
  const items = leaveStore(loadDriveState().items);
  if (Object.keys(items).length) saveDriveState({ ...emptyState(), items });
  else clearDriveState();
}

/// Make sure this is the store this browser belongs to; a new browser joins the one it finds, or starts one. False: a
/// "Delete everything" of this browser is now complete, and there is nothing to sync with.
async function open(): Promise<boolean> {
  let d = await api.listAll();
  const { wiping, allowSwitch } = loadDriveState();
  if (closing(d)) {
    const ours = isOurs(d);
    await empty();
    if (wiping && ours) {
      await unlink();
      return false;
    }
    d = await api.listAll();
  } else if (wiping && !d.all.length) {
    await unlink();
    return false;
  }
  if (loadDriveState().storeId && !isOurs(d)) {
    if (!allowSwitch) throw otherStore();
    updateDriveState((s) => {
      delete s.storeId;
      s.wiping = s.moveDeclined = false;
      s.items = leaveStore(s.items);
    });
  }
  let id = loadDriveState().storeId ?? d.stores.map((s) => s.storeId).sort()[0];
  if (!id) {
    id = crypto.randomUUID().replaceAll('-', '');
    await api.note({ kind: 'store', storeId: id });
  }
  updateDriveState((s) => {
    s.storeId = id;
    s.allowSwitch = false;
  });
  return true;
}

/// "Delete everything". Drive says so first, in one request: if that fails, nothing was deleted anywhere. Then
/// `clearHere` empties this browser (it is told which stores are being emptied), then Drive. `left`: Drive could not be
/// emptied yet; the next sync of any device goes on with it.
export const wipe = <T>(clearHere: (stores: string[]) => Promise<T>) =>
  exclusive(async (): Promise<{ here: T; left?: unknown }> => {
    let d = await api.listAll();
    if (!isOurs(d)) {
      if (!(await open())) return { here: await clearHere([]) };
      d = await api.listAll();
    }
    if (!closing(d)) {
      if (!d.stores.length) throw otherStore();
      try {
        await api.closeStore(d.stores[0].file);
      } catch (e) {
        if (!closing(await api.listAll())) throw e; // else only the answer was lost
      }
    }
    const { storeId } = loadDriveState();
    const here = await clearHere(d.stores.map((s) => s.storeId));
    updateDriveState((s) => {
      s.linked = s.wiping = true;
      s.storeId = storeId;
    });
    try {
      await empty();
      await unlink();
      return { here };
    } catch (left) {
      return { here, left };
    }
  });

// ---------------------------------------------------------------------------------------------------------------
// The sync.

const MAX_ROUNDS = 12;

export const runSync = (opts: { allowAudio: boolean }) =>
  exclusive(async (): Promise<SyncSummary> => {
    const sum: SyncSummary = {
      pushed: 0,
      pulled: 0,
      removed: 0,
      conflicts: 0,
      skipped: 0,
    };
    if (!(await open())) return sum;
    await rounds(opts.allowAudio, sum);
    updateDriveState((s) => {
      s.lastSyncAt = Date.now();
      s.lastConflicts = sum.conflicts;
      delete s.lastError;
    });
    return sum;
  });

async function rounds(allowAudio: boolean, sum: SyncSummary) {
  /// What could not be done (a damaged file, no space): left alone in this sync, the rest goes on.
  const failed = new Set<string>();
  const unreadable = new Set<string>();
  const sent = new Set<string>();
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const d = await api.listAll();
    if (!isOurs(d) || closing(d)) {
      // emptied in the meantime: what this sync has just sent goes too
      for (const id of d.all) if (sent.has(id)) await api.remove(id);
      throw otherStore();
    }
    const stores = d.stores.map((s) => s.storeId);
    const here = await look();
    const { items: entries } = updateDriveState((s) => {
      s.items = reconcile(s.items, d, here.gone, stores);
      const g = here.goal;
      const e = g && s.items[keyOf('goal', g.id)];
      if (e && d.files.some((f) => f.file === e.file && f.hash === g.hash))
        e.agreed = g.hash;
    });
    const files = d.files.filter(
      (f) => !unreadable.has(f.file) || f.id === here.goal?.id,
    );
    const steps = plan(
      { ...here, entries, allowAudio },
      { ...d, files },
      stores,
    ).filter((s) => !failed.has(JSON.stringify(s)));
    if (!steps.length) return;
    for (const s of steps)
      try {
        await carry(s, sum, sent);
      } catch (e) {
        if (e instanceof DriveError && e.kind !== 'notfound') throw e;
        failed.add(JSON.stringify(s));
        if (e instanceof DriveError) continue; // taken away by another device
        if (s.do === 'fetch' && s.from.kind === 'goal')
          unreadable.add(s.from.file);
        sum.skipped++;
      }
  }
}

/// Change one saved row, and its recording, in one transaction, unless it was deleted for good. `f` gets what is there now.
async function changeRow(
  id: string,
  f: (now: {
    row?: StoredRow;
    blob?: { rate: number; pcm: Int16Array };
    /// The recording was deleted for good.
    mute: boolean;
  }) => { row?: StoredRow | null; blob?: null; as?: string } | void,
) {
  const tx = (await db()).transaction(
    ['sessions', 'audio', 'gone'],
    'readwrite',
  );
  const sessions = tx.objectStore('sessions');
  const audio = tx.objectStore('audio');
  const gone = tx.objectStore('gone');
  const blob = await audio.get(id);
  const row = await sessions.get(id);
  const mute = !!(await gone.get(goneKey('recording', id)));
  if (!(await gone.get(goneKey('progress', id)))) {
    const to = f({ row, blob, mute });
    if (to?.as && row && blob) {
      await sessions.put({ ...row, id: to.as, origin: rootOf(row) });
      await audio.put({ ...blob, id: to.as });
    }
    if (to?.row) await sessions.put(to.row);
    if (to?.row === null) await sessions.delete(id);
    if (to?.blob === null) await audio.delete(id);
  }
  await tx.done;
  announceSessionsChanged();
}

async function carry(s: Step, sum: SyncSummary, sent: Set<string>) {
  switch (s.do) {
    case 'forget':
      if (s.kind === 'goal') {
        forgetGoal(s.id);
        reloadGoal();
      } else await forgetItem(s.kind, s.id);
      sum.removed++;
      return;
    case 'drop':
      if (s.kind !== 'goal')
        return changeRow(s.id, () => ({ row: null, blob: null }));
      if (loadGoal()?.id === s.id) saveGoal(null);
      return reloadGoal();
    case 'renew':
      return changeRow(s.id, () => ({ as: newId(), row: null, blob: null }));
    case 'link':
      return changeRow(s.id, ({ row, blob, mute }) => {
        if (!row || row.audio || mute) return;
        return { row: { ...row, audio: audioOf(blob, s) } as StoredRow };
      });
    case 'unlink':
      return changeRow(s.id, ({ row, blob }) => {
        if (!row || blob) return;
        return {
          row: isRecordingOnly(row) ? null : { ...row, audio: undefined },
        };
      });
    case 'release':
      return changeRow(s.id, ({ row }) =>
        row?.audio ? { blob: null } : undefined,
      );
    case 'mark':
      return api.note({
        kind: 'mark',
        of: s.of,
        id: s.id,
        why: s.why,
        gone: s.gone,
      });
    case 'erase':
      return api.remove(s.file);
    case 'fetch':
      return fetchItem(s, sum);
    case 'send':
      return send(s.kind, s.id, s.file, sum, sent);
    case 'check':
      return check(s.kind, s.id, s.file);
    case 'write-goal': {
      const o = await outgoing('goal', s.id);
      if (!o) return;
      for (let i = 0; i < 2; i++) {
        await api.upload(s.file, o.props, o.bytes, true);
        if (api.sameBytes(await api.download(s.file), o.bytes)) {
          sum.pushed++;
          return;
        }
      }
      throw mismatch();
    }
  }
}

/// What a row says of its recording: the one stored here, or the one in Drive.
function audioOf(
  blob: { rate: number; pcm: Int16Array } | undefined,
  inDrive: { size: number; rate?: number },
) {
  if (blob) return metaOf(blob.pcm.byteLength, blob.rate);
  const rate = inDrive.rate || STORE_RATE;
  if (inDrive.size % 2 || rate < MIN_RATE || rate > MAX_RATE)
    throw new Error('A saved recording is damaged.');
  return metaOf(inDrive.size, rate);
}

async function fetchItem(s: Step & { do: 'fetch' }, sum: SyncSummary) {
  const f = s.from;
  if (f.kind === 'goal') {
    const before = loadGoal();
    const text = before && goalText(before);
    const fresh = parseGoal(
      JSON.parse(new TextDecoder().decode(await api.download(f.file))),
    );
    if (fresh?.id !== f.id || fingerprint(goalText(fresh)) !== f.hash)
      throw new Error('The goal in Google Drive is damaged.');
    const now = loadGoal();
    if ((now && goalText(now)) !== text || goneGoals().includes(f.id)) return;
    if (
      text &&
      loadDriveState().items[keyOf('goal', before.id)]?.agreed !==
        fingerprint(text)
    )
      sum.conflicts++;
    saveGoal(fresh);
    reloadGoal();
    sum.pulled++;
    return;
  }
  const fresh = parseRow(await api.download(f.file), f.id);
  await changeRow(f.id, ({ row, blob, mute }) => {
    if (row && !isDamaged(row)) return;
    const audio =
      !mute && (blob || s.link !== null)
        ? audioOf(blob, { size: s.link ?? 0, rate: s.rate })
        : undefined;
    if (!audio && isRecordingOnly(fresh)) return;
    sum.pulled++;
    return { row: { ...fresh, audio } as StoredRow };
  });
}

/// An item as it goes to Drive; null when it is not here any more.
async function outgoing(
  kind: DriveFile['kind'],
  id: string,
): Promise<{ props: api.FileProps; bytes: Uint8Array } | null> {
  if (kind === 'goal') {
    const g = loadGoal();
    if (g?.id !== id) return null;
    const text = goalText(g);
    return {
      props: { kind, id, hash: fingerprint(text), n: g.n ?? 0 },
      bytes: enc.encode(text),
    };
  }
  const d = await db();
  const row = await d.get('sessions', id);
  if (!row || isDamaged(row)) return null;
  const about = { id, root: rootOf(row), hash: rowHash(row) };
  if (kind === 'progress')
    return {
      props: { kind, ...about, alone: isRecordingOnly(row) },
      bytes: enc.encode(rowText(row)),
    };
  const a = await d.get('audio', id);
  return (
    (a && {
      props: { kind, ...about, rate: a.rate },
      bytes: pcmBytes(a.pcm),
    }) ??
    null
  );
}

const mismatch = () =>
  new DriveError(
    'mismatch',
    'A copy in Google Drive did not match. Nothing was lost; try again.',
  );

/// Upload an item, read it back and compare. The file id is remembered first: a retry after a lost answer reuses it and
/// makes no second file, and a delete from now on knows that Drive has to hear of it.
async function send(
  kind: DriveFile['kind'],
  id: string,
  known: string | undefined,
  sum: SyncSummary,
  sent: Set<string>,
) {
  const key = keyOf(kind, id);
  let file = known;
  for (let i = 0; i < 2; i++) {
    const o = await outgoing(kind, id);
    if (!o) return;
    file ??= await api.generateId();
    setEntry(key, (e) => {
      const { storeId } = loadDriveState();
      Object.assign(e, { want: true, file, unsure: 'sent' });
      if (storeId && !e.stores.includes(storeId)) e.stores.push(storeId);
    });
    sent.add(file);
    try {
      await api.upload(file, o.props, o.bytes);
    } catch (e) {
      if (!(e instanceof DriveError && e.kind === 'exists')) throw e;
      return; // an earlier try got through: the next round looks at the file
    }
    if (api.sameBytes(await api.download(file), o.bytes)) {
      sure(key, file);
      sum.pushed++;
      return;
    }
    await api.remove(file);
    file = undefined;
  }
  throw mismatch();
}
const sure = (key: string, file: string) =>
  setEntry(key, (e) => {
    if (e.file === file) delete e.unsure;
  });

/// Compare a file in Drive with the copy here. One this device sent and that is not the same is sent anew; any other is
/// left alone, and the copy here stays.
async function check(kind: DriveFile['kind'], id: string, file: string) {
  const bytes = await api.download(file);
  const o = await outgoing(kind, id);
  if (!o) return;
  const key = keyOf(kind, id);
  if (api.sameBytes(bytes, o.bytes)) return sure(key, file);
  if (loadDriveState().items[key]?.unsure !== 'sent')
    throw new Error('Another copy is in Google Drive.');
  await api.remove(file);
  setEntry(key, (e) => {
    if (e.file !== file) return;
    delete e.file;
    delete e.unsure;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// What is waiting, without the network.

export async function pendingParts(
  allowAudio: boolean,
): Promise<{ sessions: number; recordings: number }> {
  const { items: entries, storeId } = loadDriveState();
  const { items, goal, gone } = await look();
  const n = { sessions: 0, recordings: 0 };
  for (const [key, e] of Object.entries(entries)) {
    const untold =
      gone.has(key) || gone.has(key.replace('recording/', 'progress/'));
    if (untold && storeId && e.stores.includes(storeId))
      n[key.startsWith('recording/') ? 'recordings' : 'sessions']++;
  }
  for (const i of items) {
    if (!i.readable) continue;
    const p = entries[keyOf('progress', i.id)];
    const r = entries[keyOf('recording', i.id)];
    if (p?.want && !p.up) n.sessions++;
    if (r?.want && i.blob !== undefined && (allowAudio || r.explicit))
      n.recordings++;
  }
  const g = goal && entries[keyOf('goal', goal.id)];
  // the goal waits like one more session
  if (goal && (!g || (g.want && g.agreed !== goal.hash))) n.sessions++;
  return n;
}

export async function pendingCount(allowAudio: boolean): Promise<number> {
  const p = await pendingParts(allowAudio);
  return p.sessions + p.recordings;
}

/// Is this item (a session id) fully in Drive? Used by the status line on the result.
export async function itemSynced(id: string): Promise<boolean> {
  const { items } = loadDriveState();
  if (!items[keyOf('progress', id)]?.up) return false;
  return !(
    items[keyOf('recording', id)]?.want &&
    (await (await db()).getKey('audio', id)) !== undefined
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Choosing items for Drive.

/// A new item belongs in Drive: it goes up at the next sync.
export function enroll(kind: ItemKind, id: string, explicit = false) {
  updateDriveState((s) => {
    const key = keyOf(kind, id);
    s.items[key] = choose(s.items[key], explicit);
  });
}

/// The saved items that are not in Drive and not on their way.
async function apart(): Promise<{ sessions: string[]; recordings: string[] }> {
  const { items: entries } = loadDriveState();
  const { items } = await look();
  const free = (kind: ItemKind, id: string) => {
    const e = entries[keyOf(kind, id)];
    return !e?.want && !e?.up;
  };
  const readable = items.filter((i) => i.readable);
  return {
    sessions: readable
      .filter(
        (i) => free('progress', i.id) && !(i.alone && i.blob === undefined),
      )
      .map((i) => i.id),
    recordings: readable
      .filter((i) => i.blob !== undefined && free('recording', i.id))
      .map((i) => i.id),
  };
}
/// How many there are (the Move offer). A recording kept alone counts as a recording.
export async function movable() {
  const { sessions, recordings } = await apart();
  const alone = new Set(
    (await look()).items.filter((i) => i.alone).map((i) => i.id),
  );
  return {
    sessions: sessions.filter((id) => !alone.has(id)).length,
    recordings: recordings.length,
  };
}
/// Move: every item here is chosen for Drive, its recording too.
export async function chooseAll() {
  const { sessions } = await apart();
  const held = (await look()).items.filter(
    (i) => i.readable && i.blob !== undefined,
  );
  const goal = loadGoal();
  updateDriveState(({ items }) => {
    const add = (key: string, explicit = false) => {
      items[key] = choose(items[key], explicit);
    };
    for (const id of sessions) add(keyOf('progress', id));
    for (const { id } of held) add(keyOf('recording', id), true);
    if (goal) add(keyOf('goal', goal.id));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Reading what is in Drive, and deleting only there.

export interface RemoteItem {
  kind: ItemKind;
  id: string;
  bytes: number;
}
export const listRemoteItems = async (): Promise<RemoteItem[]> =>
  liveFiles(await api.listAll()).flatMap((f) =>
    f.kind === 'goal' ? [] : [{ kind: f.kind, id: f.id, bytes: f.size }],
  );

/// "Recordings on this device": a recording that is in Drive keeps its link.
setHeldElsewhere((id) => !!loadDriveState().items[keyOf('recording', id)]?.up);

/// Whether this device has no copy of a recording.
export const recordingOnlyInDrive = async (id: string): Promise<boolean> =>
  (await (await db()).getKey('audio', id)) === undefined;

/// How many recordings are only on this device, and how many only in Drive. Signed in, from a fresh list; else as Drive
/// was at the last sync.
export async function recordingPlaces(): Promise<{
  onlyHere: number;
  onlyInDrive: number;
}> {
  const { items, storeId } = loadDriveState();
  let there = Object.entries(items).flatMap(([key, e]) =>
    e.up && kindOf(key) === 'recording' ? [idOf(key)] : [],
  );
  if (hasToken() && navigator.onLine) {
    const d = await api.listAll();
    if (storeId && !isOurs(d)) throw otherStore();
    there = liveFiles(d).flatMap((f) => (f.kind === 'recording' ? [f.id] : []));
  }
  const inDrive = new Set(there);
  const here = new Set(await (await db()).getAllKeys('audio'));
  return {
    onlyHere: [...here].filter((id) => !inDrive.has(id)).length,
    onlyInDrive: there.filter((id) => !here.has(id)).length,
  };
}

/// Delete files from Drive only. The mark comes first, so that no device sends them again; copies on devices stay.
/// Returns how many recordings or sessions went.
export const takeOut = (which: { kind: ItemKind; id?: string }) =>
  exclusive(async (): Promise<number> => {
    if (!(await open())) return 0;
    const files = (await api.listAll()).files.filter(
      (f) =>
        (which.id === undefined || f.id === which.id) &&
        // a recording kept without results leaves nothing behind
        (f.kind === which.kind || (which.kind === 'recording' && f.alone)),
    );
    for (const f of files) {
      await api.note({
        kind: 'mark',
        of: f.kind,
        id: f.id,
        why: 'removed',
        gone: f.file,
      });
      await api.remove(f.file);
    }
    updateDriveState((s) => {
      s.moveDeclined = false; // Move is the way back
    });
    return files.filter((f) => f.kind === which.kind).length;
  });

/// The bytes of one item in Drive.
export async function fetchRemote(
  kind: ItemKind,
  id: string,
): Promise<Uint8Array> {
  const f = liveFiles(await api.listAll()).find(
    (x) => x.kind === kind && x.id === id,
  );
  if (!f) throw new DriveError('notfound', 'Not found in Google Drive.');
  const bytes = await api.download(f.file);
  if (kind === 'recording') checkRecordingBytes(bytes);
  else parseRow(bytes, id);
  return bytes;
}
