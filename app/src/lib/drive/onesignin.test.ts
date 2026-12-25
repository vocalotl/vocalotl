// A run stays on the sign-in it was started on. For every request of a sync, a "Delete everything", a move, a delete in Drive
// and the end of another device's "Delete everything", the sign-in changes or ends right there. Synthetic data only.
import { unwrap } from 'idb';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  Browsers,
  type Browser,
  type Call,
} from '../../../e2e/support/browsers';
import { mkSession } from '../testkit';

let w: Browsers;
let A: Browser;
let B: Browser;
let C: Browser;
beforeAll(async () => {
  w = await Browsers.open(['A', 'B', 'C']);
  [A, B, C] = w.all;
});

afterEach(() => vi.restoreAllMocks());

const save = (b: Browser, id: string, drive = true) =>
  w.do(b, (a) =>
    a.saving.saveTake(
      { keepRecordings: true, keepProgress: true, destinationId: '' },
      mkSession(id, '2026-01-01T00:00:00Z'),
      Int16Array.from({ length: 80 }, (_, i) => i + id.charCodeAt(1)),
      drive ? a.destination.driveDestination : a.saving.browserDestination,
    ),
  );
const sync = (b: Browser) =>
  w.do(b, (a) => a.destination.syncNow({ interactive: true }));
const wipe = (b: Browser) => w.do(b, (a) => a.destination.deleteEverything());
const isFlag = (c: Call) =>
  new TextDecoder().decode(c.req.body).includes('"closing"');
const accountOf = (c: Call) =>
  /tok:(\w+)/.exec(c.req.headers.authorization)?.[1];

/// Everything in an account but its announcements.
const folder = (account: string) =>
  [...w.google.drive(account).files.values()].map((f) => [
    f.id,
    Object.entries(f.appProperties).filter(([k]) => !k.startsWith('asked-')),
    f.appProperties.kind === 'store' ? '' : [...f.bytes].join(),
  ]);
const itemsIn = (account: string) =>
  [...w.google.drive(account).files.values()]
    .filter((f) => !['store', 'mark'].includes(f.appProperties.kind))
    .map((f) => `${f.appProperties.kind}/${f.appProperties.id}`);
const saved = (b: Browser) =>
  b.run(async (a) => {
    const d = await a.storage.db();
    return {
      rows: await d.getAll('sessions'),
      audio: await d.getAllKeys('audio'),
    };
  });
const remembered = (b: Browser) => {
  const { storeId, items, allowSwitch, away, lastSyncAt, linked } = b.run((a) =>
    a.state.loadDriveState(),
  );
  return { storeId, items, allowSwitch, away, lastSyncAt, linked };
};

interface Run {
  /// What there is before it starts.
  before?: () => Promise<unknown>;
  start: (b: Browser) => Promise<unknown>;
  /// Whether an answer claims that it is finished, though it was stopped.
  done: (said: unknown) => boolean;
  empties?: true;
}
const isDone = (said: unknown) => said === 'done';
const runs: Record<string, Run> = {
  'a sync': {
    before: async () => {
      await save(A, 's3');
      await save(A, 's4');
      await sync(A);
      await sync(C);
      for (const id of ['s3', 's4'])
        await w.do(C, (a) => a.storage.deleteSession(id));
      await sync(C);
      await save(A, 's2', false);
    },
    start: (b) =>
      w.do(b, async (a) => {
        a.sync.enroll('progress', 's2');
        a.sync.enroll('recording', 's2');
        return a.destination.syncNow();
      }),
    done: isDone,
  },
  'a move': {
    before: () => save(A, 's2', false),
    start: (b) => w.do(b, (a) => a.destination.moveAllToDrive()),
    done: isDone,
  },
  'a delete in Drive': {
    start: (b) => w.do(b, (a) => a.destination.deleteItem('recording', 's1')),
    // the sync that follows may still be stopped
    done: (said) =>
      typeof said === 'number' && itemsIn('X').includes('recording/s1'),
  },
  '"Delete everything"': {
    before: () => save(A, 's2', false),
    start: wipe,
    done: (said) =>
      typeof said === 'object' && 'sessions' in said! && !('left' in said),
    empties: true,
  },
  'the end of another device\'s "Delete everything"': {
    before: async () => {
      w.effect = (c) => {
        const answer = Browsers.prototype.effect.call(w, c);
        if (isFlag(c)) C.cut = true;
        return answer;
      };
      await wipe(C).catch(() => {});
      w.effect = Browsers.prototype.effect;
      expect(folder('X').some(([, p]) => String(p).includes('closing'))).toBe(
        true,
      );
    },
    start: (b) => w.do(b, (a) => a.destination.syncNow()),
    done: isDone,
  },
};

