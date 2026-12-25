// What a sync does, as a pure function of what is here and what is in Drive. The table and its reasons are in
// docs/architecture.md, "Deletes and the cloud"; `sync.ts` carries the steps out and asks again until none is left.

export type Kind = 'progress' | 'recording' | 'goal';
export const keyOf = (kind: Kind, id: string) => `${kind}/${id}`;

/// An item in Drive. Sessions and recordings never change after they are saved; a goal has an edit count `n`.
export interface DriveFile {
  file: string;
  kind: Kind;
  id: string;
  size: number;
  /// The session this one was restored from (its own id when it is no copy).
  root: string;
  /// Fingerprint of the content.
  hash: string;
  n: number;
  /// A recording kept without results: nothing without its recording.
  alone: boolean;
  /// Samples per second of a recording.
  rate?: number;
}
/// A mark in Drive, never changed or removed. `deleted`: the person deleted the item, everywhere, for good. `copy`: the
/// same item is there under another id. `removed`: this one Drive file was taken out; copies on devices stay.
export interface DriveMark {
  of: Kind;
  id: string;
  why: 'deleted' | 'copy' | 'removed';
  /// The file taken out (`removed`).
  gone?: string;
}
export interface Listing {
  files: DriveFile[];
  marks: DriveMark[];
}

/// What this browser remembers of one item and Drive.
export interface Entry {
  /// It belongs in Drive: chosen by the person (saved there, or Move), or seen there.
  want?: boolean;
  /// A recording chosen with Move: uploads even if Keep recordings is off.
  explicit?: boolean;
  /// Its file in Drive: known, or about to be created.
  file?: string;
  /// The file was there at the last look.
  up?: boolean;
  /// The file's bytes were not yet compared with the copy here: this device `sent` it, or has only `seen` it.
  unsure?: 'sent' | 'seen';
  /// The goal as both sides last had it (its fingerprint).
  agreed?: string;
  /// The Drive stores that know this item: each has to hear of a delete.
  stores: string[];
}
export type Entries = Record<string, Entry>;

/// A saved row and its recording, as far as the sync cares.
export interface HereItem {
  id: string;
  /// A row is there, and the app can read it.
  row: boolean;
  readable: boolean;
  root: string;
  hash: string;
  alone: boolean;
  /// The row says it has a recording.
  link: boolean;
  /// Bytes of the recording stored here.
  blob?: number;
}
export interface Here {
  items: HereItem[];
  goal: { id: string; n: number; hash: string } | null;
  /// Keys of what was deleted for good.
  gone: Set<string>;
  entries: Entries;
  allowAudio: boolean;
}

export type Step =
  /// Follow a delete: remove the item here and remember that it is gone.
  | { do: 'forget'; kind: Kind; id: string }
  /// Remove a copy whose original is in Drive.
  | { do: 'drop'; kind: Kind; id: string }
  /// A copy given up elsewhere holds a recording that is nowhere else: it goes on under a new id.
  | { do: 'renew'; id: string }
  | { do: 'link'; id: string; size: number; rate?: number }
  | { do: 'unlink'; id: string }
  | { do: 'mark'; of: Kind; id: string; why: DriveMark['why']; gone?: string }
  | { do: 'erase'; file: string }
  | { do: 'fetch'; from: DriveFile; link: number | null; rate?: number }
  | { do: 'send'; kind: Kind; id: string; file?: string }
  | { do: 'check'; kind: Kind; id: string; file: string }
  /// The recording is safely in Drive: remove the one here.
  | { do: 'release'; id: string }
  | { do: 'write-goal'; id: string; file: string };

interface View {
  live: Map<string, DriveFile>;
  extra: DriveFile[];
  removed: Set<string>;
  deleted: Set<string>;
  copies: Set<string>;
}
const least = (a: DriveFile, b: DriveFile) =>
  b.n - a.n ||
  (a.hash < b.hash ? 1 : a.hash > b.hash ? -1 : 0) ||
  (a.file < b.file ? -1 : 1);

