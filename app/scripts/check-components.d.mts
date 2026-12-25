import type { Finding } from './component-rules.mjs';

export function checkFolder(src: string): Record<string, Finding[]>;
export function report(byFile: Record<string, Finding[]>): string[];
