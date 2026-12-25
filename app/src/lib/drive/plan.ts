// What a sync does, as a pure function of what is here and what is in Drive. The table and its reasons are in
// docs/architecture.md, "Deletes and the cloud"; `sync.ts` carries the steps out and asks again until none is left. A list
// only starts work: `sync.ts` asks Drive for the file itself before anything is removed because of it.

export type Kind = 'progress' | 'recording' | 'goal';
export const keyOf = (kind: Kind, id: string) => `${kind}/${id}`;
export const kindOf = (key: string) => key.slice(0, key.indexOf('/')) as Kind;
export const idOf = (key: string) => key.slice(key.indexOf('/') + 1);

/// An item in Drive. Sessions and recordings never change after they are saved; a goal has an edit count `n`.
export interface DriveFile {
  file: string;
  kind: Kind;
  id: string;
  /// The session a recording belongs to.
  of: string;
  size: number;
  /// SHA-256 of the content, as Drive gives it.
  sha?: string;
  /// The session this one was restored from (its own id when it is no copy).
  root: string;
  /// Fingerprint of a session or goal.
  hash: string;
  n: number;
  /// A recording kept without results: nothing without its recording.
  alone: boolean;
  /// The recording this session had on the device that sent it. Until that is in Drive, the session is no copy of another.
  awaits?: string;
  /// Samples per second of a recording.
  rate?: number;
  /// About to be erased, and why: said on the file itself before anything else.
  out?: 'deleted' | 'removed';
}
/// A mark in Drive, never changed or removed. `deleted`: the person deleted the item, everywhere, for good. `copy`: the
/// same item goes on under the id `into`. `removed`: this one Drive file was taken out; copies on devices stay.
export interface DriveMark {
  of: Kind;
  id: string;
  why: 'deleted' | 'copy' | 'removed';
  /// The file taken out (`removed`).
  gone?: string;
  into?: string;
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
  /// This device sent the file and has not compared it yet.
  unsure?: boolean;
  /// The goal as both sides last had it (its fingerprint).
  agreed?: string;
  /// The Drive stores that know this item: each has to hear of a delete.
  stores: string[];
}
export type Entries = Record<string, Entry>;

/// A saved row and its recording, as far as the sync cares.
export interface HereItem {
  id: string;
  /// The app can read the row.
  readable: boolean;
  root: string;
  hash: string;
  alone: boolean;
  /// The row says it has a recording.
  link: boolean;
  /// The id of its recording.
  rec: string;
  /// Bytes of the recording stored here, and their SHA-256 where Drive has one of this size.
  blob?: number;
  sha?: string;
}
export interface Here {
  items: HereItem[];
  goal: { id: string; hash: string } | null;
  /// Keys of what was deleted for good.
  gone: Set<string>;
  entries: Entries;
  allowAudio: boolean;
}

/// A recording in Drive that a row can point to.
export type Remote = Pick<DriveFile, 'id' | 'size' | 'rate'>;
export type Step =
  /// Follow a delete: remove the item here (of a recording: `rec`) and remember that it is gone.
  | { do: 'forget'; kind: Kind; id: string; rec?: string }
  /// A session goes on under the id `into`, with its recording. `twin`: the id under which that session already has the
  /// same recording. Another recording goes to a session of its own, `own`. `keep`: only while this file is there.
  | {
      do: 'adopt';
      id: string;
      into: string;
      twin?: string;
      own: string;
      keep?: string;
    }
  /// A session has two recordings: the one here, or one in Drive (`with`), goes to a session of its own.
  | { do: 'split'; id: string; own: string; with?: DriveFile }
  /// The recording here goes on under the id of the same one in Drive.
  | { do: 'relabel'; id: string; from: string; to: string }
  | { do: 'link'; id: string; to: Remote | null }
  | { do: 'unlink'; id: string; rec: string; file?: string }
  /// The recording is in Drive: remove the one here.
  | { do: 'release'; id: string; of: DriveFile }
  /// Erase files in Drive and leave a mark; `keep`: only while this file is there; `unless`: only when this one is gone.
  | {
      do: 'erase';
      files: string[];
      why?: 'deleted' | 'removed';
      mark?: DriveMark;
      keep?: string;
      unless?: string;
    }
  | { do: 'mark'; mark: DriveMark; keep: string }
  | { do: 'fetch'; from: DriveFile; link: Remote | null }
  | { do: 'send'; kind: Kind; id: string; of: string }
  /// Compare what this device sent; send it anew if it arrived damaged.
  | { do: 'check'; kind: Kind; id: string; of: string; file: string }
  /// Replace the goal in Drive (still `base`, the one both sides had) with the one here (`hash`).
  | { do: 'write-goal'; id: string; file: string; base: string; hash: string };

