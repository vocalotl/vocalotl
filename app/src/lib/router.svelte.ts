import { noteArrival } from './accuracy';
import { justSaved } from './sessionsStore.svelte';
import { memoryAudio } from './storage';
// Hash router: `#/` Home, `#/progress` Progress, `#/map` Map, `#/live` (Live: full-screen, the Live tab in the navigation; the old `#/practice`, `#/practice/live` and `#/practice/drill/*` addresses go there), `#/gallery` (component gallery, not in the navigation), `#/listen` (blinded listening audit, dev and test builds only like the gallery, not in the navigation), `#/goal` (choose a starting point), `#/goal/edit` (edit the goal; `?new=1` is step 2 of the first set-up), `#/goal/compare` (compare voices for the goal; belongs to Map), `#/settings`, `#/accuracy` and its pages (lib/accuracy.ts), `#/session/<id>` (the details page of one saved session, also the result right after a recording; not in the navigation). An unknown hash is Home. Static hosting needs no server rules.
export type Route =
  | 'home'
  | 'progress'
  | 'map'
  | 'live'
  | 'goal'
  | 'goaledit'
  | 'compare'
  | 'gallery'
  | 'settings'
  | 'listen'
  | 'perception'
  | 'accuracy'
  | 'session';
export const ROUTES: { id: Route; hash: string; label: string }[] = [
  { id: 'home', hash: '#/', label: 'Home' },
  { id: 'progress', hash: '#/progress', label: 'Progress' },
  { id: 'map', hash: '#/map', label: 'Map' },
  { id: 'live', hash: '#/live', label: 'Live' },
  { id: 'gallery', hash: '#/gallery', label: 'Component gallery' },
  { id: 'settings', hash: '#/settings', label: 'Settings' },
  { id: 'listen', hash: '#/listen', label: 'Listening audit' },
  { id: 'perception', hash: '#/perception', label: 'How the estimate works' },
  { id: 'accuracy', hash: '#/accuracy', label: 'How accurate is it?' },
];
/// The destinations shown in the navigation (the gallery and `#/listen`, an internal research tool, are reached by their address only; Settings has its own link at the foot of the sidebar and in the top bar).
export const NAV_ROUTES = ROUTES.filter(
  (r) =>
    r.id !== 'gallery' &&
    r.id !== 'settings' &&
    r.id !== 'listen' &&
    r.id !== 'perception' &&
    r.id !== 'accuracy',
);

export function pathOf(hash: string): string {
  return hash.replace(/^#\/?/, '').split(/[?#]/)[0].replace(/\/+$/, '');
}

/// The session id of `#/session/<id>`, or null for any other address.
export function sessionIdOf(hash: string): string | null {
  const m = /^session\/([^/]+)$/.exec(pathOf(hash));
  return m ? decodeURIComponent(m[1]) : null;
}

/// The session id of a Map address `#/map?session=<id>` (the map focused on that session), or null.
export function mapSessionOf(hash: string): string | null {
  return paramOf(hash, 'session');
}

/// The session of `#/perception?session=<id>` (the cues page for that session), or null.
export function perceptionSessionOf(hash: string): string | null {
  return paramOf(hash, 'session');
}

/// The voice of `#/map?voice=<clip name>` (the map with that reference voice selected and centred), or null. The clip
/// name is the voice's id in the reference table.
export function mapVoiceOf(hash: string): string | null {
  return paramOf(hash, 'voice');
}

export function paramOf(hash: string, name: string): string | null {
  const q = hash.split('?')[1]?.split('#')[0];
  return q ? new URLSearchParams(q).get(name) : null;
}

/// The Map address that selects a reference voice (and optionally keeps a session focused).
export function mapHref(voice: string, session?: string): string {
  const q = new URLSearchParams({ voice });
  if (session) q.set('session', session);
  return `#/map?${q}`;
}

/// The address an old one stands for (Practice is Live now; the evidence tables are in "How accurate is it?"), or null.
export function redirectOf(hash: string): string | null {
  const path = pathOf(hash);
  if (/^practice(\/|$)/.test(path)) return '#/live';
  return path === 'perception/evidence' ? '#/accuracy/heard-as' : null;
}

export function parseHash(hash: string): Route {
  const path = pathOf(hash);
  if (sessionIdOf(hash) !== null) return 'session';
  const moved = redirectOf(hash);
  if (moved) return parseHash(moved);
  if (path === 'accuracy' || path.startsWith('accuracy/')) return 'accuracy';
  if (path === 'goal') return 'goal';
  if (path === 'goal/edit') return 'goaledit';
  if (path === 'goal/compare') return 'compare';
  const id = ROUTES.find((r) => r.hash === `#/${path}`)?.id ?? 'home';
  // the component gallery and the listening audit are development tools: dev and test builds only, Home in the production build
  return (id === 'gallery' || id === 'listen') && !import.meta.env.DEV
    ? 'home'
    : id;
}

export const router = $state<{
  route: Route;
  id: string | null;
  /** The address shown. */
  hash: string;
}>({
  route: typeof location === 'undefined' ? 'home' : parseHash(location.hash),
  id: typeof location === 'undefined' ? null : sessionIdOf(location.hash),
  hash: typeof location === 'undefined' ? '' : location.hash,
});

export const sessionHash = (id: string) =>
  `#/session/${encodeURIComponent(id)}`;

/// Start listening to hash changes; returns the stop function. `busy`: a take is being recorded or analysed.
export function startRouter(busy: () => boolean = () => false): () => void {
  // Each event is judged by its own target address (not the address at the time the handler runs), so a quick
  // there-and-back never skips the departure. The result state belongs to the session just recorded and ends at the
  // first navigation to anything else.
  const on = (e?: HashChangeEvent) => {
    const h = e ? new URL(e.newURL).hash : location.hash;
    const moved = redirectOf(h);
    if (moved) {
      location.replace(moved);
      return;
    }
    const from = router.route;
    if (e) noteArrival(new URL(e.oldURL).hash, h);
    router.hash = h;
    router.route = parseHash(h);
    router.id = sessionIdOf(h);
    if (justSaved.unseen) {
      if (router.id === justSaved.id) justSaved.unseen = justSaved.open = false;
      else if (router.route === 'home') {
        if (justSaved.open && drawsOwnHeader(from) && !busy())
          location.hash = sessionHash(justSaved.id!);
      } else if (!drawsOwnHeader(router.route)) justSaved.open = false; // it can be opened, or deleted, from there
    } else if (justSaved.id !== null && router.id !== justSaved.id) {
      justSaved.id = null;
      justSaved.note = '';
      memoryAudio.clear(); // the recording of a take that was not stored is gone once its result is left
    }
  };
  on();
  window.addEventListener('hashchange', on);
  return () => window.removeEventListener('hashchange', on);
}

/// `#/goal/edit?new=1`: the details step of the first set-up (a step header with Back, not Cancel).
export const goalNewOf = (hash: string): boolean =>
  paramOf(hash, 'new') === '1';

/** Live and the goal screens draw their own header: no navigation, so no Stop and no notices. */
export const drawsOwnHeader = (r: Route) =>
  r === 'live' || r === 'goal' || r === 'goaledit';
