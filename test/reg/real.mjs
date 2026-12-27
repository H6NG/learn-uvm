// Runs tb.sv, unmodified, here and on the real UVM library with Verilator, and compares the UVM_* log lines.
// Takes a minute or two to build. UVM_HOME: see ../real-uvm.mjs. OBJ=folder keeps the build; -v shows every difference.
import { execFileSync, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { root } from '../engine.mjs'; import { JOBS, run, mine, sha } from './jobs.mjs';
const UVM = process.env.UVM_HOME; if (!UVM) { console.log('Set UVM_HOME first. See the top of test/real-uvm.mjs.'); process.exit(2); }
const dir = process.env.OBJ ?? fs.mkdtempSync(path.join(os.tmpdir(), 'fsreg-')), exe = path.join(dir, 'obj/Vtop'), tb = path.join(root, 'test/reg/tb.sv');
if (!fs.existsSync(exe) || fs.statSync(exe).mtimeMs < fs.statSync(tb).mtimeMs)
  execFileSync('verilator', ['--binary', '--timing', '--timescale', '1ns/1ns', '-Wno-fatal', '-Wno-lint', '-Wno-style', '-j', '4', '--CFLAGS', '-O0', '--Mdir', path.join(dir, 'obj'), '--top-module', 'top', '+incdir+' + UVM, '+define+UVM_NO_DPI', path.join(UVM, 'uvm_pkg.sv'), tb], { stdio: 'pipe', maxBuffer: 1e9 });
let bad = 0, known = 0, total = 0; const saved = {}; const limit = process.argv.includes('-v') ? 1e9 : 8;
// The differences only, in order. After an extra or missing line it finds its place again.
const diff = (a, b) => { const r = []; let i = 0, k = 0; while (i < a.length || k < b.length) { if (i < a.length && a[i] === b[k]) { i++; k++; continue; } let s = 1; for (; s < 60; s++) { let x = 0; while (x <= s && !(i + x < a.length && a[i + x] === b[k + s - x])) x++; if (x <= s) { r.push(...a.slice(i, i + x).map(l => 'real: ' + l), ...b.slice(k, k + s - x).map(l => 'ours: ' + l)); i += x; k += s - x; break; } } if (s === 60) { r.push(...a.slice(i).map(l => 'real: ' + l), ...b.slice(k).map(l => 'ours: ' + l)); break; } } return r; };
for (const j of JOBS) {
  const out = spawnSync(exe, ['+UVM_NO_RELNOTES', ...Object.entries(j.plus).map(([k, v]) => `+${k}=${v}`)], { encoding: 'utf8', maxBuffer: 1e9, timeout: 60000 });
  const real = mine(out.stdout.split('\n')), r = run(j.plus), ours = mine(r.log.map(l => l.text)), ds = diff(real, ours); let d = ds.length; if (r.error) { d++; console.log(r.error); }
  for (const l of ds.slice(0, limit)) console.log('   ' + l);
  if (real.length) saved[j.name] = { lines: real.length, sha: sha(real) }; total += real.length;
  if (d && j.known) { known++; console.log(`known ${j.name}: ${j.known}`); continue; }
  if (d || !real.length) bad++; console.log(d || !real.length ? `DIFF  ${j.name}: ${d} of ${real.length} lines differ` : `match ${j.name} (${real.length} lines)`);
}
console.log(`${JOBS.length - bad - known} of ${JOBS.length} runs match, ${known} differ for a known reason, ${bad} differ. ${total} lines compared.`);
fs.writeFileSync(path.join(root, 'test/reg/real-logs.json'), JSON.stringify(saved, null, 1) + '\n'); // so that run.mjs can check without Verilator
if (!process.env.OBJ) fs.rmSync(dir, { recursive: true });
process.exitCode = bad ? 1 : 0;
