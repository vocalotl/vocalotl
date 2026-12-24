// "How accurate is it?" (`#/accuracy`): its pages, their addresses and where Back goes. Design:
// docs/design/mockups/accuracy-2.html. Every test figure is in data/app/evidence.json, made from the results files.
import evidence from '../../../data/app/evidence.json';
import { pathOf, ROUTES } from './router.svelte';

export const figures = evidence;
export const count = (n: number) => n.toLocaleString('en-US');

export const PAGES = {
  overview: 'How accurate is it?',
  'heard-as': 'Heard as',
  pitch: 'Pitch',
  resonance: 'Resonance',
  'weight-and-breathiness': 'Weight and breathiness',
  live: 'Live',
  references: 'References',
} as const;
export type Page = keyof typeof PAGES;

export function pageOf(hash: string): Page {
  const sub = pathOf(hash).split('/')[1] ?? '';
  return Object.hasOwn(PAGES, sub) ? (sub as Page) : 'overview';
}

export function accuracyHref(page: Page = 'overview', ref?: string): string {
  const path = page === 'overview' ? '#/accuracy' : `#/accuracy/${page}`;
  return ref ? `${path}?ref=${ref}` : path;
}

export interface Back {
  href: string;
  label: string;
}

const isAccuracy = (hash: string) => pathOf(hash).split('/')[0] === 'accuracy';

/** Where each page was entered from: going back from a page under it does not change that. */
const entered: Partial<Record<Page, string>> = {};

export function noteArrival(from: string, to: string): void {
  if (!isAccuracy(to)) return;
  const page = pageOf(to);
  const path = pathOf(from);
  if (isAccuracy(from)) {
    const was = pageOf(from);
    if (was === page || page === 'overview') return;
    if (page === 'references' || was === 'overview') entered[page] = from;
  } else if (page === 'overview') {
    // the ways in from outside: Settings, or the result
    entered.overview = path === 'settings' ? '' : from || '#/';
  } else entered[page] = path === 'perception' ? from : undefined;
}

export function backOf(page: Page): Back {
  const from = entered[page];
  if (from && isAccuracy(from))
    return { href: from, label: PAGES[pageOf(from)] };
  if (from && pathOf(from) === 'perception')
    return { href: from, label: 'How it works' };
  if (page !== 'overview')
    return { href: accuracyHref(), label: PAGES.overview };
  if (!from) return { href: '#/settings', label: 'Settings' };
  // a screen of the navigation goes by its name there; a saved take or a fresh one is a result
  const screen = ROUTES.find(
    (r) => r.id !== 'home' && r.hash === `#/${pathOf(from)}`,
  );
  return { href: from, label: screen?.label ?? 'Result' };
}
