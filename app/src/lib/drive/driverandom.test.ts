// The app itself on three devices and two Google accounts: random sequences like those of `plan.test.ts`, with the real
// sync, storage and import against the fake Google. Two rules: nothing disappears that the person did not delete, and
// what they deleted is gone everywhere and stays gone. Synthetic data only.
//   FROM=1000 SEEDS=100 STEPS=60 npx vitest run src/lib/drive/driverandom.test.ts
import { beforeAll, describe, expect, it } from 'vitest';
import { mkSession } from '../testkit';
import { setAim, newGoal, type Goal } from '../goal';
import type { Session, StoredRow } from '../storage';
import {
  Browsers,
  type Browser,
  type Call,
} from '../../../e2e/support/browsers';

const SEEDS = Number(process.env.SEEDS ?? 12);
const FROM = Number(process.env.FROM ?? 1);
const STEPS = Number(process.env.STEPS ?? 40);
const NAMES = ['A', 'B', 'C'];
const ACCOUNTS = ['X', 'Y'];

function random(seed: number) {
  return (n: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}
const idOf = (key: string) => key.slice(key.indexOf('/') + 1);

interface Seen {
  b: Browser;
  rows: Map<
    string,
    { root: string; alone: boolean; link: boolean; bad: boolean }
  >;
  blobs: Set<string>;
  goal: Goal | null;
  waits: Set<string>;
}

let world: Browsers;
beforeAll(async () => {
  world = await Browsers.open(NAMES);
});

async function sequence(seed: number) {
  await world.reset();
  const pick = random(seed);
  const one = <T>(l: T[]) => l[pick(l.length)];
  const log: string[] = [];
  let next = 0;

  let seen: Seen[] = [];

  // --- what the person did
  const rootOf = new Map<string, string>(); // sessions saved or imported, by id
  const audioMade = new Set<string>();
  const rowFree = new Set<string>();
  const audioFree = new Set<string>();
  const goalsMade = new Set<string>();
  const goalsFree = new Set<string>();
  const deleted = new Set<string>();
  const out = new Map(ACCOUNTS.map((a) => [a, new Set<string>()]));
  const wentTo = new Map<string, Set<string>>(); // key -> the stores it was in
  const wiped = new Set<string>();
  const lapsed = (key: string) =>
    [key, key.replace('recording/', 'progress/')].some((k) =>
      [...(wentTo.get(k) ?? [])].some((s) => wiped.has(s)),
    );
  const say = (t: string) =>
    [
      `seed ${seed}: ${log.join('; ')}`,
      ...seen.map(
        (s) =>
          `${s.b.name}: ${JSON.stringify([[...s.rows], [...s.blobs], s.goal?.id])}`,
      ),
      ...ACCOUNTS.map((a) => `${a}: ${JSON.stringify(folder(a).items)}`),
      t,
    ].join('\n');

  // --- what is there
  const folder = (a: string) => {
    const all = [...world.google.drive(a).files.values()];
    const props = (f: (typeof all)[number]) => f.appProperties;
    const removed = new Set(
      all.filter((f) => props(f).kind === 'mark').map((f) => props(f).gone),
    );
    return {
      items: all
        .filter((f) =>
          ['progress', 'recording', 'goal'].includes(props(f).kind),
        )
        .map((f) => ({
          file: f.id,
          key: `${props(f).kind}/${props(f).id}`,
          id: props(f).id,
          root: props(f).root,
          alone: props(f).alone === '1',
          out: removed.has(f.id),
        })),
      stores: all.filter((f) => props(f).kind === 'store').map(props),
    };
  };
  const see = (b: Browser): Promise<Seen> =>
    b.run(async (a) => {
      const d = await a.storage.db();
      const rows = await d.getAll('sessions');
      const { items } = a.state.loadDriveState();
      return {
        b,
        rows: new Map(
          rows.map((r) => [
            r.id,
            {
              root: a.storage.rootOf(r),
              alone: a.storage.isRecordingOnly(r),
              link: !!r.audio,
              bad: a.storage.isDamaged(r),
            },
          ]),
        ),
        blobs: new Set(await d.getAllKeys('audio')),
        goal: a.goal.loadGoal(),
        waits: new Set(
          Object.entries(items).flatMap(([k, e]) =>
            e.want && !e.file ? [k] : [],
          ),
        ),
      };
    });
  const at = (b: Browser) => seen.find((s) => s.b === b)!;
  const look = async () => {
    const before = seen;
    seen = await Promise.all(world.all.map(see));
    // one goal at a time: the one in Drive took its place
    for (const { b, goal } of before)
      if (goal && at(b).goal?.id !== goal.id) goalsFree.add(goal.id);
  };

  const audible = (id: string, stays = false) =>
    seen.some((s) => s.blobs.has(id)) ||
    ACCOUNTS.some((a) => {
      const f = folder(a);
      return (
        !(stays && f.stores.some((s) => s.closing)) &&
        f.items.some((i) => i.key === `recording/${id}` && !i.out)
      );
    });
  const nothingLost = () => {
    const files = ACCOUNTS.flatMap((a) => folder(a).items);
    const rows = new Map<string, string>(); // every session there is, and its root
    for (const f of files)
      if (f.key.startsWith('progress/')) rows.set(f.id, f.root);
    for (const s of seen)
      for (const [id, r] of s.rows) if (!r.bad) rows.set(id, r.root);
    for (const s of seen)
      for (const id of s.rows.keys()) if (!rows.has(id)) rows.set(id, id);
    /// Still there itself, or as a twin that was in Drive or was made from it.
    const kept = (
      id: string,
      is: (id: string) => boolean,
      free: (id: string) => boolean,
    ) => {
      const root = rootOf.get(id)!;
      const twins = [...rootOf].flatMap(([k, r]) =>
        r === root && (k === id || wentTo.has(`progress/${k}`)) ? [k] : [],
      );
      const made = [...rows].flatMap(([k, r]) =>
        r === root && !rootOf.has(k) ? [k] : [],
      );
      return [...twins, ...made].some((k) => is(k) || free(k));
    };
    for (const id of rootOf.keys())
      expect(
        kept(
          id,
          (k) => rows.has(k),
          (k) => rowFree.has(k),
        ),
        say(`session ${id} is lost`),
      ).toBe(true);
    for (const id of audioMade)
      expect(
        kept(
          id,
          (k) => audible(k),
          (k) => audioFree.has(k) || rowFree.has(k),
        ),
        say(`recording ${id} is lost`),
      ).toBe(true);
  };

  // --- requests
  const operation = new Map<Browser, 'take out' | 'wipe' | undefined>();
  const freeAudio = (id: string) => {
    if (!seen.some((s) => s.blobs.has(id))) audioFree.add(id);
  };
  /// Note what a request is about to do on the person's behalf.
  const note = (c: Call) => {
    const { method, url } = c.req;
    if (method !== 'POST' && method !== 'PATCH') return;
    const text = new TextDecoder().decode(c.req.body);
    const f = folder(c.by.account);
    const stores = f.stores.map((s) => s.storeId);
    if (method === 'PATCH' && !url.includes('/upload/')) {
      for (const i of f.items) {
        if (!seen.some((s) => s.b !== c.by && s.waits.has(i.key)))
          out.get(c.by.account)!.add(i.key);
        if (i.key.startsWith('recording/')) audioFree.add(i.id);
        if (i.key.startsWith('progress/')) rowFree.add(i.id);
        if (i.key.startsWith('goal/')) goalsFree.add(i.id);
      }
      for (const s of stores) wiped.add(s);
      freeHere(c.by);
      return;
    }
    const about = /"appProperties":(\{[^}]*\})/.exec(text);
    if (!about) return;
    const p = JSON.parse(about[1]) as Record<string, string>;
    if (p.kind === 'mark') {
      if (p.why !== 'removed' || operation.get(c.by) !== 'take out') return;
      out.get(c.by.account)!.add(`${p.of}/${p.id}`);
      if (p.of === 'recording') freeAudio(p.id);
      if (
        seen.some((s) => s.rows.get(p.id)?.alone) ||
        f.items.some((i) => i.id === p.id && i.alone)
      )
        rowFree.add(p.id);
    } else if (p.kind !== 'store') {
      const key = `${p.kind}/${p.id}`;
      const to = wentTo.get(key) ?? new Set();
      for (const s of stores) to.add(s);
      wentTo.set(key, to);
    }
  };
  world.watch = note;
  const freeHere = (b: Browser) => {
    const s = at(b);
    for (const id of s.rows.keys()) rowFree.add(id);
    for (const id of s.blobs) audioFree.add(id);
    if (s.goal) goalsFree.add(s.goal.id);
  };
  const letThrough = async () => {
    await world.quiet();
    const c = world.waiting.length ? one(world.waiting) : null;
    if (!c) return false;
    await look();
    nothingLost();
    if (!pick(25)) {
      log.push(`${c.by.name} loses the connection`);
      c.by.cut = true;
    }
    const gate = !c.by.cut && !pick(30);
    if (process.env.TRACE)
      process.stdout.write(
        `   ${c.by.name}: ${c.req.method} ${c.req.url.replace(/^.*v3/, '').slice(0, 50)} ${/"name":"([^"]*)/.exec(new TextDecoder().decode(c.req.body))?.[1] ?? ''}${c.by.cut ? ' lost' : gate ? ' cut after' : ''}\n`,
      );
    const answer = world.effect(c);
    if (gate) {
      log.push(`${c.by.name} loses the connection after a request`);
      c.by.cut = true;
    }
    answer();
    return true;
  };

  // --- what the person can do
  const backups: string[] = [];
  const idle = (b: Browser) =>
    !b.busy && !b.app.ui.driveUi.busy && !world.waiting.some((c) => c.by === b);
  const linked = (b: Browser) =>
    b.run((a) => a.state.loadDriveState().linked && a.gis.hasToken());
  const chosenAgain = (key: string) => {
    for (const a of ACCOUNTS) out.get(a)!.delete(key);
    if (lapsed(key)) deleted.delete(key);
  };
  const removeKeys = (id: string, kinds: string[]) => {
    for (const k of kinds) deleted.add(`${k}/${id}`);
    audioFree.add(id);
    if (kinds.includes('progress')) rowFree.add(id);
  };
  const start = (
    b: Browser,
    op: 'take out' | 'wipe' | undefined,
    f: Parameters<Browser['start']>[0],
  ) => {
    b.cut = false;
    operation.set(b, op);
    b.start(f);
  };
  type Act = (b: Browser, s: Seen) => Promise<string | false>;
  const actions: Record<string, Act> = {
    async save(b) {
      const id = `s${String(++next).padStart(3, '0')}`;
      const audio = !!pick(3);
      const alone = audio && !pick(4);
      const drive = !!pick(4);
      rootOf.set(id, id);
      if (audio) audioMade.add(id);
      const s = mkSession(id, new Date(1.7e12 + next * 1e6).toISOString(), {
        f0MedianHz: 100 + next,
      });
      await b.run((a) =>
        a.saving.saveTake(
          {
            keepRecordings: audio,
            keepProgress: !alone,
            destinationId: drive ? 'drive' : 'browser',
          },
          s as Session,
          new Int16Array(50 + next).fill(next),
          drive ? a.destination.driveDestination : a.saving.browserDestination,
        ),
      );
      return `saves ${id}${audio ? '+audio' : ''}${alone ? ' alone' : ''}${drive ? ' for Drive' : ''}`;
    },
    async deleteSession(b, s) {
      if (!s.rows.size) return false;
      const id = one([...s.rows.keys()]);
      removeKeys(id, ['progress', 'recording']);
      await b.run((a) => a.storage.deleteSession(id));
      return `deletes session ${id}`;
    },
    async deleteRecording(b, s) {
      const l = [...s.rows].filter(([, r]) => r.link);
      if (!l.length) return false;
      const [id, r] = one(l);
      removeKeys(id, r.alone ? ['progress', 'recording'] : ['recording']);
      await b.run((a) => a.storage.deleteAudio(id));
      return `deletes recording ${id}`;
    },
    async deleteBlobs(b, s) {
      if (!s.blobs.size) return false;
      const { items } = b.run((a) => a.state.loadDriveState());
      await b.run((a) => a.storage.deleteAllAudio());
      await look();
      for (const id of s.blobs) {
        if (!audible(id, true)) audioFree.add(id);
        if (s.rows.get(id)?.alone && !items[`recording/${id}`]?.up)
          rowFree.add(id);
      }
      return 'deletes the recordings on this device';
    },
    async export(b) {
      const audio = !!pick(3);
      const text = await b.run(async (a) =>
        a.storage.exportJson(
          await a.storage.listSessions(),
          audio ? await a.storage.listAudio() : undefined,
          audio ? await a.storage.listRecordingOnly() : [],
          a.goal.loadGoal(),
        ),
      );
      backups.push(text);
      return `exports ${backups.length - 1}${audio ? ' with recordings' : ''}`;
    },
    async import(b, s) {
      if (!backups.length) return false;
      const n = pick(backups.length);
      await b.run(async (a) => {
        const f = a.storage.parseExportFull(backups[n]);
        await a.storage.importSessions(
          f.sessions,
          f.recordings,
          f.recordingOnly,
        );
        if (a.goals.importGoal(f.goal)) goalsMade.add(a.goal.loadGoal()!.id);
      });
      const now = await see(b);
      for (const [id, r] of now.rows)
        if (!s.rows.has(id) && !rootOf.has(id)) {
          rootOf.set(id, r.root);
          if (now.blobs.has(id)) audioMade.add(id);
        }
      return `imports ${n}`;
    },
    async damage(b, s) {
      const l = [...s.rows.keys()].filter((id) =>
        ACCOUNTS.some((a) =>
          folder(a).items.some((i) => i.key === `progress/${id}`),
        ),
      );
      if (pick(3) || !l.length) return false;
      const id = one(l);
      const unlink = !!pick(2);
      await b.run(async (a) => {
        const d = await a.storage.db();
        const r = (await d.get('sessions', id))!;
        await d.put('sessions', {
          ...r,
          source: 'nowhere',
          ...(unlink ? { audio: undefined } : {}),
        } as unknown as StoredRow);
      });
      return `has a damaged row ${id}`;
    },
    async move(b, s) {
      for (const [id, r] of s.rows) {
        if (r.bad) continue;
        chosenAgain(`progress/${id}`);
        if (s.blobs.has(id)) chosenAgain(`recording/${id}`);
      }
      if (s.goal) chosenAgain(`goal/${s.goal.id}`);
      if (linked(b) && idle(b))
        start(b, undefined, (a) => a.destination.moveAllToDrive());
      else await b.run((a) => a.sync.chooseAll());
      return 'presses Move';
    },
    async setGoal(b) {
      const g = setAim(newGoal('custom'), 'f0', pick(2) ? 'raise' : 'lower');
      b.run((a) =>
        a.goals.setGoal({
          ...(a.goal.loadGoal() ?? g),
          name: `Goal ${++next}`,
        }),
      );
      const id = b.run((a) => a.goal.loadGoal())!.id;
      goalsMade.add(id);
      chosenAgain(`goal/${id}`);
      return `sets goal ${id.slice(0, 4)}`;
    },
    async deleteGoal(b) {
      const g = b.run((a) => a.goal.loadGoal());
      if (!g) return false;
      goalsFree.add(g.id);
      deleted.add(`goal/${g.id}`);
      b.run((a) => a.goals.setGoal(null));
      return `deletes goal ${g.id.slice(0, 4)}`;
    },
    async keepRecordings(b) {
      const on = !b.app.settings.storageSettings.keepRecordings;
      b.run((a) => a.settings.updateSettings({ keepRecordings: on }));
      return `Keep recordings ${on ? 'on' : 'off'}`;
    },
    async signIn(b) {
      if (!idle(b) || linked(b)) return false;
      const { linked: was, signedOut } = b.run((a) => a.state.loadDriveState());
      if (!was || signedOut) b.account = pick(3) ? 'X' : 'Y';
      start(b, undefined, (a) => a.destination.driveDestination.connect());
      return `signs in to ${b.account}`;
    },
    async signOut(b) {
      if (!idle(b) || !linked(b)) return false;
      await b.run((a) => a.destination.signOut());
      return 'signs out';
    },
    async sync(b) {
      if (!idle(b) || !linked(b)) return false;
      start(b, undefined, (a) => a.destination.syncNow());
      return 'starts a sync';
    },
    async takeOutOne(b) {
      const l = folder(b.account).items.filter(
        (i) => !i.key.startsWith('goal/'),
      );
      if (!idle(b) || !linked(b) || !l.length) return false;
      const { key, id } = one(l);
      const kind = key.slice(0, key.indexOf('/')) as 'progress' | 'recording';
      start(b, 'take out', (a) => a.destination.deleteItem(kind, id));
      return `deletes ${key} from Drive only`;
    },
    async takeOutRecordings(b) {
      if (!idle(b) || !linked(b) || pick(3)) return false;
      start(b, 'take out', (a) => a.destination.deleteRemoteRecordings());
      return 'deletes the recordings in Drive';
    },
    async wipe(b) {
      if (!idle(b) || pick(4)) return false;
      const { linked: on } = b.run((a) => a.state.loadDriveState());
      if (on && !linked(b)) return false;
      if (!on) freeHere(b);
      start(b, 'wipe', (a) => a.destination.deleteEverything());
      return 'deletes everything';
    },
  };

  const names = Object.keys(actions);
  for (let i = 0; i < STEPS; i++) {
    if (pick(4)) await world.quiet(); // else in the middle of what the devices do
    await look();
    const b = one(world.all);
    const did = await actions[one(names)](b, at(b));
    if (did) log.push(`${b.name} ${did}`);
    if (process.env.TRACE) process.stdout.write(`${i} ${b.name} ${did}\n`);
    for (let k = pick(12); k > 0; k--) if (!(await letThrough())) break;
    await world.quiet();
    await look();
    nothingLost();
  }

  // --- everyone comes back, with both accounts
  log.push('everyone syncs with both accounts');
  for (const b of world.all) b.cut = false;
  while (await letThrough()) for (const b of world.all) b.cut = false;
  operation.clear();
  const visit = async (account: string) => {
    for (const b of world.all) {
      if (linked(b)) await b.run((a) => a.destination.signOut());
      b.run((a) =>
        a.state.updateDriveState((s) => {
          s.signedOut = true;
        }),
      );
      b.account = account;
      for (let k = 0; k < 2; k++) {
        b.start((a) => a.destination.syncNow({ interactive: true }));
        await world.finish(b);
      }
    }
  };
  for (let i = 0; i < 3; i++) for (const a of ACCOUNTS) await visit(a);
  await look();
  nothingLost();
  for (const key of deleted) {
    if (lapsed(key)) continue;
    const id = idOf(key);
    for (const a of ACCOUNTS)
      expect(
        folder(a).items.map((f) => f.key),
        say(`deleted, in Drive ${a}`),
      ).not.toContain(key);
    for (const s of seen)
      expect(
        key.startsWith('goal/')
          ? s.goal?.id === id
          : key.startsWith('progress/')
            ? s.rows.has(id)
            : s.blobs.has(id) || !!s.rows.get(id)?.link,
        say(`deleted, on ${s.b.name}: ${key}`),
      ).toBe(false);
  }
  for (const [a, keys] of out)
    for (const f of folder(a).items)
      expect(
        [...keys],
        say(`taken out of ${a}, and there again`),
      ).not.toContain(f.key);
  for (const s of seen)
    for (const [id, r] of s.rows) {
      const up = ACCOUNTS.some((a) =>
        folder(a).items.some((i) => i.key === `progress/${id}`),
      );
      expect(r.bad && up, say(`still damaged on ${s.b.name}: ${id}`)).toBe(
        false,
      );
      // emptied by "Delete everything" elsewhere: this device cannot tell that from another account
      if (r.link && !lapsed(`recording/${id}`))
        expect(
          audible(id),
          say(`a link to nothing on ${s.b.name}: ${id}`),
        ).toBe(true);
    }
  if ([...goalsMade].some((id) => !goalsFree.has(id)))
    expect(
      seen.some((s) => s.goal) ||
        ACCOUNTS.some((a) =>
          folder(a).items.some((i) => i.key.startsWith('goal/')),
        ),
      say('no goal is left'),
    ).toBe(true);

  // --- and nothing moves any more
  for (const a of ACCOUNTS) {
    await visit(a);
    await look();
    const before = JSON.stringify([
      seen.map((s) => [[...s.rows], [...s.blobs], s.goal]),
    ]);
    world.google.log.length = 0;
    await visit(a);
    await look();
    expect(
      world.google.log.filter((l) => !l.startsWith('GET')),
      say(`${a} is written again`),
    ).toEqual([]);
    expect(
      JSON.stringify([seen.map((s) => [[...s.rows], [...s.blobs], s.goal])]),
      say(`devices change again on ${a}`),
    ).toBe(before);
  }
}

describe('random sequences on three devices', () => {
  it.each(Array.from({ length: SEEDS }, (_, i) => FROM + i))(
    'seed %i',
    sequence,
  );
});
