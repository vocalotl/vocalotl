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
