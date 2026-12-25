// Test support: several browsers of one person in one test, each with its own app, storage and sign-in, against one fake
// Google. What a browser's code does stays in that browser however the calls interleave (AsyncLocalStorage). Every
// request waits until the test lets it through, so others can act before it, and between its effect and its answer.
import { AsyncLocalStorage } from 'node:async_hooks';
import { IDBFactory } from 'fake-indexeddb';
import { vi } from 'vitest';
import { bodyBytes, installGis } from '../../src/lib/drive/testsupport';
import { FakeGoogle, type Req, type Res } from './fakeGoogle';

const load = async () => ({
  destination: await import('../../src/lib/drive/destination'),
  sync: await import('../../src/lib/drive/sync'),
  state: await import('../../src/lib/drive/state'),
  api: await import('../../src/lib/drive/api'),
  gis: await import('../../src/lib/drive/gis'),
  ui: await import('../../src/lib/drive/store.svelte'),
  storage: await import('../../src/lib/storage'),
  saving: await import('../../src/lib/destination'),
  goal: await import('../../src/lib/goal'),
  goals: await import('../../src/lib/goalStore.svelte'),
  settings: await import('../../src/lib/settingsStore.svelte'),
});
type App = Awaited<ReturnType<typeof load>>;

export interface Call {
  by: Browser;
  req: Req;
  answer: (r: Res | 'lost') => void;
}
/// A request that its page has given up and that Google has not received yet.
export type Late = Pick<Call, 'by' | 'req'> & { account: string };
class Memory {
  map = new Map<string, string>();
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => void this.map.set(k, String(v));
  removeItem = (k: string) => void this.map.delete(k);
  clear = () => this.map.clear();
}
const inside = new AsyncLocalStorage<Browser>();

export class Browser {
  local = new Memory();
  idb = new IDBFactory();
  account = 'X';
  /// The network is down: every request is lost.
  cut = false;
  app!: App;
  /// What the browser is busy with, started by `start`.
  busy = 0;
  constructor(public name: string) {}
  run<T>(f: (app: App) => T): T {
    return inside.run(this, () => f(this.app));
  }
  start(f: (app: App) => Promise<unknown>) {
    const page = this.app;
    this.busy++;
    void this.run(f)
      .catch(() => {})
      .finally(() => {
        if (this.app === page) this.busy--; // else it was closed
      });
  }
}

export class Browsers {
  google = new FakeGoogle();
  waiting: Call[] = [];
  /// Requests that are still on their way (`delay`), in the order they were sent.
  late: Late[] = [];
  /// Called when a request is about to take effect.
  watch: (c: Call) => void = () => {};
  private constructor(public all: Browser[]) {}

  static async open(names: string[]): Promise<Browsers> {
    const all = names.map((n) => new Browser(n));
    const w = new Browsers(all);
    const outside = { idb: indexedDB, local: localStorage };
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      get: () => inside.getStore()?.idb ?? outside.idb,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => inside.getStore()?.local ?? outside.local,
    });
    Object.defineProperty(installGis(), 'account', {
      get: () => inside.getStore()?.account,
    });
    globalThis.fetch = ((url: string, init?: RequestInit) =>
      w.request(String(url), init)) as typeof fetch;
    for (const b of all) {
      vi.resetModules();
      b.app = await inside.run(b, load);
      b.app.api.setSleep(async () => {});
    }
    return w;
  }

  /// Every browser and Drive as new.
  async reset() {
    this.google = new FakeGoogle();
    this.late = [];
    for (const b of this.all)
      await b.run(async (a) => {
        a.storage.resetDb();
        a.gis.resetGis();
        b.local.clear();
        b.idb = new IDBFactory();
        b.cut = false;
        b.account = 'X';
        a.settings.reloadSettings();
        a.settings.updateSettings({
          keepRecordings: true,
          keepProgress: true,
          destinationId: 'drive',
        });
        a.goals.reloadGoal();
        a.destination.clearAudioCache();
        await a.ui.refreshDriveUi();
      });
  }

  private async request(url: string, init?: RequestInit): Promise<Response> {
    const by = inside.getStore()!;
    const headers = Object.fromEntries(
      Object.entries((init?.headers ?? {}) as Record<string, string>).map(
        ([k, v]) => [k.toLowerCase(), v],
      ),
    );
    const req: Req = {
      method: init?.method ?? 'GET',
      url,
      headers,
      body: await bodyBytes(init?.body),
    };
    const res = by.cut
      ? 'lost'
      : await new Promise<Res | 'lost'>((answer) =>
          this.waiting.push({ by, req, answer }),
        );
    if (res === 'lost') throw new TypeError('network lost');
    return new Response(res.status === 204 ? null : (res.body as BodyInit), {
      status: res.status,
      headers: res.headers,
    });
  }

  /// Whose request has taken effect and is not answered yet.
  private held = new Set<Browser>();
  private works = (b: Browser) =>
    (b.busy > 0 || b.app.ui.driveUi.busy) &&
    !this.held.has(b) &&
    !this.waiting.some((c) => c.by === b);
  /// Until every browser is idle or waits for an answer.
  async quiet() {
    for (let calm = 0; calm < 3;) {
      await new Promise((r) => setImmediate(r));
      calm = this.all.some(this.works) ? 0 : calm + 1;
    }
  }
  /// Let one request take effect. The answer is given by the function this returns.
  effect(c: Call): () => void | Promise<void> {
    this.waiting.splice(this.waiting.indexOf(c), 1);
    if (!c.by.cut) this.watch(c);
    const res = c.by.cut ? 'lost' : this.google.handle(c.req);
    this.held.add(c.by);
    return () => {
      this.held.delete(c.by);
      c.answer(c.by.cut ? 'lost' : res);
    };
  }
  /// The page hears nothing of its request, as if it were lost, and the request arrives when the test says so (`arrive`).
  delay(c: Call) {
    this.waiting.splice(this.waiting.indexOf(c), 1);
    this.late.push({ by: c.by, req: c.req, account: c.by.account });
    c.answer('lost');
  }
  arrive(x: Late | undefined = this.late[0]): Res | undefined {
    if (!x) return undefined;
    this.late.splice(this.late.indexOf(x), 1);
    this.watch({ ...x, answer: () => {} });
    return this.google.handle(x.req);
  }
  /// The page is closed, whatever it was doing, and opened again: storage stays, the token does not.
  async reopen(b: Browser) {
    this.waiting = this.waiting.filter((c) => c.by !== b);
    this.held.delete(b);
    b.app.storage.resetDb();
    vi.resetModules();
    b.app = await inside.run(b, load);
    b.busy = 0;
    b.cut = false;
    b.app.api.setSleep(async () => {});
    b.run((a) => a.settings.reloadSettings());
    await b.run((a) => a.destination.resumeHere());
    await b.run((a) => a.ui.refreshDriveUi());
  }
  /// Let one browser do something, with a network that answers at once, until it is idle again.
  async do<T>(b: Browser, f: (app: App) => T | Promise<T>): Promise<T> {
    let out: { value: T } | { error: unknown } | undefined;
    b.start(async (a) => {
      try {
        out = { value: await f(a) };
      } catch (error) {
        out = { error };
      }
    });
    await this.finish(b);
    if (out && 'error' in out) throw out.error;
    return out!.value;
  }
  /// Answer everything, first come first served, until `b` (or every browser) is done.
  async finish(b?: Browser) {
    for (;;) {
      await this.quiet();
      const c = this.waiting.find((x) => !b || x.by === b);
      if (!c) return;
      await this.effect(c)();
    }
  }
}
