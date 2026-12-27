// The runs that run.mjs and real.mjs share, and how the logs are made comparable.
import { createHash } from 'node:crypto'; import { FS, text } from '../engine.mjs';
export const H = { UVM_VERBOSITY: 'UVM_HIGH' };
// Runs that don't match yet, and why. The cause is outside uvm_reg.svh.
const KNOWN = {
  no_sequencer: 'uvm_pkg.sv reports as "seq" where the real library says "reporter@@seq", and stops at the first fatal of that moment',
};
export const JOBS = [
  ...['auto', 'predictor', 'stale', 'fresh', 'check', 'check_predictor', 'builtin', 'builtin_predictor', 'response', 'threads', 'field', 'address', 'random', 'constraint', 'policy', 'mistakes', 'unlocked', 'hook', 'lock', 'no_sequencer', 'no_adapter', 'no_predictor_adapter', 'no_predict'].map(t => [t, {}]),
  ['auto', H], ['hook', H], ['predictor', H], ['fresh', H], ['check_predictor', H],
  ...['RESET', 'STUCK', 'COUNT', 'W1C', 'RC'].flatMap(BUG => [['builtin', { BUG }], ['auto', { BUG }], ['predictor', { BUG }]]),
].map(([t, plus]) => ({ name: [t, ...Object.values(plus)].join(' '), plus: { UVM_TESTNAME: t + '_test', ...plus }, known: KNOWN[t] }));
const inc = () => ({ 'uvm_macros.svh': text('mini-uvm/uvm_macros.svh'), 'uvm_reg.svh': text('mini-uvm/uvm_reg.svh') });
export const run = (plus, tb = text('test/reg/tb.sv')) => FS.simulate({
  files: [{ name: 'uvm_pkg.sv', text: '`include "uvm_macros.svh"\n' + text('mini-uvm/uvm_pkg.sv') }, { name: 'tb.sv', text: tb }],
  includes: inc(), top: 'top', plus, maxTime: 5e6 });
// Keep the UVM_* lines, without the library's file names and the messages it prints about itself.
export const mine = l => l.filter(x => /^UVM_(INFO|WARNING|ERROR|FATAL) (?!:)/.test(x) && !/\[(UVM\/COMP|UVM\/RELNOTES|UVM\/REPORT|NO_DPI_USED|NO_DPI_TSTNAME|NO_VISIT_CHECK)/.test(x))
  .map(x => x.replace(/^(UVM_\w+) \S*\/([\w.]+\(\d+\))/, '$1 $2').replace(/ (uvm_\w+\.svh?\(\d+\)) @/, ' @').replace(/ {2,}/g, ' ').trim());
export const sha = lines => createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16);
