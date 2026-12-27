// Check 1: the same RTL and procedural code on this engine and on Icarus Verilog, compared line by line.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { FS, root, text } from './engine.mjs';
const jobs = [['arith', []], ['timing', []], ...['', 'LOST_CARRY', 'TWINS', 'FAR_CORNER', 'LEFTOVERS', 'TIRED'].map(b => ['alu_rtl', ['chips/alu/alu_types.sv', 'chips/alu/alu.sv'], b && 'BUG_' + b])];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-')); let bad = 0;
for (const [n, files, def] of jobs) {
  const all = [...files, `test/conformance/${n}.sv`]; let want;
  try { execFileSync('iverilog', ['-g2012', '-s', 't', ...(def ? ['-D', def] : []), '-o', `${tmp}/a.vvp`, ...all.map(f => path.join(root, f))], { stdio: 'pipe' }); want = String(execFileSync('vvp', ['-n', `${tmp}/a.vvp`])).split('\n').filter(l => !/\$finish called/.test(l)); } catch (e) { console.log('SKIP', n, String(e.stderr ?? e.message).split('\n').slice(0, 4).join('\n')); bad++; continue; }
  const r = FS.simulate({ files: all.map(f => ({ name: f, text: text(f) })), top: 't', defines: def ? { [def]: true } : {} }), got = r.log.map(l => l.text).concat(''); let d = 0;
  for (let i = 0; i < Math.max(want.length, got.length); i++) if ((want[i] ?? '') !== (got[i] ?? '')) { if (d++ < 6) console.log(`   ${n} line ${i + 1}\n     icarus: ${want[i]}\n     ours:   ${got[i]}`); }
  if (r.error) console.log('   error', r.error.msg, r.error.pos, r.error.hint, r.error.stack ?? ''); if (d || r.error) bad++;
  console.log(d || r.error ? 'DIFF' : 'same', n, def ?? '', `(${want.length - 1} lines)`);
}
process.exitCode = bad ? 1 : 0;