const first = (a: DriveFile, b: DriveFile) =>
  b.n - a.n ||
  (a.hash < b.hash ? 1 : a.hash > b.hash ? -1 : 0) ||
  (a.file < b.file ? -1 : 1);

interface View {
  /// Sessions and goals, by key: not deleted, not taken out, no copy that was given up.
  live: Map<string, DriveFile>;
  /// Recordings, by session.
  recordings: Map<string, DriveFile[]>;
  /// Files of the same item, more than once.
  extra: { file: DriveFile; keep: DriveFile }[];
  /// Keys deleted according to Drive.
  deleted: Set<string>;
  /// Files taken out, and their items.
  removed: Set<string>;
  taken: Set<string>;
  /// The id an item goes on under.
  now: (kind: Kind, id: string) => string;
  /// Deleted, under this or a later id.
  dead: (kind: Kind, id: string) => boolean;
  /// The session of a recording in Drive, and the id of a session it could have to itself.
  session: (f: DriveFile) => string;
  own: (recording: string) => string;
}

function view(d: Listing, gone: Set<string>): View {
  const into = new Map<string, string>();
  const deleted = new Set<string>();
  const removed = new Set<string>();
  const taken = new Set<string>();
  for (const m of d.marks) {
    const key = keyOf(m.of, m.id);
    if (m.why === 'deleted') deleted.add(key);
    else if (m.why === 'removed') {
      removed.add(m.gone ?? '');
      taken.add(key);
    } else if (m.into && m.into !== m.id && !(into.get(key)! < m.into))
      into.set(key, m.into);
  }
  for (const f of d.files)
    if (f.out === 'deleted') deleted.add(keyOf(f.kind, f.id));
    else if (f.out === 'removed') {
      removed.add(f.file);
      taken.add(keyOf(f.kind, f.id));
    }
  const now = (kind: Kind, id: string) => {
    const seen = [id];
    for (;;) {
      const next = into.get(keyOf(kind, seen.at(-1)!));
      if (!next) return seen.at(-1)!;
      // two devices gave up each other's: the least id stays
      if (seen.includes(next)) return seen.slice(seen.indexOf(next)).sort()[0];
      seen.push(next);
    }
  };
  const ends = new Set(
    [...deleted, ...gone].flatMap((key) => [
      key,
      keyOf(kindOf(key), now(kindOf(key), idOf(key))),
    ]),
  );
  const dead = (kind: Kind, id: string) =>
    ends.has(keyOf(kind, id)) || ends.has(keyOf(kind, now(kind, id)));
  const own = (recording: string) =>
    now('progress', recording) === recording ? recording : `p-${recording}`;
  const known = new Set(
    d.files.filter((f) => f.kind === 'progress').map((f) => f.id),
  );
  const session = (f: DriveFile) => {
    const id = own(f.id);
    const its =
      known.has(id) || dead('progress', id) || taken.has(keyOf('progress', id));
    return its ? id : now('progress', f.of);
  };
  const v: View = {
    live: new Map(),
    recordings: new Map(),
    extra: [],
    deleted,
    removed,
    taken,
    now,
    dead,
    session,
    own,
  };
  const seen = new Map<string, DriveFile>();
  for (const f of [...d.files].sort(first)) {
    const key = keyOf(f.kind, f.id);
    if (
      removed.has(f.file) ||
      now(f.kind, f.id) !== f.id ||
      dead(f.kind, f.id) ||
      (f.kind === 'recording' && dead('progress', session(f)))
    )
      continue;
    const keep = seen.get(key);
    if (keep) {
      if (f.kind !== 'recording' || (f.sha && f.sha === keep.sha))
        v.extra.push({ file: f, keep });
      continue;
    }
    seen.set(key, f);
    if (f.kind !== 'recording') v.live.set(key, f);
    else {
      const s = session(f);
      const rank = (x: DriveFile) => (x.id === s ? '' : x.id);
      v.recordings.set(
        s,
        [...(v.recordings.get(s) ?? []), f].sort((a, b) =>
          rank(a) < rank(b) ? -1 : 1,
        ),
      );
    }
  }
  return v;
}

