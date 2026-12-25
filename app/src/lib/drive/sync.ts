// The sync: carries out what `plan.ts` says for this browser's rows (IndexedDB) and the app folder in Google Drive, and
// asks again until nothing is left to do. The rules are in docs/architecture.md, "Deletes and the cloud".
//
// The person and other tabs act between any two awaits here. So every write to this browser looks at the row again in its
// own transaction, and every change of the list of items (`state.ts`) reads it afresh. A run has one `Drive`, so one sign-in,
// from start to end: once that is over it stops, and a step that has begun changes nothing here any more.
import {
  db,
  forgetItem,
  goneKey,
  isDamaged,
  isRecordingOnly,
  named,
  recordingOf,
  rootOf,
  setHeldElsewhere,
  stored,
  type AudioMeta,
  type AudioRecord,
  type StoredRow,
} from '../storage';
import { announceSessionsChanged } from '../crosstab';
import { deleteAllVocalotlData } from '../reset';
import { STORE_RATE } from '../pcm';
import * as api from './api';
import type { Drive } from './api';
import { DriveError } from './errors';
import { hasToken } from './gis';
import {
  clearDriveState,
  emptyState,
  fingerprint,
  KEY_RE,
  loadDriveState,
  saveDriveState,
  updateDriveState,
  type Confirmed,
  type DriveState,
  type Wipe,
} from './state';
import {
  choose,
  idOf,
  keyOf,
  kindOf,
  leaveStore,
  liveFiles,
  onItsWay,
  plan,
  reconcile,
  removal,
  type DriveFile,
  type DriveMark,
  type Entry,
  type Here,
  type HereItem,
  type Kind,
  type Remote,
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
/// Change what this browser remembers of Drive, after an answer.
const remember = (drive: Drive, f: (s: DriveState) => void) => {
  drive.check();
  updateDriveState(f);
};
const setEntry = (drive: Drive, key: string, f: (e: Entry) => void) =>
  remember(drive, (s) => {
    f((s.items[key] ??= { stores: [] }));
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

/// The SHA-256, for one sync, of what never changes: a recording here, by its id, or a file in Drive.
const sums = new Map<string, string>();
async function sumOf(key: string, bytes: () => Promise<Uint8Array>) {
  const known = sums.get(key);
  if (known) return known;
  const sum = await api.sha256(await bytes());
  sums.set(key, sum);
  return sum;
}

/// What this browser holds now. `drive`: the recordings in Drive; one here of the same size as one of them is compared by
/// content, so it gets its checksum.
async function look(
  drive: DriveFile[] = [],
): Promise<Omit<Here, 'entries' | 'allowAudio'>> {
  const sizes = new Set(drive.map((f) => f.size));
  const { saved, blobs, gone } = await stored();
  const items: HereItem[] = [];
  for (const id of new Set([...saved.keys(), ...blobs.keys()])) {
    const r = saved.get(id);
    const readable = !!r && !isDamaged(r);
    const blob = blobs.get(id);
    const rec = blob?.rec ?? recordingOf(id, r);
    items.push({
      id,
      readable,
      root: readable ? rootOf(r) : id,
      hash: readable ? rowHash(r) : '',
      alone: readable && isRecordingOnly(r),
      link: !!r?.audio,
      rec,
      blob: blob?.size,
      sha:
        blob && sizes.has(blob.size)
          ? await sumOf(`here ${rec} ${blob.size}`, async () => {
              const a = await (await db()).get('audio', id);
              return a ? pcmBytes(a.pcm) : new Uint8Array();
            })
          : undefined,
    });
  }
  const g = loadGoal();
  return {
    items,
    goal: g && { id: g.id, hash: fingerprint(goalText(g)) },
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
function exclusive<T>(drive: Drive, f: () => Promise<T>): Promise<T> {
  const go = async (): Promise<T> => {
    drive.check();
    const locks = (navigator as { locks?: LockManager }).locks;
    return locks ? await locks.request('vocalotl-drive-sync', f) : await f();
  };
  const run = last.then(go, go);
  last = run.catch(() => {});
  return run;
}

// ---------------------------------------------------------------------------------------------------------------
// The store: which Google account this is, and "Delete everything".

/// What a device does when the store it knows is not there: another account, or one emptied by "Delete everything" on
/// another device. It keeps what it has, and neither sends nor removes anything until the person signs out and in again.
const otherStore = () =>
  new DriveError(
    'account',
    'This is a different Google account from the one used before. Nothing was uploaded. Sign out, then sign in with the account you want.',
  );
/// The same, where this browser knows that it was emptied: it saw the flag, or the store was there a moment ago.
const emptied = () => new DriveError('emptied', 'Not found in Google Drive.');
/// The store of this sync, asked for by its id: still there, and nobody is emptying it.
async function confirmStore(drive: Drive): Promise<api.Store> {
  const { storeId } = loadDriveState();
  const s = storeId ? await drive.store(storeId) : null;
  if (!s || s.closing) throw emptied();
  return s;
}
/// Google's time, as late as this sync has heard, and whether it has asked for it.
let clock = 0;
let timed = false;
/// How many "Delete everything" have been confirmed here and are not through: a sync that still runs is let end first.
let confirmedHere = 0;
/// Whether a closing request may still arrive at the store. Until it cannot, no recording here goes for one in Drive.
async function mayClose(drive: Drive): Promise<boolean> {
  if (confirmedHere) return true;
  const asked = async () => {
    const s = await confirmStore(drive);
    clock = Math.max(clock, s.time);
    return Object.values(s.asks).some((until) => until >= clock);
  };
  if (!(await asked())) return false;
  if (timed) return true;
  timed = true;
  await drive.touch(loadDriveState().storeId!);
  return asked();
}

const MAX_LISTS = 7;
/// Carry a confirmed "Delete everything" through: every file goes, the store last, so that any device can finish what
/// another began. `known`: files this device knows of. Done only when Drive says that the store is gone, after a list that
/// showed it being emptied and nothing else; a list can be out of date, so it is asked for again.
async function empty(drive: Drive, store: string, known: string[] = []) {
  const erased = new Set<string>();
  const failed = new Set<string>();
  const erase = async (id: string) => {
    try {
      await drive.remove(id);
      erased.add(id);
      failed.delete(id);
    } catch (e) {
      if (!(e instanceof DriveError) || e.signedOut || e.kind === 'offline')
        throw e;
      failed.add(id);
    }
  };
  const close = async (s: api.Store) => {
    if ((await drive.ask(s)) === null) return;
    const { refused, unknown } = await drive.closeStore(s.id);
    if (refused?.kind !== 'notfound' && (refused ?? unknown))
      throw refused ?? unknown;
  };
  let wait = 0;
  for (let n = 0; n < MAX_LISTS && !failed.size; n++) {
    const now = await drive.store(store);
    const d = await drive.listAll();
    // two devices that began at the same moment made a store each: both are emptied
    if (now)
      for (const s of d.stores)
        if (s.id !== store && !s.closing) await close(s);
    // without the store, what is there belongs to a new one, except what was left from this one
    const files = [...(now ? d.all : d.strays), ...known].filter(
      (id) => id !== store && !erased.has(id),
    );
    const last = d.stores.map((s) => s.id);
    for (const id of new Set(files)) if (!last.includes(id)) await erase(id);
    if (files.length) {
      if (now && !failed.size)
        for (const id of last) if (id !== store) await erase(id);
    } else if (!now) return;
    else if (d.stores.some((s) => s.id === store && s.closing))
      await erase(store);
    else await api.pause(wait++);
  }
  const { all } = await drive.listAll();
  throw new DriveError(
    'other',
    `Some files were not deleted (${all.filter((id) => !erased.has(id)).length} left).`,
  );
}
/// The store is gone for good: a session whose recording was only there does not point to it any more.
async function cutLinks(drive: Drive, store: string) {
  const { items } = loadDriveState();
  for (const i of (await look()).items) {
    const e = items[keyOf('recording', i.rec)];
    if (!i.link || i.blob !== undefined || !e?.stores.length) continue;
    if (e.stores.some((s) => s !== store)) continue;
    if (e.file && (await drive.alive(e.file))) continue;
    await cutLink(drive, i.id, i.rec);
  }
}
/// Drive is empty: the note goes, and this browser lets go of the store if it is its own. What was in it does not go up
/// again by itself; what was saved for Drive and never sent still does, a goal edited since too. True: it was its own.
async function unlink(drive: Drive, store: string): Promise<boolean> {
  await cutLinks(drive, store);
  drive.check();
  dropWipe(store);
  const { storeId, items: all, wiping } = loadDriveState();
  if (storeId !== store) return false;
  const goal = loadGoal();
  const items = Object.fromEntries(
    Object.entries(all).map(([key, e]) => {
      const edited =
        goal &&
        key === keyOf('goal', goal.id) &&
        e.agreed !== fingerprint(goalText(goal));
      const waits = e.want && (!e.file || edited);
      return [
        key,
        {
          stores: e.stores.filter((s) => s !== store),
          ...(waits ? { want: true } : {}),
          ...(waits && e.explicit ? { explicit: true } : {}),
        },
      ];
    }),
  );
  if (wiping || Object.keys(items).length)
    saveDriveState({ ...emptyState(), items, ...(wiping ? { wiping } : {}) });
  else clearDriveState();
  await drive.revoke();
  return true;
}

const setWipe = (store: string, f: (w: Wipe) => Wipe | null) =>
  updateDriveState((s) => {
    const { [store]: old, ...others } = s.wiping ?? {};
    const now = old && f(old);
    if (now) s.wiping = { ...others, [store]: now };
    else if (Object.keys(others).length) s.wiping = others;
    else delete s.wiping;
  });
export const dropWipe = (store: string) => void setWipe(store, () => null);
const accountNow = async (drive: Drive) => fingerprint(await drive.account());
/// Whether Drive heard of a confirmed "Delete everything": its flag in the store decides, and nothing else.
/// - `away`: the store is not in this account, or nobody can say whose it is. Nothing is known.
/// - `waits`: it has not, and the request may still arrive.
/// - `no`: it has not, and no longer can: Google does not take that token any more. The note is dropped; nothing was
///   deleted, and the person can confirm again.
/// - `yes`: it has, or the store is gone already. It is carried through.
async function heard(
  drive: Drive,
  store: string,
): Promise<'away' | 'waits' | 'no' | 'yes'> {
  const w = loadDriveState().wiping?.[store];
  if (!w) return 'away';
  let s = await drive.store(store);
  // a store that is there says itself whose it is
  if (!s && w.account !== (await accountNow(drive))) return 'away';
  if (s && !s.closing && !w.sure) {
    const { time } = (await drive.touch(store)) ?? { time: 0 };
    s = await drive.store(store);
    if (s && !s.closing) {
      if (time <= w.until) return 'waits';
      dropWipe(store);
      return 'no';
    }
  }
  setWipe(store, (x) => ({ ...x, sure: true }));
  return 'yes';
}
/// Remove here what a "Delete everything" was confirmed for, once it is sure. Needs no network.
export async function clearHere(): Promise<number> {
  let n = 0;
  for (const [store, w] of Object.entries(loadDriveState().wiping ?? {})) {
    if (!w.sure || !w.here) continue;
    n += await deleteAllVocalotlData(w.here, [store]);
    setWipe(store, ({ here: _, ...x }) => x);
  }
  return n;
}
/// Go on with every "Delete everything" that was confirmed here. True: the one for the store of this browser is complete,
/// and there is nothing to sync with.
async function resume(drive: Drive): Promise<boolean> {
  let done = false;
  for (const store of Object.keys(loadDriveState().wiping ?? {})) {
    const said = await heard(drive, store).catch((e) => {
      // the account is unknown for now: only this note waits
      if (e instanceof DriveError && !e.signedOut && e.kind !== 'offline')
        return 'away';
      throw e;
    });
    if (said !== 'yes') continue;
    await clearHere();
    await empty(drive, store);
    if (await unlink(drive, store)) done = true;
  }
  return done;
}

/// Erase what was sent while its store was being emptied.
async function sweep(drive: Drive, d: api.Folder) {
  for (const id of d.strays) await drive.remove(id);
}
/// Make sure this is the store this browser belongs to; a new browser joins the one it finds, or starts one. False: a
/// "Delete everything" of this browser is now complete, and there is nothing to sync with.
async function open(drive: Drive): Promise<boolean> {
  if (await resume(drive)) return false;
  const { storeId, allowSwitch } = loadDriveState();
  let d = await drive.listAll(storeId);
  if (d.stores.some((s) => s.id === storeId && s.closing))
    remember(drive, (s) => {
      s.away = 'emptied';
    });
  for (const s of d.stores)
    if (s.closing && (await drive.store(s.id))) await empty(drive, s.id);
  if (d.stores.some((s) => s.closing)) d = await drive.listAll(storeId);
  await sweep(drive, d);
  const there: string[] = [];
  for (const { id } of d.stores)
    if (!(await drive.store(id))?.closing) there.push(id);
  if (storeId && !there.includes(storeId)) {
    // the list showed it, and now it is closing or gone: that happened in between
    const known =
      loadDriveState().away === 'emptied' ||
      d.stores.some((s) => s.id === storeId);
    if (known) await cutLinks(drive, storeId);
    if (!allowSwitch) throw known ? emptied() : otherStore();
    remember(drive, (s) => {
      delete s.storeId;
      s.moveDeclined = false;
      const g = loadGoal();
      if (g) s.items[keyOf('goal', g.id)] ??= { stores: [] };
      s.items = leaveStore(s.items);
    });
  }
  const id =
    loadDriveState().storeId ??
    there.sort()[0] ??
    (await drive.note({ kind: 'store' }));
  remember(drive, (s) => {
    s.storeId = id;
    s.allowSwitch = false;
  });
  return true;
}

/// "Delete everything", of what is in `here`. The flag in the store file is the one moment that counts: before Drive has
/// it, nothing is deleted, here or there. A `DriveError` means that it did not get there: nothing was deleted. Any other
/// error means that this is not known yet, or that this browser could not be emptied: it goes on at the next sync.
/// `left`: Drive could not be emptied yet; the next sync goes on with it.
export const wipe = (drive: Drive, here: Confirmed) => {
  confirmedHere++;
  return exclusive(drive, async (): Promise<{
    sessions: number;
    left?: unknown;
  }> => {
    const known = loadDriveState().storeId;
    let store: string;
    if (known && loadDriveState().wiping?.[known]) {
      setWipe(known, (w) => ({ ...w, here: merged(w.here, here) }));
      store = await again(drive, known).catch((e) => {
        // whether the first one was heard is still not known
        throw isOpen(e) ? unanswered() : e;
      });
    } else store = await commit(drive, await mine(drive, known), here);
    setWipe(store, (w) => ({ ...w, sure: true }));
    const files = Object.values(loadDriveState().items).flatMap((e) =>
      e.file && e.stores.includes(store) ? [e.file] : [],
    );
    const sessions = await clearHere().catch(clearHere);
    try {
      await empty(drive, store, files);
      await unlink(drive, store);
      return { sessions };
    } catch (left) {
      return { sessions, left };
    }
  }).finally(() => void confirmedHere--);
};
const unanswered = () => new Error('Google Drive did not answer.');
const isOpen = (e: unknown) => e instanceof DriveError && e.kind !== 'account';
/// The store of this browser; it joins or starts one where it has none.
async function mine(drive: Drive, known?: string): Promise<api.Store> {
  let s = known ? await drive.store(known) : null;
  if (!s) {
    await open(drive);
    s = await drive.store(loadDriveState().storeId!);
  }
  if (!s) throw emptied();
  return s;
}
/// Confirmed once more while the first is not finished: what was confirmed then and now is in its note.
async function again(drive: Drive, store: string): Promise<string> {
  const s = await drive.store(store);
  const { here } = loadDriveState().wiping?.[store] ?? {};
  if (s) return commit(drive, s, here);
  if ((await heard(drive, store)) === 'away') throw otherStore();
  return store;
}
/// Get the flag into the store, and return only when it is there. The note is written before the request goes out; an
/// earlier request that may still arrive keeps its own.
async function commit(
  drive: Drive,
  s: api.Store,
  here?: Confirmed,
): Promise<string> {
  const before = loadDriveState().wiping?.[s.id];
  const account = before?.account ?? (await accountNow(drive));
  const write = (until: number) => {
    updateDriveState((x) => {
      (x.wiping ??= {})[s.id] = {
        account,
        until: Math.max(until, before?.until ?? 0),
        here,
      };
    });
    return s.id;
  };
  if (s.closing) return write(0);
  let own: number | null = null;
  for (const x of (await drive.listAll(s.id)).stores) {
    if (x.closing) continue;
    const asked = await drive.ask(x);
    if (x.id === s.id) own = asked;
  }
  // closed or emptied by another device a moment ago
  if (own === null) return write(0);
  write(own);
  const { refused, unknown } = await drive.closeStore(s.id);
  if (refused && refused.kind !== 'notfound') {
    setWipe(s.id, () => before ?? null);
    throw refused;
  }
  if (!unknown) return s.id;
  const said = await heard(drive, s.id).catch((e) => {
    throw e instanceof DriveError ? unanswered() : e;
  });
  if (said === 'no') throw unknown;
  if (said !== 'yes') throw unanswered();
  return s.id;
}
/// The person confirmed twice: both count.
const merged = (a: Confirmed | undefined, b: Confirmed): Confirmed => ({
  ...b,
  sessions: [...new Set([...(a?.sessions ?? []), ...b.sessions])],
  recordings: [...new Set([...(a?.recordings ?? []), ...b.recordings])],
});

// ---------------------------------------------------------------------------------------------------------------
// The sync.

const MAX_ROUNDS = 12;
/// How often a sync waits for a list that shows what it sent.
const MAX_WAITS = 3;

/// `move`: the person chose Move. What is here is chosen only after Drive has said what was taken out of it.
export const runSync = (
  drive: Drive,
  opts: { allowAudio: boolean; move?: boolean },
) =>
  exclusive(drive, async (): Promise<SyncSummary> => {
    const sum: SyncSummary = {
      pushed: 0,
      pulled: 0,
      removed: 0,
      conflicts: 0,
      skipped: 0,
    };
    sums.clear();
    confirmed.clear();
    clock = 0;
    timed = false;
    try {
      if (!(await open(drive))) return sum;
      await rounds(drive, opts, sum);
    } catch (e) {
      if (e instanceof DriveError && ['account', 'emptied'].includes(e.kind))
        remember(drive, (s) => {
          s.away = e.kind === 'emptied' ? 'emptied' : 'unknown';
        });
      throw e;
    }
    remember(drive, (s) => {
      delete s.away;
      s.lastSyncAt = Date.now();
      delete s.lastError;
    });
    return sum;
  });

async function rounds(
  drive: Drive,
  opts: { allowAudio: boolean; move?: boolean },
  sum: SyncSummary,
) {
  /// Every step is done once: a list that still shows how it was before does not repeat it, and what could not be done (a
  /// damaged file, no space) is left alone in this sync.
  const done = new Set<string>();
  const unreadable = new Set<string>();
  const sent = new Set<string>();
  let { move } = opts;
  let late = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { storeId } = loadDriveState();
    const d = await drive.listAll(storeId);
    if (
      !d.stores.some((s) => s.id === storeId) ||
      d.stores.some((s) => s.closing)
    ) {
      await sweep(drive, d);
      throw emptied();
    }
    await addSums(drive, d.files);
    const stores = d.stores.map((s) => s.id);
    const here = await look(d.files.filter((f) => f.kind === 'recording'));
    remember(drive, (s) => {
      s.items = reconcile(s.items, d, here.gone, stores);
      const g = here.goal;
      const e = g && s.items[keyOf('goal', g.id)];
      if (e && d.files.some((f) => f.file === e.file && f.hash === g.hash))
        e.agreed = g.hash;
    });
    if (move) await chooseAll();
    move = false;
    const files = d.files.filter(
      (f) => !unreadable.has(f.file) || f.id === here.goal?.id,
    );
    const steps = plan(
      { ...here, entries: loadDriveState().items, allowAudio: opts.allowAudio },
      { ...d, files },
      stores,
    ).filter((s) => !done.has(JSON.stringify(s)));
    if (!steps.length) {
      const shown = [...sent].every((id) => d.all.includes(id));
      if (shown || late === MAX_WAITS) return;
      await api.pause(late++); // the list does not show yet what was just sent
    }
    for (const s of steps) {
      done.add(JSON.stringify(s));
      try {
        drive.check();
        await carry(drive, s, sum, sent);
      } catch (e) {
        if (e instanceof DriveError && e.kind !== 'notfound') throw e;
        if (e instanceof DriveError) continue; // taken away by another device
        if (s.do === 'fetch' && s.from.kind === 'goal')
          unreadable.add(s.from.file);
        sum.skipped++;
      }
    }
  }
}
/// Recordings of one size are told apart by their checksum. Drive gives it "if available"; else the file is read.
async function addSums(drive: Drive, files: DriveFile[]) {
  const all = files.filter((f) => f.kind === 'recording' && !f.out);
  const here = [...(await stored()).blobs.values()];
  const sizes = [...all, ...here].map((x) => x.size);
  for (const f of all)
    if (!f.sha && sizes.filter((n) => n === f.size).length > 1)
      f.sha = await sumOf(`file ${f.file}`, () => drive.download(f.file)).catch(
        (e) => {
          if (e instanceof DriveError && e.kind === 'notfound')
            return undefined;
          throw e;
        },
      );
}

interface Now {
  row?: StoredRow;
  blob?: AudioRecord;
  /// Whether something was deleted for good.
  gone: (kind: 'progress' | 'recording', id: string) => boolean;
}
interface Change {
  row?: StoredRow | null;
  blob?: AudioRecord | null;
}
/// Change saved sessions and their recordings in one transaction, unless they were deleted for good. `f` gets what is
/// there now, in the order of `ids`, and says what each becomes.
async function changeRows(
  drive: Drive,
  ids: string[],
  f: (...now: Now[]) => (Change | undefined)[] | undefined,
) {
  const tx = (await db()).transaction(
    ['sessions', 'audio', 'gone'],
    'readwrite',
  );
  const sessions = tx.objectStore('sessions');
  const audio = tx.objectStore('audio');
  const keys = new Set(await tx.objectStore('gone').getAllKeys());
  const gone: Now['gone'] = (kind, id) => keys.has(goneKey(kind, id));
  const now: Now[] = [];
  for (const id of ids)
    now.push({
      row: await sessions.get(id),
      blob: await audio.get(id),
      gone,
    });
  drive.check();
  const to = ids.some((id) => gone('progress', id)) ? [] : (f(...now) ?? []);
  for (const [n, c] of to.entries()) {
    if (c?.row) await sessions.put(c.row);
    if (c?.row === null) await sessions.delete(ids[n]);
    if (c?.blob) await audio.put(c.blob);
    if (c?.blob === null) await audio.delete(ids[n]);
  }
  await tx.done;
  announceSessionsChanged();
}
/// A recording as the one of another session, or under another id.
const as = (id: string, rec: string, b: AudioRecord): AudioRecord => ({
  id,
  rate: b.rate,
  pcm: b.pcm,
  ...(rec === id ? {} : { rec }),
});
const withAudio = (row: StoredRow, audio?: AudioMeta) =>
  ({ ...row, audio }) as StoredRow;
/// A session under another id.
const renamed = (row: StoredRow, id: string): StoredRow => {
  const { origin: _, ...r } = row;
  const root = rootOf(row);
  return { ...r, id, ...(root === id ? {} : { origin: root }) };
};
/// The same content as a session of its own.
const apart = (row: StoredRow, id: string): StoredRow => {
  const { origin: _, ...r } = row;
  return { ...r, id };
};
/// What was chosen under one id stays so under another (or is dropped: `to` null).
const rekey = (from: string, to: string | null) =>
  updateDriveState(({ items }) => {
    const e = items[from];
    if (to && e?.want && !items[to]?.want)
      items[to] = choose(items[to], e.explicit);
    if (e && !e.file && !e.stores.length) delete items[from];
  });

async function carry(
  drive: Drive,
  s: Step,
  sum: SyncSummary,
  sent: Set<string>,
) {
  switch (s.do) {
    case 'forget':
      if (s.kind === 'goal') {
        forgetGoal(s.id);
        reloadGoal();
      } else await forgetItem(s.kind, s.id, s.rec);
      sum.removed++;
      return;
    case 'adopt':
      return adopt(drive, s);
    case 'split':
      return split(drive, s);
    case 'relabel':
      await changeRows(drive, [s.id], ({ row, blob }) => {
        if (!blob || recordingOf(s.id, row, blob) !== s.from) return;
        const b = as(s.id, s.to, blob);
        return [{ row: row && withAudio(row, metaOf(s.id, b, null)), blob: b }];
      });
      return void rekey(keyOf('recording', s.from), keyOf('recording', s.to));
    case 'link':
      return changeRows(drive, [s.id], ({ row, blob, gone }) => {
        const rec = blob ? recordingOf(s.id, row, blob) : s.to?.id;
        if (!row || !rec || gone('recording', rec)) return;
        if (blob ? row.audio : !s.to) return;
        return [{ row: withAudio(row, metaOf(s.id, blob, s.to)) }];
      });
    case 'unlink':
      if (s.file && (await drive.alive(s.file))) return;
      return cutLink(drive, s.id, s.rec);
    case 'release':
      return release(drive, s.id, s.of);
    case 'mark':
      if (await drive.alive(s.keep)) await note(drive, s.mark);
      return;
    case 'erase':
      if (s.keep && !(await drive.alive(s.keep))) return;
      if (s.unless && (await drive.alive(s.unless))) return;
      return erase(drive, s.files, s.why, s.mark);
    case 'fetch':
      return fetchItem(drive, s, sum);
    case 'send':
      return send(drive, s, sum, sent);
    case 'check':
      return void (await check(drive, s));
    case 'write-goal': {
      if ((await drive.alive(s.file))?.hash !== s.base) return;
      const o = await outgoing('goal', s.id, s.id);
      if (!o) return;
      for (let i = 0; i < 2; i++) {
        await drive.upload(s.file, o.props, o.bytes, true);
        if (api.sameBytes(await drive.download(s.file), o.bytes)) {
          sure(drive, keyOf('goal', s.id), s.file, o.props);
          sum.pushed++;
          return;
        }
      }
      throw mismatch();
    }
  }
}

const inStore = () => ({ in: loadDriveState().storeId });
const note = (drive: Drive, m: DriveMark) =>
  drive.note({ kind: 'mark', ...m, ...inStore() });
/// Erase files in Drive. Each file says so itself first, then the mark, so that any device can finish it, and nothing that
/// asks for the file still counts on it.
async function erase(
  drive: Drive,
  files: string[],
  why?: 'deleted' | 'removed',
  mark?: DriveMark,
) {
  if (why) for (const f of files) await drive.announce(f, why);
  if (mark) await note(drive, mark);
  for (const f of files) await drive.remove(f);
}

/// What a row says of its recording: the one stored here, or the one in Drive.
function metaOf(
  session: string,
  blob: AudioRecord | undefined,
  inDrive: Remote | null,
): AudioMeta | undefined {
  const id = blob ? recordingOf(session, undefined, blob) : inDrive?.id;
  if (!id) return undefined;
  const bytes = blob?.pcm.byteLength ?? inDrive!.size;
  const rate = blob?.rate ?? (inDrive!.rate || STORE_RATE);
  if (bytes % 2 || rate < MIN_RATE || rate > MAX_RATE)
    throw new Error('A saved recording is damaged.');
  return { rate, samples: bytes / 2, bytes, ...named(session, id) };
}

/// A session goes on under another id. Its recording comes along; a second one gets a session of its own.
async function adopt(drive: Drive, s: Step & { do: 'adopt' }) {
  if (s.keep && !(await drive.alive(s.keep))) return;
  let alone = false;
  await changeRows(drive, [s.id, s.into, s.own], (from, to, own) => {
    const { row, blob } = from;
    const target = to.row && !isDamaged(to.row) ? to.row : undefined;
    const readable = row && !isDamaged(row) ? row : undefined;
    const kept = target ?? (readable && renamed(readable, s.into));
    if (!kept) return;
    if (!blob) {
      const audio =
        metaOf(s.into, to.blob, null) ??
        target?.audio ??
        (row?.audio && {
          ...row.audio,
          id: recordingOf(s.id, row),
        });
      return [{ row: null }, { row: withAudio(kept, audio) }];
    }
    const rec = recordingOf(s.id, row, blob);
    const same = to.blob && sameSound(to.blob, blob);
    const free =
      !to.blob && (!target?.audio || recordingOf(s.into, target) === rec);
    if (same || free || (s.twin && !to.blob)) {
      const b = to.blob ?? as(s.into, s.twin ?? rec, blob);
      return [
        { row: null, blob: null },
        { row: withAudio(kept, metaOf(s.into, b, null)), blob: b },
      ];
    }
    if (own.row || own.blob) return;
    alone = true;
    const b = as(s.own, rec, blob);
    return [
      { row: null, blob: null },
      { row: withAudio(kept, target ? target.audio : undefined) },
      { row: withAudio(apart(kept, s.own), metaOf(s.own, b, null)), blob: b },
    ];
  });
  const was = loadDriveState().items[keyOf('progress', s.id)];
  if (alone && (was?.want || !s.keep)) enroll('progress', s.own);
  if (!(await (await db()).getKey('sessions', s.id)))
    rekey(keyOf('progress', s.id), null);
}
const sameSound = (a: AudioRecord, b: AudioRecord) =>
  a.rate === b.rate && api.sameBytes(pcmBytes(a.pcm), pcmBytes(b.pcm));

/// A session has two recordings: the one here, or one in Drive (`with`), goes to a session of its own.
async function split(
  drive: Drive,
  { id, own, with: file }: Step & { do: 'split' },
) {
  let alone = false;
  await changeRows(drive, [id, own], ({ row, blob }, other) => {
    if (!row || isDamaged(row) || other.blob) return;
    const rec = recordingOf(id, row, blob);
    const its = file ? rec === file.id : true;
    if (file ? !!other.row : !blob || rec === id) return;
    alone = true;
    const b = its && blob ? as(own, rec, blob) : undefined;
    return [
      its ? { row: withAudio(row), blob: blob && null } : {},
      {
        row: withAudio(apart(row, own), metaOf(own, b, file ?? null)),
        blob: b,
      },
    ];
  });
  if (alone) enroll('progress', own);
}

/// A session does not point to a recording that is nowhere; one kept without results goes with it.
const cutLink = (drive: Drive, id: string, rec: string) =>
  changeRows(drive, [id], ({ row, blob }) => {
    if (!row?.audio || blob || recordingOf(id, row) !== rec) return;
    return [{ row: isRecordingOnly(row) ? null : withAudio(row) }];
  });

/// A recording here goes only after Drive has shown one that sounds the same (`plan.ts`), in a store that nobody is
/// emptying or may be about to, and that very file is still there: it is asked for last, right before the transaction.
async function release(drive: Drive, id: string, of: DriveFile) {
  if ((await mayClose(drive)) || !(await drive.alive(of.file))) return;
  await changeRows(drive, [id], ({ row, blob }) => {
    if (!row?.audio || !blob || recordingOf(id, row, blob) !== of.id) return;
    return [{ row: withAudio(row, metaOf(id, blob, null)), blob: null }];
  });
}

async function fetchGoal(drive: Drive, from: DriveFile, sum: SyncSummary) {
  const f = await drive.alive(from.file);
  const before = loadGoal();
  const text = before && goalText(before);
  if (!f || (text && fingerprint(text) === f.hash)) return;
  const fresh = parseGoal(
    JSON.parse(new TextDecoder().decode(await drive.download(f.file))),
  );
  if (fresh?.id !== f.id || fingerprint(goalText(fresh)) !== f.hash)
    throw new Error('The goal in Google Drive is damaged.');
  const now = loadGoal();
  if ((now && goalText(now)) !== text || goneGoals().includes(f.id)) return;
  const agreed =
    before && loadDriveState().items[keyOf('goal', before.id)]?.agreed;
  // a goal set or changed here gives way: the person is told
  const lost =
    !!text &&
    (before.id !== f.id ||
      agreed !== fingerprint(text) ||
      f.n <= (before.n ?? 0));
  if (lost) {
    sum.conflicts++;
    updateDriveState((s) => {
      s.lastConflicts++;
    });
  }
  saveGoal(fresh);
  setEntry(drive, keyOf('goal', f.id), (e) => {
    e.agreed = f.hash;
  });
  reloadGoal();
  sum.pulled++;
}
async function fetchItem(
  drive: Drive,
  s: Step & { do: 'fetch' },
  sum: SyncSummary,
) {
  const f = s.from;
  if (f.kind === 'goal') return fetchGoal(drive, f, sum);
  const fresh = parseRow(await drive.download(f.file), f.id);
  await changeRows(drive, [f.id], ({ row, blob, gone }) => {
    if (row && !isDamaged(row)) return;
    const there = s.link && !gone('recording', s.link.id) ? s.link : null;
    const audio = metaOf(f.id, blob, there);
    if (!audio && isRecordingOnly(fresh)) return;
    sum.pulled++;
    return [{ row: withAudio(fresh, audio) }];
  });
}

/// An item as it goes to Drive; null when it is not here any more. `of`: the session of a recording.
async function outgoing(
  kind: Kind,
  id: string,
  of: string,
): Promise<{ props: api.FileProps; bytes: Uint8Array } | null> {
  if (kind === 'goal') {
    const g = loadGoal();
    if (g?.id !== id) return null;
    const text = goalText(g);
    return {
      props: { kind, id, hash: fingerprint(text), n: g.n ?? 0, ...inStore() },
      bytes: enc.encode(text),
    };
  }
  const d = await db();
  const row = await d.get('sessions', of);
  if (!row || isDamaged(row)) return null;
  const a = await d.get('audio', of);
  if (kind === 'progress')
    return {
      props: {
        kind,
        id,
        root: rootOf(row),
        hash: rowHash(row),
        alone: isRecordingOnly(row),
        ...(a ? { awaits: recordingOf(of, row, a) } : {}),
        ...inStore(),
      },
      bytes: enc.encode(rowText(row)),
    };
  if (!a || recordingOf(of, row, a) !== id) return null;
  return {
    props: { kind, id, of, rate: a.rate, ...inStore() },
    bytes: pcmBytes(a.pcm),
  };
}

const mismatch = () =>
  new DriveError(
    'mismatch',
    'A copy in Google Drive did not match. Nothing was lost; try again.',
  );

/// Upload an item, read it back and compare. Its file id is remembered first: from now on a delete knows that Drive has to
/// hear of it, and a retry asks for this very file. The file names its store: if that is emptied meanwhile, the file goes
/// too, here or at the next sync of any device.
async function send(
  drive: Drive,
  s: Step & { do: 'send' },
  sum: SyncSummary,
  sent: Set<string>,
) {
  const key = keyOf(s.kind, s.id);
  for (let i = 0; i < 2; i++) {
    const e = loadDriveState().items[key];
    if (e?.file) {
      const there = await drive.alive(e.file);
      if (!there && !e.unsure) {
        // it was there and is gone: not sent again by itself. Move offers it, and a later list may say why it went
        setEntry(drive, key, (x) => {
          delete x.want;
          delete x.explicit;
        });
        return;
      }
      if (there) {
        if (!e.unsure || (await check(drive, { ...s, file: e.file })))
          return void sent.add(e.file);
      }
    }
    const o = await outgoing(s.kind, s.id, s.of);
    if (!o) return;
    const file = await drive.generateId();
    const { storeId } = loadDriveState();
    const knows = (x: Entry) => {
      if (storeId && !x.stores.includes(storeId)) x.stores.push(storeId);
    };
    setEntry(drive, key, (x) => {
      Object.assign(x, { want: true, file, unsure: true });
      knows(x);
    });
    // Drive is told of the recording that is to follow, so it has to hear of its delete
    if (o.props.kind === 'progress' && o.props.awaits)
      setEntry(drive, keyOf('recording', o.props.awaits), knows);
    await drive.upload(file, o.props, o.bytes).catch((err) => {
      if (!(err instanceof DriveError && err.kind === 'exists')) throw err;
    });
    if (api.sameBytes(await drive.download(file), o.bytes)) {
      try {
        await confirmStore(drive);
      } catch (err) {
        if (err instanceof DriveError && err.kind === 'emptied') {
          await drive.remove(file);
          await sweep(drive, await drive.listAll(loadDriveState().storeId));
        }
        throw err;
      }
      sure(drive, key, file, o.props);
      sent.add(file);
      sum.pushed++;
      return;
    }
    await drive.remove(file);
  }
  throw mismatch();
}
/// Files that Drive has shown by their id in this sync, with the right content.
const confirmed = new Set<string>();
const sure = (drive: Drive, key: string, file: string, p: api.FileProps) =>
  setEntry(drive, key, (e) => {
    if (e.file !== file) return;
    confirmed.add(file);
    delete e.unsure;
    if (p.kind === 'goal') e.agreed = p.hash;
  });

/// Compare what this device sent with the copy here. False: it arrived damaged, is erased and has to be sent anew.
async function check(
  drive: Drive,
  s: {
    kind: Kind;
    id: string;
    of: string;
    file: string;
  },
): Promise<boolean> {
  const key = keyOf(s.kind, s.id);
  const mine = () => {
    const e = loadDriveState().items[key];
    return e?.file === s.file && !!e.unsure;
  };
  const bytes = await drive.download(s.file);
  const o = await outgoing(s.kind, s.id, s.of);
  if (!o || !mine()) return true;
  if (api.sameBytes(bytes, o.bytes)) {
    sure(drive, key, s.file, o.props);
    return true;
  }
  await drive.remove(s.file);
  setEntry(drive, key, (e) => {
    if (e.file !== s.file) return;
    delete e.file;
    delete e.unsure;
  });
  return false;
}

// ---------------------------------------------------------------------------------------------------------------
// What is waiting, without the network.

export async function pendingParts(
  allowAudio: boolean,
): Promise<{ sessions: number; recordings: number }> {
  const { items: entries, storeId } = loadDriveState();
  const { items, goal, gone } = await look();
  const n = { sessions: 0, recordings: 0 };
  for (const [key, e] of Object.entries(entries))
    if (gone.has(key) && storeId && e.stores.includes(storeId))
      n[kindOf(key) === 'recording' ? 'recordings' : 'sessions']++;
  for (const i of items) {
    if (!i.readable) continue;
    const p = entries[keyOf('progress', i.id)];
    const going = onItsWay(entries, i, allowAudio);
    // one kept without results goes with its recording, or not at all
    if (p?.want && !p.up && (going || !i.alone || i.blob === undefined))
      n.sessions++;
    if (going) n.recordings++;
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

/// Whether everything here is in Drive now: each file is asked for by its id, unless this sync has just done that.
export async function allInDrive(drive: Drive): Promise<boolean> {
  const { items: entries } = loadDriveState();
  const { items, goal } = await look();
  const keys = items
    .filter((i) => i.readable && !(i.alone && !i.link && i.blob === undefined))
    .flatMap((i) => [
      keyOf('progress', i.id),
      ...(i.blob === undefined ? [] : [keyOf('recording', i.rec)]),
    ]);
  if (goal) keys.push(keyOf('goal', goal.id));
  const files = keys.map((key) => {
    const e = entries[key];
    return e?.want && !e.unsure ? e.file : undefined;
  });
  const ask = files.filter((f) => !f || !confirmed.has(f));
  while (ask.length)
    for (const there of await Promise.all(
      ask.splice(0, 8).map((f) => (f ? drive.alive(f) : null)),
    ))
      if (!there) return false;
  return true;
}

/// Is this item (a session id) fully in Drive? Used by the status line on the result.
export async function itemSynced(id: string): Promise<boolean> {
  const { items, away } = loadDriveState();
  if (away || !items[keyOf('progress', id)]?.up) return false;
  const blob = await (await db()).get('audio', id);
  const rec = blob && recordingOf(id, undefined, blob);
  return !rec || !items[keyOf('recording', rec)]?.want;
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

/// The saved items that are not in Drive and not on their way. A recording is chosen with its session.
async function notChosen(
  allowAudio: boolean,
): Promise<{
  sessions: HereItem[];
  recordings: HereItem[];
}> {
  const { items: entries } = loadDriveState();
  const { items } = await look();
  const free = (kind: ItemKind, id: string) => {
    const e = entries[keyOf(kind, id)];
    return !e?.want && !e?.up;
  };
  const readable = items.filter((i) => i.readable);
  return {
    sessions: readable.filter(
      (i) => free('progress', i.id) && !(i.alone && i.blob === undefined),
    ),
    recordings: readable.filter(
      (i) =>
        i.blob !== undefined &&
        !entries[keyOf('recording', i.rec)]?.up &&
        !onItsWay(entries, i, allowAudio),
    ),
  };
}
/// How many there are (the Move offer). A recording kept alone counts as a recording.
export async function movable(allowAudio: boolean) {
  const { sessions, recordings } = await notChosen(allowAudio);
  return {
    sessions: sessions.filter((i) => !i.alone).length,
    recordings: recordings.length,
  };
}
/// Move: every item here is chosen for Drive, its recording too.
export async function chooseAll() {
  const { sessions } = await notChosen(true);
  const held = (await look()).items.filter(
    (i) => i.readable && i.blob !== undefined,
  );
  const goal = loadGoal();
  updateDriveState(({ items }) => {
    const add = (key: string, explicit = false) => {
      items[key] = choose(items[key], explicit);
    };
    for (const { id } of sessions) add(keyOf('progress', id));
    for (const { rec } of held) add(keyOf('recording', rec), true);
    if (goal) add(keyOf('goal', goal.id));
  });
}
/// A goal saved with Drive as the place belongs in Drive.
export function chooseGoal() {
  const goal = loadGoal();
  if (goal)
    updateDriveState(({ items }) => {
      const key = keyOf('goal', goal.id);
      items[key] = choose(items[key]);
    });
}

// ---------------------------------------------------------------------------------------------------------------
// Reading what is in Drive, and deleting only there.

/// `of`: the session of a recording (else its own id).
export interface RemoteItem {
  kind: ItemKind;
  id: string;
  of: string;
  bytes: number;
}
const listed = (drive: Drive) => drive.listAll(loadDriveState().storeId);
export async function listRemoteItems(): Promise<RemoteItem[]> {
  const { items, recordings } = liveFiles(await listed(api.connect()));
  return [
    ...items.flatMap((f) =>
      f.kind === 'progress'
        ? [{ kind: f.kind, id: f.id, of: f.id, bytes: f.size }]
        : [],
    ),
    ...[...recordings].flatMap(([of, list]) =>
      list.map((f) => ({
        kind: 'recording' as const,
        id: f.id,
        of,
        bytes: f.size,
      })),
    ),
  ];
}

/// "Recordings on this device": a recording that is in Drive keeps its link.
setHeldElsewhere(
  (rec) => !!loadDriveState().items[keyOf('recording', rec)]?.up,
);

const recordingsHere = async () =>
  (await look()).items.flatMap((i) => (i.blob === undefined ? [] : [i.rec]));
/// Whether this device has no copy of a recording.
export const recordingOnlyInDrive = async (rec: string): Promise<boolean> =>
  !(await recordingsHere()).includes(rec);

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
    const d = await listed(api.connect());
    if (storeId && !d.stores.some((s) => s.id === storeId)) throw otherStore();
    there = [...liveFiles(d).recordings.values()].flat().map((f) => f.id);
  }
  const here = await recordingsHere();
  return {
    onlyHere: here.filter((id) => !there.includes(id)).length,
    onlyInDrive: there.filter((id) => !here.includes(id)).length,
  };
}

/// Delete files from Drive only. Each leaves a mark, so that no device sends them again; copies on devices stay.
/// Returns how many recordings or sessions went.
export const takeOut = (drive: Drive, which: { kind: ItemKind; id?: string }) =>
  exclusive(drive, async (): Promise<number> => {
    if (!(await open(drive))) return 0;
    const d = await listed(drive);
    const { items, recordings } = liveFiles(d);
    const wanted = d.files.filter(
      (f) =>
        f.kind === which.kind && (which.id === undefined || f.id === which.id),
    );
    if (which.id !== undefined && !wanted.length) {
      const { file } =
        loadDriveState().items[keyOf(which.kind, which.id)] ?? {};
      const f = file && (await drive.alive(file)); // an old list
      if (!f) throw new DriveError('notfound', 'Not found in Google Drive.');
      wanted.push(f);
    }
    // a recording kept without results leaves nothing behind; its row goes first, so that it never stays alone
    const rows = items.filter(
      (f) =>
        f.alone &&
        which.kind === 'recording' &&
        recordings.get(f.id)?.every((r) => wanted.includes(r)),
    );
    for (const f of [...rows, ...wanted]) {
      // no longer "in Drive", even if this is stopped before the answer
      remember(drive, ({ items: mine }) => {
        for (const e of Object.values(mine)) if (e.file === f.file) delete e.up;
      });
      await erase(drive, [f.file], 'removed', removal(f));
      remember(drive, ({ items: mine }) => {
        for (const [key, { stores, file }] of Object.entries(mine))
          if (file === f.file) mine[key] = { stores };
      });
    }
    remember(drive, (s) => {
      s.moveDeclined = false; // Move is the way back
    });
    return wanted.length;
  });

/// The bytes of one item in Drive.
export async function fetchRemote(
  kind: ItemKind,
  id: string,
): Promise<Uint8Array> {
  const drive = api.connect();
  const { items, recordings } = liveFiles(await listed(drive));
  const f = [...items, ...[...recordings.values()].flat()].find(
    (x) => x.kind === kind && x.id === id,
  );
  if (!f) throw new DriveError('notfound', 'Not found in Google Drive.');
  const bytes = await drive.download(f.file);
  if (kind === 'recording') checkRecordingBytes(bytes);
  else parseRow(bytes, id);
  return bytes;
}