function view(d: Listing): View {
  const v: View = {
    live: new Map(),
    extra: [],
    removed: new Set(),
    deleted: new Set(),
    copies: new Set(),
  };
  for (const m of d.marks)
    if (m.why === 'removed') v.removed.add(m.gone ?? '');
    else (m.why === 'deleted' ? v.deleted : v.copies).add(keyOf(m.of, m.id));
  for (const f of [...d.files].sort(least)) {
    if (v.removed.has(f.file)) continue;
    const key = keyOf(f.kind, f.id);
    if (v.live.has(key)) v.extra.push(f);
    else v.live.set(key, f);
  }
  return v;
}

export const kindOf = (key: string) => key.slice(0, key.indexOf('/')) as Kind;
export const idOf = (key: string) => key.slice(key.indexOf('/') + 1);
/// A deleted session takes its recording along.
const isGone = (gone: Set<string>, kind: Kind, id: string) =>
  gone.has(keyOf(kind, id)) ||
  (kind === 'recording' && gone.has(keyOf('progress', id)));

/// Bring what is remembered up to date with the list. `stores`: the ids of the store it came from (two devices that set
/// it up at the same moment gave it one each).
export function reconcile(
  entries: Entries,
  d: Listing,
  gone: Set<string>,
  stores: string[],
): Entries {
  const v = view(d);
  const out: Entries = {};
  for (const key of new Set([...Object.keys(entries), ...v.live.keys()])) {
    const kind = kindOf(key);
    const id = idOf(key);
    const e: Entry = { ...(entries[key] ?? { stores: [] }) };
    const f = v.live.get(key);
    if (f) e.stores = [...new Set([...e.stores, ...stores])];
    const told = isGone(v.deleted, kind, id);
    if (told || isGone(gone, kind, id)) {
      const left = told
        ? e.stores.filter((s) => !stores.includes(s))
        : e.stores;
      if (left.length) out[key] = { stores: left };
      continue;
    }
    if (v.copies.has(key)) continue;
    if (f) {
      if (e.file !== f.file) {
        e.file = f.file;
        delete e.unsure;
        if (kind === 'recording') e.unsure = 'seen';
      }
      e.want = e.up = true;
    } else {
      delete e.up;
      if (e.file && v.removed.has(e.file)) {
        delete e.want;
        delete e.explicit;
        delete e.unsure;
      }
    }
    out[key] = e;
  }
  return out;
}

/// The person chooses an item for Drive (a save there, or Move). One taken out of Drive before starts anew.
export function choose(e: Entry | undefined, explicit = false): Entry {
  const out: Entry = { ...(e ?? { stores: [] }), want: true };
  if (!e?.want) delete out.file;
  if (explicit) out.explicit = true;
  return out;
}

/// Another Drive store takes over: only what never went to the old one still waits.
export function leaveStore(entries: Entries): Entries {
  return Object.fromEntries(
    Object.entries(entries).map(([key, e]) => [
      key,
      e.file ? { stores: e.stores } : e,
    ]),
  );
}

/// The files that count: not taken out, not deleted, no copy that was given up.
export function liveFiles(d: Listing): DriveFile[] {
  const v = view(d);
  return [...v.live.values()].filter(
    (f) => !isGone(v.deleted, f.kind, f.id) && !isGone(v.copies, f.kind, f.id),
  );
}

/// What is left to remember after everything here was deleted: deletes another store has yet to hear of.
export function untold(
  entries: Entries,
  gone: Set<string>,
  emptied: string[],
): Entries {
  const out: Entries = {};
  for (const [key, e] of Object.entries(entries)) {
    const stores = e.stores.filter((s) => !emptied.includes(s));
    if (stores.length && isGone(gone, kindOf(key), idOf(key)))
      out[key] = { stores };
  }
  return out;
}