/// Bring what is remembered up to date with the list. `stores`: the ids of the store it came from (two devices that set
/// it up at the same moment gave it one each).
export function reconcile(
  entries: Entries,
  d: Listing,
  gone: Set<string>,
  stores: string[],
): Entries {
  const v = view(d, gone);
  const files = new Map([
    ...v.live,
    ...[...v.recordings.values()]
      .flat()
      .map((f) => [keyOf(f.kind, f.id), f] as const),
  ]);
  const out: Entries = {};
  for (const key of new Set([...Object.keys(entries), ...files.keys()])) {
    const kind = kindOf(key);
    const id = idOf(key);
    const e: Entry = { ...(entries[key] ?? { stores: [] }) };
    const f = files.get(key);
    if (f) e.stores = [...new Set([...e.stores, ...stores])];
    if (v.dead(kind, id)) {
      const left = v.deleted.has(key)
        ? e.stores.filter((s) => !stores.includes(s))
        : e.stores;
      if (left.length) out[key] = { stores: left };
      continue;
    }
    if (v.now(kind, id) !== id) continue;
    if (f) {
      if (e.file !== f.file) {
        e.file = f.file;
        delete e.unsure;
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

/// The Drive store is another one: nothing goes there that was not chosen for it.
export const leaveStore = (entries: Entries): Entries =>
  Object.fromEntries(
    Object.entries(entries).map(([key, e]) => [key, { stores: e.stores }]),
  );

/// The files that count: not taken out, not deleted, no copy that was given up. Recordings by their session.
export function liveFiles(d: Listing): {
  items: DriveFile[];
  recordings: Map<string, DriveFile[]>;
} {
  const v = view(d, new Set());
  return { items: [...v.live.values()], recordings: v.recordings };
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
    if (stores.length && gone.has(key)) out[key] = { stores };
  }
  return out;
}

/// Whether a recording here is on its way to Drive: chosen, and its session too.
export const onItsWay = (
  entries: Entries,
  i: HereItem,
  allowAudio: boolean,
) => {
  const e = entries[keyOf('recording', i.rec)];
  return (
    i.blob !== undefined &&
    !!e?.want &&
    !!entries[keyOf('progress', i.id)]?.want &&
    (allowAudio || !!e.explicit)
  );
};

export function plan(here: Here, d: Listing, stores: string[]): Step[] {
  const { gone, entries } = here;
  const v = view(d, gone);
  const steps: Step[] = [];
  const recordings = (session: string) => v.recordings.get(session) ?? [];

  // --- deletes, first: what was deleted elsewhere goes here, what was deleted here goes in Drive
  for (const i of here.items)
    if (v.dead('progress', i.id))
      steps.push({ do: 'forget', kind: 'progress', id: i.id });
    else if ((i.link || i.blob !== undefined) && v.dead('recording', i.rec))
      steps.push({ do: 'forget', kind: 'recording', id: i.id, rec: i.rec });
  if (here.goal && v.dead('goal', here.goal.id))
    steps.push({ do: 'forget', kind: 'goal', id: here.goal.id });
  const buried = new Set<string>();
  for (const key of new Set(
    [...gone, ...v.deleted].flatMap((k) => [
      k,
      keyOf(kindOf(k), v.now(kindOf(k), idOf(k))),
    ]),
  )) {
    const kind = kindOf(key);
    const id = idOf(key);
    const files = d.files.filter(
      (f) =>
        !buried.has(f.file) &&
        (kind === f.kind
          ? f.id === id || v.now(kind, f.id) === id
          : kind === 'progress' &&
            f.kind === 'recording' &&
            v.session(f) === v.now('progress', id)),
    );
    const marked = d.marks.some(
      (m) => m.why === 'deleted' && m.of === kind && m.id === id,
    );
    const known = entries[key]?.stores.some((s) => stores.includes(s));
    if (!files.length && (marked || !known)) continue;
    for (const f of files) buried.add(f.file);
    steps.push({
      do: 'erase',
      why: 'deleted',
      files: files.map((f) => f.file),
      ...(marked ? {} : { mark: { of: kind, id, why: 'deleted' } }),
    });
  }

  // --- files taken out, or there twice
  const takeOut = (f: DriveFile, keep?: DriveFile): Step & { do: 'erase' } => ({
    do: 'erase',
    why: 'removed',
    files: [f.file],
    ...(d.marks.some((m) => m.gone === f.file) ? {} : { mark: removal(f) }),
    ...(keep ? { keep: keep.file } : {}),
  });
  for (const f of d.files)
    if (v.removed.has(f.file) && !buried.has(f.file)) steps.push(takeOut(f));
  for (const x of v.extra)
    steps.push({ do: 'erase', files: [x.file.file], keep: x.keep.file });
  const held = new Set(here.items.map((i) => i.id));
  for (const [key, f] of v.live) {
    // sent from here ahead of its recording, which was deleted before it went up
    const e = entries[keyOf('recording', f.id)];
    if (
      f.alone &&
      !held.has(f.id) &&
      !recordings(f.id).length &&
      e?.want &&
      (!e.file || e.unsure)
    ) {
      v.live.delete(key);
      steps.push({ ...takeOut(f), ...(e.file ? { unless: e.file } : {}) });
    }
  }

  // --- the same recording twice in one session, and copies made by an import
  const giveUp = (f: DriveFile, into: DriveFile): Step => ({
    do: 'mark',
    mark: { of: f.kind, id: f.id, why: 'copy', into: into.id },
    keep: into.file,
  });
  for (const [id, list] of v.recordings) {
    const alike = (f: DriveFile) =>
      list.filter((x) => x === f || (x.sha && x.sha === f.sha));
    for (const f of list) {
      // always the greater id gives way, so that no two devices give up each other's
      const least = alike(f).reduce((a, b) => (b.id < a.id ? b : a));
      if (least !== f) steps.push(giveUp(f, least));
      else if (!alike(list[0]).includes(f))
        steps.push({ do: 'split', id, own: v.own(f.id), with: f });
    }
  }
  /// The session in Drive that all copies become.
  const tops = new Map<string, DriveFile>();
  const group = (x: { root: string; hash: string }) => `${x.root} ${x.hash}`;
  const sessions = [...v.live.values()].filter((f) => f.kind === 'progress');
  for (const f of sessions) {
    const top = tops.get(group(f));
    if (!top || f.id === f.root || (top.id !== top.root && f.id < top.id))
      tops.set(group(f), f);
  }
  /// Whether nothing is lost when the recordings of `id` go to the session `top`, which can show one.
  const fits = (id: string, top: string) =>
    !recordings(top).length ||
    recordings(id).every(
      (r) => r.sha && recordings(top).some((x) => x.sha === r.sha),
    );
  const inDrive = new Set([...v.recordings.values()].flat().map((f) => f.id));
  /// A recording of this session is still to come: it may be a different one, and is on one device only.
  const waits = (f: DriveFile) => {
    const r = f.awaits && v.now('recording', f.awaits);
    return (
      !!r &&
      !inDrive.has(r) &&
      !v.dead('recording', r) &&
      !v.taken.has(keyOf('recording', r))
    );
  };
  /// Its recording is only in the Drive of another account, so here nobody can tell whether it is a different one.
  const elsewhere = (i: HereItem | undefined) =>
    !!i?.link &&
    i.blob === undefined &&
    !inDrive.has(i.rec) &&
    !!entries[keyOf('recording', i.rec)]?.stores.some(
      (s) => !stores.includes(s),
    );
  /// The same, of one that came here after the session was sent.
  const holds = (id: string, top: string) => {
    const i = here.items.find((x) => x.id === id);
    return (
      i?.blob !== undefined &&
      !inDrive.has(i.rec) &&
      recordings(top).length > 0 &&
      !recordings(top).some((r) => r.sha && r.sha === i.sha)
    );
  };
  for (const f of sessions) {
    const top = tops.get(group(f))!;
    if (top.id === f.id || waits(f) || holds(f.id, top.id)) continue;
    if (elsewhere(here.items.find((i) => i.id === f.id))) continue;
    if (waits(top) && recordings(f.id).length) continue;
    if (fits(f.id, top.id)) steps.push(giveUp(f, top));
  }
  for (const f of d.files) {
    const id = v.now(f.kind, f.id);
    if (id === f.id || buried.has(f.file) || v.removed.has(f.file)) continue;
    const kept =
      f.kind === 'recording'
        ? [...v.recordings.values()].flat().find((x) => x.id === id)
        : v.live.get(keyOf(f.kind, id));
    const out = d.marks.some(
      (m) => m.why === 'removed' && m.of === f.kind && m.id === id,
    );
    if (kept || out)
      steps.push({
        do: 'erase',
        files: [f.file],
        ...(kept ? { keep: kept.file } : {}),
      });
  }
  const leaving = new Set<string>();
  for (const i of here.items) {
    if (v.dead('progress', i.id)) continue;
    const into = v.now('progress', i.id);
    const top = i.readable ? tops.get(group(i)) : undefined;
    const twin = (id: string) =>
      i.blob === undefined
        ? undefined
        : recordings(id).find((r) => r.sha && r.sha === i.sha)?.id;
    if (into !== i.id) {
      if (i.readable || here.items.some((x) => x.id === into && x.readable)) {
        leaving.add(i.id);
        steps.push({
          do: 'adopt',
          id: i.id,
          into,
          twin: twin(into),
          own: v.own(i.rec),
        });
      }
    } else if (
      top &&
      top.id !== i.id &&
      !elsewhere(i) &&
      !v.live.has(keyOf('progress', i.id)) &&
      fits(i.id, top.id) &&
      (i.blob === undefined ||
        (!recordings(top.id).length && !waits(top)) ||
        twin(top.id))
    ) {
      leaving.add(i.id);
      steps.push(
        entries[keyOf('progress', i.id)]?.file || recordings(i.id).length
          ? {
              do: 'mark',
              mark: { of: 'progress', id: i.id, why: 'copy', into: top.id },
              keep: top.file,
            }
          : {
              do: 'adopt',
              id: i.id,
              into: top.id,
              twin: twin(top.id),
              own: v.own(i.rec),
              keep: top.file,
            },
      );
    }
  }

  // --- sessions and recordings
  const items = new Map(here.items.map((i) => [i.id, i]));
  for (const f of sessions) {
    const i = items.get(f.id);
    const [r] = recordings(f.id);
    if (!i?.readable && !(f.alone && !r && i?.blob === undefined))
      steps.push({ do: 'fetch', from: f, link: r ?? null });
  }
  for (const i of here.items) {
    if (!i.readable || leaving.has(i.id) || v.dead('progress', i.id)) continue;
    const there = recordings(i.id);
    const p = entries[keyOf('progress', i.id)];
    const e = entries[keyOf('recording', i.rec)];
    const live = v.live.get(keyOf('progress', i.id));
    if (live) {
      if (p?.unsure)
        steps.push({
          do: 'check',
          kind: 'progress',
          id: i.id,
          of: i.id,
          file: live.file,
        });
    } else if (
      p?.want &&
      (!i.alone || inDrive.has(i.rec) || onItsWay(entries, i, here.allowAudio))
    )
      steps.push({ do: 'send', kind: 'progress', id: i.id, of: i.id });
    const has = i.link || i.blob !== undefined;
    if (has && v.dead('recording', i.rec)) continue;
    if (i.blob !== undefined) {
      if (!i.link) steps.push({ do: 'link', id: i.id, to: null });
      const later = v.now('recording', i.rec);
      const f = there.find((x) => x.id === i.rec);
      const same = there.find((x) => x.sha && x.sha === i.sha);
      if (later !== i.rec)
        steps.push({ do: 'relabel', id: i.id, from: i.rec, to: later });
      else if (same && f?.sha !== i.sha)
        steps.push({ do: 'relabel', id: i.id, from: i.rec, to: same.id });
      else if (same) steps.push({ do: 'release', id: i.id, of: same });
      else if (f) {
        if (e?.unsure)
          steps.push({
            do: 'check',
            kind: 'recording',
            id: i.rec,
            of: i.id,
            file: f.file,
          });
      } else if (onItsWay(entries, i, here.allowAudio)) {
        if (there.length && i.rec !== i.id)
          steps.push({ do: 'split', id: i.id, own: v.own(i.rec) });
        // the session goes first, so that no recording is ever without one
        else if (live)
          steps.push({ do: 'send', kind: 'recording', id: i.rec, of: i.id });
      }
    } else if (!there.some((r) => i.link && r.id === i.rec)) {
      if (there.length) steps.push({ do: 'link', id: i.id, to: there[0] });
      else if (i.link) {
        const taken = v.taken.has(keyOf('recording', i.rec));
        if (taken || e?.file)
          steps.push({
            do: 'unlink',
            id: i.id,
            rec: i.rec,
            ...(taken ? {} : { file: e.file }),
          });
      }
    }
  }

  // --- the goal: one at a time, so one in Drive takes the place of another that never got there
  const goals = [...v.live.values()]
    .filter((f) => f.kind === 'goal')
    .sort((a, b) => b.n - a.n || (a.id < b.id ? 1 : -1));
  const top = goals[0];
  const g = here.goal && !v.dead('goal', here.goal.id) ? here.goal : null;
  const agreed = g && entries[keyOf('goal', g.id)]?.agreed;
  if (top && g?.id === top.id) {
    if (g.hash === top.hash)
      for (const f of goals.slice(1)) steps.push(takeOut(f, top));
    else if (agreed === top.hash)
      steps.push({
        do: 'write-goal',
        id: top.id,
        file: top.file,
        base: top.hash,
        hash: g.hash,
      });
    // changed in Drive, or on both sides: the one in Drive stays
    else steps.push({ do: 'fetch', from: top, link: null });
  } else if (top) steps.push({ do: 'fetch', from: top, link: null });
  else if (g) {
    const e = entries[keyOf('goal', g.id)];
    if (!e || e.want)
      steps.push({ do: 'send', kind: 'goal', id: g.id, of: g.id });
  }
  return steps;
}

/// The mark for a file that is taken out of Drive.
export const removal = (f: DriveFile): DriveMark => ({
  of: f.kind,
  id: f.id,
  why: 'removed',
  gone: f.file,
});
