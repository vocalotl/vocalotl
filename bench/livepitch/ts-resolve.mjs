// node --import ./bench/livepitch/ts-resolve.mjs ...: lets Node load the app's TypeScript modules, whose relative imports omit ".ts"
// (Vite resolves them in the app). Only relative specifiers without an extension are retried with ".ts".
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) {
    if (/^\\.\\.?\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c);
    throw e;
  }
}`),
);
