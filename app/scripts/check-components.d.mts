import type { Finding, Rule } from './component-rules.mjs';

export type Counts = Record<string, Partial<Record<Rule, number>>>;
export function checkFolder(src: string): Record<string, Finding[]>;
export function count(byFile: Record<string, Finding[]>): Counts;
export function compare(
  byFile: Record<string, Finding[]>,
  counts: Counts,
): string[];
export function lower(
  byFile: Record<string, Finding[]>,
  counts: Counts,
): Counts;
export function totals(counts: Counts): Record<Rule, number>;
export function risen(before: Counts, after: Counts): string[];
export function write(counts: Counts): string;
