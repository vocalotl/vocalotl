// Everything Vocalotl itself stores in this browser, and the full reset. Other sites' data is never touched: only the
// names listed here are removed. When a new key or database is added anywhere in the app, add it to OWNED_STORAGE
// (reset.test.ts fails if the app code uses a vocalotl-* name that is not listed).
import { announceSessionsChanged } from './crosstab';
import { THEME_KEY } from '../design/theme';
import { MIC_KEY } from './micpref';
import { clearGoal, GOAL_KEY, goneGoals, loadGoal } from './goal';
import { STORAGE_SETTINGS_KEY } from './storageSettings';
import { PERCEPTION_KEY } from './perceptionSetting';
import { PASSAGE_KEY } from './passages';
import { reloadGoal } from './goalStore.svelte';
import { untold } from './drive/plan';
import {
  clearDriveState,
  DRIVE_STATE_KEY,
  emptyState,
  fingerprint,
  loadDriveState,
  saveDriveState,
  type Confirmed,
} from './drive/state';
import {
  countDamaged,
  db,
  isRecordingOnly,
  listSessions,
  recordingOf,
  stored,
} from './storage';

/// Name of the listening-audit database (the dev-only #/listen page, lib/listen.ts); kept here so a reset still empties ratings of an earlier session without shipping the page.
export const LISTEN_DB = 'vocalotl-listening';

export const OWNED_STORAGE = {
  /// localStorage keys: the goal (what to work on), theme, chosen microphone id, storage settings, the text last read, Drive sync state
  /// (no token: that lives in memory only).
  localStorage: [
    GOAL_KEY,
    THEME_KEY,
    MIC_KEY,
    STORAGE_SETTINGS_KEY,
    DRIVE_STATE_KEY,
    PERCEPTION_KEY,
    PASSAGE_KEY,
  ],
  /// IndexedDB databases and the object stores in them.
  indexedDB: {
    vocalotl: ['sessions', 'audio', 'gone'],
    [LISTEN_DB]: ['state'],
  } as Record<string, string[]>,
  /// Not used by Vocalotl, listed so that a reader sees they were checked: no cookies, sessionStorage, Cache API,
  /// service worker or OPFS.
  unused: ['cookies', 'sessionStorage', 'Cache API', 'service worker', 'OPFS'],
} as const;

/// What a reset would remove, for the confirmation text.
export async function ownedSummary(): Promise<{
  sessions: number;
  /// Recordings in the browser, with or without a result.
  recordings: number;
  localKeys: string[];
  listening: boolean;
}> {
  const localKeys: string[] = [];
  try {
    // The storage settings alone are not data to delete (they are removed with everything else, but never block "no data").
    for (const k of OWNED_STORAGE.localStorage)
      if (
        k !== STORAGE_SETTINGS_KEY &&
        k !== DRIVE_STATE_KEY &&
        k !== PERCEPTION_KEY &&
        k !== PASSAGE_KEY &&
        localStorage.getItem(k) !== null &&
        !(k === GOAL_KEY && !loadGoal() && goneGoals().length) // only the ids of removed goals
      )
        localKeys.push(k);
  } catch {
    /* storage blocked: nothing to remove there */
  }
  return {
    sessions: (await listSessions()).length + (await countDamaged()),
    recordings: await (await db()).count('audio'),
    localKeys,
    listening: await listeningHasData(),
  };
}

async function listeningHasData(): Promise<boolean> {
  try {
    const dbs = (await indexedDB.databases?.()) ?? [];
    if (!dbs.some((d) => d.name === LISTEN_DB)) return false;
    return await new Promise<boolean>((ok) => {
      const open = indexedDB.open(LISTEN_DB);
      open.onerror = () => ok(false);
      open.onsuccess = () => {
        const d = open.result;
        if (!d.objectStoreNames.contains('state')) {
          d.close();
          return ok(false);
        }
        const c = d.transaction('state').objectStore('state').count();
        c.onsuccess = () => {
          d.close();
          ok(c.result > 0);
        };
        c.onerror = () => {
          d.close();
          ok(false);
        };
      };
    });
  } catch {
    return false;
  }
}

