// node build.mjs: packs everything into first-silicon.html, one file that works from disk with no network.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ENGINE = ['values', 'kernel', 'lex', 'parse', 'types', 'solve', 'compile', 'builtin', 'cover', 'sim'].map(f => `engine/${f}.js`);
const find = (d, re) => fs.readdirSync(path.join(root, d), { recursive: true }).map(f => `${d}/${f.split(path.sep).join('/')}`).filter(f => re.test(f)).sort();
export const DATA = ['chips/bugs.js', ...find('chips', /\/(bugs|bench)\.js$/).filter(f => f !== 'chips/bugs.js'), 'lessons/chapters.js', ...find('lessons', /lessons?\.js$/)];
const APP = ['store', 'beetle', 'run', 'replay', 'zip', 'editor', 'views', 'sheet', 'app'].map(f => `app/${f}.js`);
const sv = []; for (const d of ['mini-uvm', 'chips', 'lessons']) for (const f of fs.readdirSync(path.join(root, d), { recursive: true })) if (/\.svh?$/.test(f)) sv.push(`${d}/${f.split(path.sep).join('/')}`);
const font = (family, file, w) => `@font-face{font-family:"${family}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'app/fonts', file)).toString('base64')}) format("woff2")}`;
const fonts = [['Barlow', 'barlow-400.woff2', 400], ['Barlow', 'barlow-600.woff2', 600], ['Barlow Condensed', 'barlow-condensed-600.woff2', 600], ['IBM Plex Mono', 'plex-mono-400.woff2', 400], ['IBM Plex Mono', 'plex-mono-600.woff2', 600]].map(a => font(...a)).join('\n');
const safe = s => s.replace(/<(?=\/script|!--|script)/gi, '\\x3C'); // these would end or confuse a script element
const js = l => safe(l.map(read).join('\n;\n')), files = JSON.stringify(Object.fromEntries(sv.sort().map(f => [f, read(f)]))).replace(/</g, '\\u003C');
const parts = { CSS: fonts + '\n' + read('app/style.css'), ENGINE: js(ENGINE), DATA: `FS.FILES=${files};\n` + js(DATA), APP: js(APP) };
const html = read('app/index.html').replace(/\/\*(CSS|ENGINE|DATA|APP)\*\//g, (_, k) => parts[k]);
if (process.argv[1] === fileURLToPath(import.meta.url)) { fs.writeFileSync(path.join(root, 'first-silicon.html'), html); console.log(`first-silicon.html, ${(html.length / 1024).toFixed(0)} KB`); }
