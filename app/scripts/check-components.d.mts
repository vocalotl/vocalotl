export interface Finding {
  rule: 'raw-button' | 'raw-primitive' | 'leaking-style' | 'css-import';
  line: number;
  what: string;
}
export function checkSource(source: string): Finding[];
export function compare(
  byFile: Record<string, Finding[]>,
  allow: Record<string, Record<string, number | string>>,
): string[];
export function checkFolder(src: string): Record<string, Finding[]>;
export interface Unstyled {
  file: string;
  line: number;
  name: string;
}
export function unstyledClasses(
  components: Record<string, string>,
  sheets: string[],
): Unstyled[];
export function compareClasses(
  found: Unstyled[],
  allow: Record<string, Record<string, string>>,
): string[];
export function checkClasses(src: string): Unstyled[];