export function plan(here: Here, d: Listing, stores: string[]): Step[] {
  const v = view(d);
  const steps: Step[] = [];
  /// Before any other: they rely on the list being fresh.
  const releases: Step[] = [];
  const { gone, entries } = here;
  const dead = (kind: Kind, id: string) =>
    isGone(gone, kind, id) || isGone(v.deleted, kind, id);
  const items = new Map(here.items.map((i) => [i.id, i]));

  // --- deletes, first: what was deleted elsewhere goes here, what was deleted here goes in Drive
  for (const key of v.deleted) {
    const kind = kindOf(key);
    const id = idOf(key);
    const i = items.get(id);
    if (
      !gone.has(key) ||
      (kind === 'goal' ? here.goal?.id === id : kind === 'progress' && i)
    )
      steps.push({ do: 'forget', kind, id });
  }
  for (const key of new Set([...gone, ...v.deleted])) {
    const kind = kindOf(key);
    const id = idOf(key);
    if (kind === 'recording' && dead('progress', id)) continue;
    const kinds: Kind[] =
      kind === 'progress' ? ['recording', 'progress'] : [kind];
    const files = kinds.flatMap((k) =>
      d.files.filter((f) => f.kind === k && f.id === id),
    );
    const known = kinds.some((k) =>
      entries[keyOf(k, id)]?.stores.some((s) => stores.includes(s)),
    );
    if (!v.deleted.has(key) && (files.length || known))
      steps.push({ do: 'mark', of: kind, id, why: 'deleted' });
    for (const f of files) steps.push({ do: 'erase', file: f.file });
  }

  // --- files taken out, or uploaded twice
  for (const f of d.files)
    if (v.removed.has(f.file) && !dead(f.kind, f.id))
      steps.push({ do: 'erase', file: f.file });
  for (const f of v.extra)
    if (!dead(f.kind, f.id))
      steps.push(
        { do: 'mark', of: f.kind, id: f.id, why: 'removed', gone: f.file },
        { do: 'erase', file: f.file },
      );

  const recording = (id: string) =>
    dead('recording', id) ? undefined : v.live.get(keyOf('recording', id));
  const taken = new Set(
    d.marks.flatMap((m) =>
      m.why === 'removed' && m.of === 'recording' ? [m.id] : [],
    ),
  );
  for (const [key, f] of v.live)
    if (
      f.alone &&
      !dead('progress', f.id) &&
      !recording(f.id) &&
      taken.has(f.id)
    ) {
      v.live.delete(key); // a recording kept alone, whose recording was taken out
      steps.push(
        { do: 'mark', of: f.kind, id: f.id, why: 'removed', gone: f.file },
        { do: 'erase', file: f.file },
      );
    }

  // --- copies made by an import
  const group = new Map<string, DriveFile>(); // root -> the one that stays
  const sessions = [...v.live.values()].filter(
    (f) =>
      f.kind === 'progress' &&
      !dead('progress', f.id) &&
      !v.copies.has(keyOf('progress', f.id)),
  );
  for (const f of sessions) {
    const top = group.get(f.root);
    if (!top || f.id === f.root || (top.id !== top.root && f.id < top.id))
      group.set(f.root, f);
  }
  /// Whether all of the copy `id` is also in the one that stays.
  const spare = (id: string, root: string, hash: string) => {
    const top = group.get(root);
    if (!top || top.id === id || top.hash !== hash) return false;
    const sizes = [recording(id)?.size, items.get(id)?.blob].filter(
      (n) => n !== undefined,
    );
    return sizes.every((n) => n === recording(top.id)?.size);
  };
  const given = new Set<string>();
  for (const f of sessions)
    if (spare(f.id, f.root, f.hash)) {
      given.add(f.id);
      steps.push({ do: 'mark', of: 'progress', id: f.id, why: 'copy' });
    }
  for (const key of v.copies) {
    const id = idOf(key);
    if (dead(kindOf(key), id)) continue;
    given.add(id);
    for (const f of d.files)
      if (
        f.id === id &&
        (f.kind === kindOf(key) ||
          (f.kind === 'recording' && key.startsWith('progress/')))
      )
        steps.push({ do: 'erase', file: f.file });
    const i = items.get(id);
    if (kindOf(key) === 'goal') {
      if (here.goal?.id === id) steps.push({ do: 'drop', kind: 'goal', id });
    } else if (i)
      steps.push(
        i.blob !== undefined && !spare(id, i.root, i.hash)
          ? { do: 'renew', id }
          : { do: 'drop', kind: 'progress', id },
      );
  }

  // --- sessions and recordings
  for (const id of new Set([
    ...items.keys(),
    ...[...v.live.values()]
      .filter((f) => f.kind === 'progress')
      .map((f) => f.id),
  ])) {
    if (dead('progress', id) || given.has(id)) continue;
    const i = items.get(id);
    const f = v.live.get(keyOf('progress', id));
    const r = recording(id);
    if (!i?.readable) {
      if (f && !(f.alone && !r && i?.blob === undefined))
        steps.push({
          do: 'fetch',
          from: f,
          link: i?.blob ?? r?.size ?? null,
          rate: r?.rate,
        });
      continue;
    }
    if (!f && spare(id, i.root, i.hash)) {
      steps.push({ do: 'drop', kind: 'progress', id });
      continue;
    }
    const p = entries[keyOf('progress', id)];
    const e = entries[keyOf('recording', id)];
    let audio = !!r;
    if (i.blob !== undefined) {
      if (!i.link && !dead('recording', id))
        steps.push({ do: 'link', id, size: i.blob });
      if (r && (e?.unsure || e?.file !== r.file))
        steps.push({ do: 'check', kind: 'recording', id, file: r.file });
      else if (r) releases.push({ do: 'release', id });
      else if (e?.want && (here.allowAudio || e.explicit)) {
        steps.push({ do: 'send', kind: 'recording', id, file: e.file });
        audio = true;
      }
    } else if (r) {
      if (!i.link) steps.push({ do: 'link', id, size: r.size, rate: r.rate });
    } else if (i.link && taken.has(id)) steps.push({ do: 'unlink', id });
    if (f) {
      if (p?.unsure)
        steps.push({ do: 'check', kind: 'progress', id, file: f.file });
    } else if (p?.want && (!i.alone || audio))
      steps.push({ do: 'send', kind: 'progress', id, file: p.file });
  }

  // --- the goal: one at a time, so one in Drive takes the place of another that never got there
  const goals = [...v.live.values()].filter(
    (f) =>
      f.kind === 'goal' &&
      !dead('goal', f.id) &&
      !v.copies.has(keyOf('goal', f.id)),
  );
  goals.sort((a, b) => b.n - a.n || (a.id < b.id ? 1 : -1));
  const top = goals[0];
  const g =
    here.goal &&
    !dead('goal', here.goal.id) &&
    !v.copies.has(keyOf('goal', here.goal.id))
      ? here.goal
      : null;
  if (top && g?.id === top.id) {
    if (g.n > top.n || (g.n === top.n && g.hash > top.hash))
      steps.push({ do: 'write-goal', id: top.id, file: top.file });
    else if (g.n !== top.n || g.hash !== top.hash)
      steps.push({ do: 'fetch', from: top, link: null });
    else
      for (const f of goals.slice(1))
        steps.push({ do: 'mark', of: 'goal', id: f.id, why: 'copy' });
  } else if (top) steps.push({ do: 'fetch', from: top, link: null });
  else if (g) {
    const e = entries[keyOf('goal', g.id)];
    if (!e || e.want)
      steps.push({ do: 'send', kind: 'goal', id: g.id, file: e?.file });
  }
  return [...releases, ...steps];
}
