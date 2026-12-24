export type Rule =
  | 'raw-control'
  | 'headless-import'
  | 'raw-primitive'
  | 'drawn-mark'
  | 'look'
  | 'hover-style'
  | 'leaking-style'
  | 'css-import'
  | 'typed-colour'
  | 'typed-type'
  | 'typed-radius'
  | 'typed-shadow'
  | 'typed-motion'
  | 'typed-space'
  | 'typed-size'
  | 'typed-breakpoint'
  | 'text-switch'
  | 'token-name'
  | 'unstyled-class';
export interface Finding {
  rule: Rule;
  line: number;
  what: string;
}
export const RULES: Record<Rule, string>;
export function checkSource(
  source: string,
  options?: {
    design?: boolean;
    css?: boolean;
    primitives?: Set<string>;
    tokens?: { names: Set<string>; old: Set<string> } | null;
    local?: Set<string>;
  },
): Finding[];
export function readTokens(css: string): {
  names: Set<string>;
  old: Set<string>;
};
export function primitiveClasses(
  components: string[],
  baseCss: string,
): Set<string>;
export function customProperties(source: string): string[];
export function unstyledClasses(
  components: Record<string, string>,
  sheets: string[],
): { file: string; line: number; name: string }[];
