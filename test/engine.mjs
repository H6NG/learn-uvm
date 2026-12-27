// Loads the engine the way the page does: plain scripts, in order.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ENGINE = ['values', 'kernel', 'lex', 'parse', 'types', 'solve', 'compile', 'builtin', 'cover', 'sim'];
for (const f of ENGINE) (0, eval)(fs.readFileSync(path.join(root, 'engine', f + '.js'), 'utf8') + `\n//# sourceURL=${f}.js`);
export const FS = globalThis.FS;
export const text = f => fs.readFileSync(path.join(root, f), 'utf8');
export const show = r => { for (const l of r.log) console.log(l.sev === 'text' ? l.text : `[${l.sev}] ${l.text}`); if (r.error) console.log('ERROR', r.error.msg, r.error.pos ?? '', r.error.hint ?? '', r.error.stack ?? ''); };
