// Loads the whole course the way the page does.
import { FS, text } from './engine.mjs'; import { DATA } from '../build.mjs';
FS.FILES = new Proxy({}, { get: (_, p) => { try { return text(p); } catch { return undefined; } } });
for (const f of [...DATA.filter(f => !/lessons\/.*lessons?\.js$/.test(f)), 'app/run.js', 'app/replay.js', ...DATA.filter(f => /lessons\/.*lessons?\.js$/.test(f))]) (0, eval)(text(f) + `\n//# sourceURL=${f}`);
export { FS };
export const pick = a => { const w = a.filter(x => !x.startsWith('-')); return FS.LESSONS.filter(l => !w.length || w.includes(l.id) || w.includes('ch' + l.ch)); }; // ch4, or a lesson's id
export const edits = (l, f) => Object.fromEntries((l.files ?? []).map(x => [x.name, f(x)]));
export const tapeRun = (l, src, bug, seed) => FS.simulate(FS.job(l, src, { seed, defines: { TIMEOUT: l.timeout ?? '50us', ...(bug && { ['BUG_' + bug]: true }) } }));