const signInTo = (account: string) => {
  A.account = account;
  return A.run((a) => a.destination.signIn());
};
const events: Record<string, () => Promise<void> | void> = {
  'signs out and in to another account': async () => {
    await A.run((a) => a.destination.signOut());
    await signInTo('Y');
  },
  'signs in to another account': () => signInTo('Y'),
  'gets a new token': () => signInTo('X'),
  'has no token any more': () => A.run((a) => a.gis.dropToken()),
};
/// `sent`: the request is on its way. `taken`: it took effect, and the answer is on its way. `refused`: Google had a problem
/// with it, and the pause before it is sent again has begun.
type Moment = 'sent' | 'taken' | 'refused';

async function prepare(run: Run) {
  w.effect = Browsers.prototype.effect;
  await w.reset();
  B.account = 'Y';
  await save(B, 'y1');
  await sync(B);
  for (const b of [A, C]) {
    if (b === A) await save(A, 's1');
    await sync(b);
  }
  await run.before?.();
}

async function once(run: Run, moment: Moment, event: string, at: number) {
  await prepare(run);
  let n = 0;
  let flag = false;
  let after: { state: unknown; saved: unknown; sent: string[] } | undefined;
  const happen = async () => {
    await events[event]();
    if (moment !== 'refused') await w.quiet();
    after = { state: remembered(A), saved: await saved(A), sent: [] };
  };
  w.effect = (c) => {
    if (c.by !== A) return Browsers.prototype.effect.call(w, c);
    if (after) after.sent.push(`${accountOf(c)} ${c.req.method} ${c.req.url}`);
    flag ||= isFlag(c);
    if (++n !== at) return Browsers.prototype.effect.call(w, c);
    if (moment === 'refused') {
      w.google.fail({ status: 503 });
      A.app.api.setSleep(happen);
      return Browsers.prototype.effect.call(w, c);
    }
    const answer =
      moment === 'taken' ? Browsers.prototype.effect.call(w, c) : null;
    if (answer)
      return async () => {
        await happen();
        await answer();
      };
    return async () => {
      await happen();
      await Browsers.prototype.effect.call(w, c)();
    };
  };
  const y = folder('Y');
  const said = await run.start(A).catch((e: Error) => e);
  A.app.api.setSleep(async () => {});
  w.effect = Browsers.prototype.effect;
  if (!after) return false;

  const where = `request ${at}, ${moment}, ${event}: ${JSON.stringify(said)}`;
  expect(after.sent, where).toEqual([]);
  expect(run.done(said), where).toBe(false);
  expect(folder('Y'), where).toEqual(y);
  const now = remembered(A);
  if (run.empties)
    // its own items go, once Drive has the flag
    expect({ ...now, items: {} }, where).toEqual({
      ...(after.state as object),
      items: {},
    });
  else {
    expect(now, where).toEqual(after.state);
    expect(await saved(A), where).toEqual(after.saved);
  }

  // back in the first account it is carried through
  await A.run((a) => a.destination.signOut());
  await signInTo('X');
  await sync(A);
  await sync(A);
  if (run.empties) {
    // all or nothing, and what it said is true; without an answer to the closing request it cannot say
    const left = [(await saved(A)).rows.length, itemsIn('X').length];
    if (!flag) expect(said, where).toHaveProperty('name', 'DriveError');
    if (!(said instanceof Error)) expect(left, where).toEqual([0, 0]);
    else if (said.name === 'DriveError' || left[0])
      expect(left, where).toEqual([2, 2]);
    else expect(left, where).toEqual([0, 0]);
  } else expect((await saved(A)).rows.length, where).toBeGreaterThan(0);
  expect(folder('Y'), where).toEqual(y);
  return true;
}

/// The token ends some moments after the answer to request `at`: what the page remembers and has stays as it was then.
async function between(run: Run, at: number, moments: number) {
  await prepare(run);
  let n = 0;
  let state: unknown;
  let had: Promise<unknown> | undefined;
  w.effect = (c) => {
    const answer = Browsers.prototype.effect.call(w, c);
    if (c.by !== A || ++n !== at) return answer;
    return async () => {
      await answer();
      for (let i = 0; i < moments; i++) await new Promise(setImmediate);
      A.run((a) => a.gis.dropToken());
      state = remembered(A);
      had = saved(A);
    };
  };
  const said = await run.start(A).catch((e: Error) => e);
  w.effect = Browsers.prototype.effect;
  if (!had) return false;
  const where = `${moments} moments after ${at}: ${JSON.stringify(said)}`;
  if (run.empties) {
    // what was confirmed still goes here, and the rest is as it was
    const kept = { items: {}, lastSyncAt: 0 };
    expect({ ...remembered(A), ...kept }, where).toEqual({
      ...(state as object),
      ...kept,
    });
  } else {
    expect(remembered(A), where).toEqual(state);
    expect(await saved(A), where).toEqual(await had);
  }
  return true;
}