/// Empty every object store of one database that exists. Clearing (not deleting the database) works while another
/// open tab holds a connection. An absent database is not created.
async function clearDatabase(name: string): Promise<void> {
  const dbs = (await indexedDB.databases?.()) ?? [{ name }];
  if (!dbs.some((d) => d.name === name)) return;
  await new Promise<void>((ok, fail) => {
    const open = indexedDB.open(name);
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const d = open.result;
      d.onversionchange = () => d.close();
      const stores = Array.from(d.objectStoreNames);
      if (!stores.length) {
        d.close();
        return ok();
      }
      const tx = d.transaction(stores, 'readwrite');
      for (const s of stores) tx.objectStore(s).clear();
      tx.oncomplete = () => {
        d.close();
        ok();
      };
      tx.onerror = tx.onabort = () => {
        d.close();
        fail(tx.error);
      };
    };
  });
}

const goalMark = () => {
  const g = loadGoal();
  return g ? `${g.id} ${g.n ?? 0}` : undefined;
};
/// What is here now, for a "Delete everything" that is confirmed now.
export async function confirmNow(): Promise<Confirmed> {
  const { saved, blobs } = await stored();
  const settings: Record<string, string> = {};
  try {
    for (const k of OWNED_STORAGE.localStorage) {
      const v = localStorage.getItem(k);
      if (v !== null && k !== DRIVE_STATE_KEY && k !== GOAL_KEY)
        settings[k] = fingerprint(v);
    }
  } catch {
    /* storage blocked */
  }
  const goal = goalMark();
  return {
    sessions: [...new Set([...saved.keys(), ...blobs.keys()])],
    recordings: [
      ...new Set([
        ...[...blobs.values()].map((b) => b.rec),
        ...[...saved].flatMap(([id, r]) =>
          r.audio ? [recordingOf(id, r)] : [],
        ),
      ]),
    ],
    settings,
    ...(goal ? { goal } : {}),
  };
}

/// Remove what was here when the person confirmed `what`, and nothing that came since. Returns how many sessions were
/// removed. What stays too: notes of an unfinished "Delete everything", and the ids of deleted items that another Drive
/// store has yet to hear of (not `emptied`), or they would come back.
export async function deleteAllVocalotlData(
  what?: Confirmed,
  emptied: string[] = [],
): Promise<number> {
  const { sessions, recordings, settings, goal } = what ?? (await confirmNow());
  const d = await db();
  const goals = goneGoals();
  const gone = new Set([
    ...(await d.getAllKeys('gone')),
    ...goals.map((id) => `goal/${id}`),
  ]);
  const before = loadDriveState().items;
  const waiting = untold(before, gone, emptied);
  const keep = (key: string) => key in waiting;
  let n = 0;
  const tx = d.transaction(['sessions', 'audio', 'gone'], 'readwrite');
  const rows = tx.objectStore('sessions');
  const audio = tx.objectStore('audio');
  for (const id of sessions) {
    const row = await rows.get(id);
    const blob = await audio.get(id);
    // a recording that an import has put here since
    if (blob && !recordings.includes(recordingOf(id, row, blob))) continue;
    if (row && !isRecordingOnly(row)) n++;
    await rows.delete(id);
    await audio.delete(id);
  }
  for (const key of gone)
    if (!keep(key)) await tx.objectStore('gone').delete(key);
  await tx.done;
  await clearDatabase(LISTEN_DB);
  // what is here now came since, and is still chosen for Drive where it was
  const { saved, blobs } = await stored();
  const used = saved.size + blobs.size > 0;
  try {
    for (const [k, v] of Object.entries(settings))
      // whoever recorded since goes on with the choices that were made for it
      if (
        !(used && k === STORAGE_SETTINGS_KEY) &&
        fingerprint(localStorage.getItem(k) ?? '') === v
      )
        localStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
  if (goalMark() === goal) clearGoal(goals.filter((id) => keep(`goal/${id}`)));
  reloadGoal();
  const since = new Set([
    ...[...saved.keys()].map((id) => `progress/${id}`),
    ...[...blobs.values()].map((b) => `recording/${b.rec}`),
    ...[...saved].flatMap(([id, r]) =>
      r.audio ? [`recording/${recordingOf(id, r)}`] : [],
    ),
    `goal/${loadGoal()?.id}`,
  ]);
  const { items: entries, ...drive } = loadDriveState();
  const items = {
    ...Object.fromEntries(
      Object.entries(entries).filter(
        ([key]) => since.has(key) || !(key in before),
      ),
    ),
    ...waiting,
  };
  if (drive.wiping) saveDriveState({ ...drive, items });
  else if (Object.keys(items).length)
    saveDriveState({ ...emptyState(), items });
  else clearDriveState();
  announceSessionsChanged();
  return n;
}
