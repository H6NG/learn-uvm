// The register layer, without Verilator: every run must still give the log that the real UVM library gave
// (real.mjs saves a fingerprint of each in real-logs.json). Then what only exists here: recorder lines and "not supported".
import { text } from '../engine.mjs'; import { JOBS, run, mine, sha } from './jobs.mjs';
let bad = 0; const ok = (n, v, more = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : more); };
const real = JSON.parse(text('test/reg/real-logs.json')), t0 = performance.now(); let lines = 0;
for (const j of JOBS) {
  const r = run(j.plus), l = mine(r.log.map(x => x.text)), same = !r.error && sha(l) === real[j.name]?.sha; lines += l.length;
  if (!same && j.known) console.log('gap ', j.name + ': ' + j.known); else ok(`${j.name} (${l.length} lines)`, same, r.error?.msg ?? 'differs from the real library. real.mjs shows where.');
}
console.log(`     ${lines} lines in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

const reg = t => run({ UVM_TESTNAME: t }).trace.filter(e => e.k === 'reg').map(e => e.a), has = (l, ...w) => l.some(a => w.every((x, i) => String(a[i]) === String(x)));
const s = reg('stale_test');
ok('recorder: model', has(s, 'model', 'regs.load', 4, 100) && s.filter(a => a[0] === 'model').length === 8);
ok('recorder: read, mirror_error, predict, mirror', has(s, 'read', 'regs.load', 153) && has(s, 'mirror_error', 'regs.load', 153, 100) && has(s, 'predict', 'regs.load', 153) && has(s, 'mirror', 'regs.load', 153, 153), JSON.stringify(s));
const a = reg('auto_test'); ok('recorder: write, and set() changes only the desired value', has(a, 'write', 'regs.ctrl', 0x303) && has(a, 'mirror', 'regs.ctrl', 0x2a03, 0x303), JSON.stringify(a.slice(0, 20)));

// Swap the body of one test for a call that isn't supported.
const tb = text('test/reg/tb.sv'), swap = 'regs.load.write(status, 1);                   show("after write", regs.load);'; if (!tb.includes(swap)) throw new Error('no_predict_test has changed');
for (const [name, code] of [['write through the backdoor', 'regs.load.write(status, 1, UVM_BACKDOOR);'], ['mirror through the backdoor', 'regs.load.mirror(status, UVM_CHECK, UVM_BACKDOOR);'], ['peek', 'regs.load.peek(status, v);'], ['poke', 'regs.load.poke(status, 1);'],
  ['big-endian map', "void'(regs.create_map(\"m\", 0, 4, UVM_BIG_ENDIAN));"], ['block in a block', 'begin chip_regs b = new("b"); b.configure(regs); end'], ['sequence without a body', 'begin uvm_reg_sequence #() q = new("q"); q.start(agent.sequencer); end']]) {
  const r = run({ UVM_TESTNAME: 'no_predict_test' }, tb.replace(swap, code)), f = r.log.map(l => l.text).filter(l => /^UVM_FATAL (?!:)/.test(l));
  ok(`${name}: ${f[0]?.replace(/.*\[/, '[')}`, !r.error && f.length === 1 && f[0].includes('[NOT_SUPPORTED]'), r.error?.msg ?? '');
}
process.exitCode = bad ? 1 : 0;