describe('one run, one sign-in', () => {
  for (const [name, run] of Object.entries(runs))
    for (const event of Object.keys(events))
      it(`${name}: whatever it is waiting for when its page ${event}`, async () => {
        const all = !event.startsWith('signs in') && !event.startsWith('gets');
        for (const moment of all
          ? (['sent', 'taken', 'refused'] as const)
          : (['sent'] as const)) {
          let at = 1;
          while (await once(run, moment, event, at)) at++;
          expect(at).toBeGreaterThan(5);
        }
      }, 60_000);

  for (const [name, run] of Object.entries(runs))
    it(`${name}: nothing here changes once the token has ended, also while an answer is made use of`, async () => {
      for (let moments = 1; moments <= 6; moments++) {
        let at = 1;
        while (await between(run, at, moments)) at++;
        expect(at).toBeGreaterThan(5);
      }
    }, 60_000);

  /// The token of A ends the moment something is about to change in its database.
  const endAtChange = async () => {
    const d = unwrap(await A.run((a) => a.storage.db())) as IDBDatabase;
    const open = d.transaction;
    vi.spyOn(d, 'transaction').mockImplementation((...args) => {
      if (args[1] === 'readwrite') A.run((a) => a.gis.dropToken());
      return open.apply(d, args);
    });
  };

  it('a recording is not let go of when the token ends at that very moment', async () => {
    await prepare({ start: sync, done: isDone });
    await save(A, 's2', false);
    A.run((a) => a.sync.enroll('progress', 's2'));
    A.run((a) => a.sync.enroll('recording', 's2'));
    await endAtChange();
    expect(await w.do(A, (a) => a.destination.syncNow())).toBe('needs-sign-in');
    expect(itemsIn('X')).toContain('recording/s2');
    expect((await saved(A)).audio).toEqual(['s2']);
  });

  it('of two deletes that are followed here, the second waits when the token ends at the first', async () => {
    await prepare(runs['a sync']);
    await endAtChange();
    expect(await w.do(A, (a) => a.destination.syncNow())).toBe('needs-sign-in');
    const ids = (await saved(A)).rows.map((r) => r.id);
    expect(ids.filter((id) => ['s3', 's4'].includes(id))).toHaveLength(1);
  });

  it('Move sends nothing to an account that was signed in to after it was pressed', async () => {
    await prepare({ start: sync, done: isDone });
    await save(A, 's2', false);
    const y = folder('Y');
    let moved: unknown;
    let pressed = false;
    w.effect = (c) => {
      const answer = Browsers.prototype.effect.call(w, c);
      if (pressed) return answer;
      pressed = true;
      return async () => {
        A.start(async (a) => {
          moved = await a.destination.moveAllToDrive();
        });
        for (let i = 0; i < 20; i++) await new Promise(setImmediate);
        await events['signs out and in to another account']();
        await answer();
      };
    };
    await w.do(A, (a) => a.destination.syncNow());
    expect(moved).toBe('needs-sign-in');
    expect(folder('Y')).toEqual(y);
  });

  it('"Delete everything" that Google turned down, before the sign-in changed, says that nothing was deleted', async () => {
    await prepare({ start: wipe, done: () => false });
    w.effect = (c) => {
      if (isFlag(c)) {
        w.google.fail({ status: 429 });
        A.app.api.setSleep(async () => signInTo('Y'));
      }
      return Browsers.prototype.effect.call(w, c);
    };
    const said = await wipe(A).catch((e: Error) => e);
    A.app.api.setSleep(async () => {});
    expect(said).toMatchObject({ name: 'DriveError' });
    expect(A.run((a) => a.state.loadDriveState().wiping)).toBeUndefined();
    expect((await saved(A)).rows).toHaveLength(1);
  });

  it('the end of an old sign-in leaves the new one alone', async () => {
    await prepare({ start: sync, done: isDone });
    const old = A.run((a) => a.gis.signInNow())!;
    let first = true;
    w.effect = (c) => {
      if (first) w.google.expireTokens();
      const answer = Browsers.prototype.effect.call(w, c);
      if (!first) return answer;
      first = false;
      return async () => {
        await signInTo('Y');
        await answer(); // 401
      };
    };
    await w.do(A, (a) => a.destination.syncNow());
    await A.run(() => old.revoke());
    expect(A.run((a) => a.gis.hasToken())).toBe(true);
  });
});
