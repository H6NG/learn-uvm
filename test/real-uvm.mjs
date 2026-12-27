// Runs lesson code, unmodified, on the real UVM library with Verilator and compares the logs. Slow: about a minute per build.
// node test/real-uvm.mjs [ch4 or a lesson id ...]      ALL=1: every bug of a tape-out, not only the first
// Needs: verilator and z3 installed, and UVM_HOME pointing at the src folder of a UVM 2020 copy that Verilator supports
// (github.com/chipsalliance/uvm-verilator, branch uvm-2020-3.2-vlt).
import { execFile } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { FS, pick, edits } from './course.mjs';
const UVM = process.env.UVM_HOME; if (!UVM) { console.log('Set UVM_HOME first. See the top of this file.'); process.exit(2); }
const run = (cmd, args) => new Promise(ok => execFile(cmd, args, { maxBuffer: 1e9, timeout: 600000 }, (e, out, err) => ok({ e, out, err })));
// Keep our testbench's own messages; the real library also reports about itself.
const mine = l => l.filter(x => /^UVM_(INFO|WARNING|ERROR|FATAL) (?!:)/.test(x) && !/\[(UVM\/|NO_DPI_USED|NO_DPI_TSTNAME|NO_VISIT_CHECK)/.test(x)).map(x => x.replace(/^(UVM_\w+) \S*\/([\w.]+\(\d+\))/, '$1 $2').replace(/ (uvm_\w+\.svh?\(\d+\)) @/, ' @').replace(/@@\S+/g, '@@').replace(/ {2,}/g, ' ').trim());
const count = (l, s) => l.filter(x => x.startsWith('UVM_' + s)).length, jobs = [];
for (const l of pick(process.argv.slice(2))) {
  const start = edits(l, FS.startOf), sol = edits(l, FS.solOf);
  if (l.kind === 'code') { (l.runs ?? [{}]).forEach((r, i) => { const n = l.runs ? ` (${r.name ?? i})` : ''; if (!l.realStart) jobs.push([`${l.id} start${n}`, l, start, r, !l.random]); jobs.push([`${l.id} answer${n}`, l, sol, r, !l.random]); }); }
  if (l.kind === 'tapeout') for (const b of [null, ...(process.env.ALL ? l.bugs : l.bugs.slice(0, 1))]) jobs.push([`${l.id} answer, ${b ?? 'good chip'}`, l, sol, { defines: { TIMEOUT: l.timeout ?? '50us', ...(b && { ['BUG_' + b]: true }) } }, false]);
}
let bad = 0;
// Builds need a lot of memory, so only one runs at a time on this computer, even when several people or agents start this script.
const lock = path.join(os.tmpdir(), 'first-silicon-build.lock'), alive = () => { try { process.kill(+fs.readFileSync(lock, 'utf8'), 0); return true; } catch (e) { return e.code !== 'ESRCH'; } }; // only a lock whose owner is gone may be removed by someone else
const turn = async f => { for (;;) { try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch { if (!alive()) fs.rmSync(lock, { force: true }); await new Promise(r => setTimeout(r, 500 + Math.random() * 1500)); } } try { return await f(); } finally { try { if (fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.rmSync(lock); } catch { } } };
// Runs of one lesson that only differ in plus arguments share a build.
let built = new Map(), lesson = null; const clean = () => { for (const { dir } of built.values()) fs.rmSync(dir, { recursive: true, force: true }); built = new Map(); };
const one = async ([name, l, src, r, exact]) => {
  if (l !== lesson) { clean(); lesson = l; } const j = FS.job(l, src, r), key = JSON.stringify([j.files.slice(1), j.files[0].name === 'uvm_pkg.sv' ? 0 : j.files[0], j.defines, j.top, Object.entries(j.includes).filter(e => !/^uvm_/.test(e[0]))]), old = built.get(key), uvm = FS.BENCH[l.bench].uvm, dir = old?.dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'fsuvm-')), files = j.files.filter(f => f.name !== 'uvm_pkg.sv'); for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.text); for (const n in j.includes) if (!/^uvm_/.test(n)) fs.writeFileSync(path.join(dir, n), j.includes[n]);
  const b = old?.b ?? await turn(() => run('verilator', ['--binary', '--timing', '--timescale', '1ns/1ns', '-Wno-fatal', '-Wno-lint', '-Wno-style', '-j', '4', '--CFLAGS', '-O0', '--Mdir', path.join(dir, 'obj'), '--top-module', j.top, '+incdir+' + dir, ...Object.entries(j.defines).map(([k, v]) => `+define+${k}${v === true ? '' : '=' + v}`), ...(uvm ? ['+incdir+' + UVM, '+define+UVM_NO_DPI', path.join(UVM, 'uvm_pkg.sv')] : []), ...files.map(f => path.join(dir, f.name))])); built.set(key, { dir, b });
  let why = '', ok = false, info = ''; if (b.e) why = '\n   build failed: ' + b.err.split('\n').filter(x => /Error/.test(x)).slice(0, 4).join('\n   ');
  else {
    const x = await run(path.join(dir, 'obj/V' + j.top), ['+UVM_NO_RELNOTES', '+verilator+error+limit+1000000' /* it would stop at the first $error */, ...Object.entries(j.plus).map(([k, v]) => `+${k}${v === true ? '' : '=' + v}`)]), keep = uvm ? mine : t => t.filter(q => q && !/^- |%Error|%Warning/.test(q)).map(q => q.trimEnd()), done = x.out.search(/^- .*Verilog \$finish/m), real = keep((done < 0 ? x.out : x.out.slice(0, done)).split('\n')) /* Verilator still runs a few lines after $finish */, res = FS.simulate(j), ours = keep(res.log.filter(q => uvm || q.sev === 'text').map(q => q.text)); if (res.error) ours.push('stopped: ' + res.error.msg);
    const trouble = [(x.out + x.err).split('\n').filter(q => /^\[?.*%(Error|Fatal)/.test(q)).length, res.log.filter(q => q.sev === 'error' || q.sev === 'fatal').length]; // $error and $fatal in plain SystemVerilog
    if (exact) { const n = Math.max(real.length, ours.length); let i = 0; while (i < n && real[i] === ours[i]) i++; ok = i === n && !res.error; if (!ok) why = `\n   real: ${real[i] ?? x.err.slice(0, 200)}\n   ours: ${ours[i]}`; } else { ok = (count(real, 'ERROR') > 0) === (count(ours, 'ERROR') > 0) && (count(real, 'FATAL') > 0) === (count(ours, 'FATAL') > 0) && (count(real, 'INFO') > 0) === (count(ours, 'INFO') > 0) && !res.error; if (!uvm && (trouble[0] > 0) !== (trouble[1] > 0)) ok = false; if (!ok) why = `\n   ${uvm ? '' : `$error lines: real ${trouble[0]}, ours ${trouble[1]}. `}real last: ${real.at(-1)}\n   ours last: ${ours.at(-1)}`; }
    info = `${real.length} lines, real ${count(real, 'ERROR')}/${count(real, 'FATAL')}, ours ${count(ours, 'ERROR')}/${count(ours, 'FATAL')} errors/fatals`;
  }
  if (!ok) bad++; console.log(ok ? 'match' : 'DIFF ', name, '|', info + why);
};
for (const j of jobs) await one(j); clean();
console.log(bad ? `${bad} differences` : 'all match'); process.exitCode = bad ? 1 : 0;
