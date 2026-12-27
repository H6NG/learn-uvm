// Starting code fails, answers pass, common wrong answers get the right message. In tape-outs, the answer
// catches every bug and never blames the good chip, on many random seeds.
// node test/lessons.mjs [ch4 or a lesson id ...] [-v]     SEEDS=200 for the full sweep
import { FS, pick, edits, tapeRun } from './course.mjs';
let bad = 0; const V = process.argv.includes('-v'), N = +(process.env.SEEDS ?? 40), ok = (n, v, more = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : more); };
const list = pick(process.argv.slice(2)), brief = r => r.error ? `${r.error.msg} ${r.error.hint ?? ''} ${r.error.pos ? `${r.error.pos.f}:${r.error.pos.l}` : ''} ${r.error.stack ?? ''}` : FS.runErrors(r).slice(0, 2).map(l => l.text).join(' | ');
for (const l of list) {
  for (const k of ['id', 'title', 'sub', 'intro', 'done']) if (!l[k]) ok(`${l.id}: has ${k}`, false); if (l.kind !== 'hand' && l.hints.length < 2) ok(`${l.id}: has at least 2 hints`, false); if (l.predict && !(l.predict.ok in l.predict.a)) ok(`${l.id}: predict.ok exists`, false);
  for (const p of l.given ?? []) if (!FS.FILES[p]) ok(`${l.id}: ${p} exists`, false);
  if (l.kind === 'code') {
    const start = edits(l, FS.startOf), sol = edits(l, FS.solOf), runs = src => (l.runs ?? [{}]).map(r => FS.simulate(FS.job(l, src, r))), go = src => { const rs = runs(src); let c; try { c = l.checks(rs, src); } catch (e) { c = [['checks threw: ' + e.message, false, '']]; } return { c, rs }; };
    const a = go(start); ok(`${l.id}: the starting code fails`, !a.c.every(c => c[1])); if (V) console.log('       start:', a.rs.map(r => `${r.end} ${r.time} ${brief(r)}`).join(' / '), '\n      ', a.c.filter(c => !c[1]).map(c => c[2]).join(' | ')); if (a.rs.some(r => r.error?.build) && !l.startBroken) ok(`${l.id}: the starting code compiles`, false, a.rs.map(brief).join());
    const t0 = performance.now(), s = go(sol); ok(`${l.id}: the answer passes`, s.c.every(c => c[1]) && !s.rs.some(r => r.error), JSON.stringify(s.c) + s.rs.map(brief).join()); if (performance.now() - t0 > 4000) ok(`${l.id}: runs in under 4 s`, false);
    for (const [i, r] of s.rs.entries()) { const st = FS.BENCH[l.bench].uvm ? FS.uvmSteps(r, FS.BENCH[l.bench], l.detail) : FS.lineSteps(r); if (!st.length && l.bench !== 'fifo') ok(`${l.id}: run ${i} can be replayed`, false); }
    if (!(l.wrong?.length >= 2)) ok(`${l.id}: lists at least 2 common wrong answers`, false);
    for (const w of l.wrong ?? []) { const src = w.edits ? { ...start, ...w.edits(start, sol) } : { ...start, [l.files.find(f => f.edit).name]: w.code(start[l.files.find(f => f.edit).name], sol[l.files.find(f => f.edit).name]) }; const same = Object.keys(src).every(k => src[k] === start[k]), x = go(src), c = x.c; ok(`${l.id}: "${w.why}" gets its message`, !same && (w.build ? x.rs.some(r => r.error?.build) : w.hit in c && !c[w.hit][1]), same ? 'the edit changed nothing' : JSON.stringify(c) + x.rs.map(brief).join()); if (V) console.log('      ', x.rs.map(brief).join(' / ').slice(0, 300), '->', c.filter(q => !q[1]).map(q => q[2]).join(' | ')); }
  }
  if (l.kind === 'tapeout') {
    const start = edits(l, FS.startOf), sol = edits(l, FS.solOf), err = (src, b, s) => { const r = tapeRun(l, src, b, s); if (r.error) throw new Error(`${b ?? 'good'} seed ${s}: ${brief(r)}`); const e = FS.runErrors(r); if (l.lend && e.some(x => !/\[WRONG\]/.test(x.text))) throw new Error('unexpected: ' + e[0].text); return e.length; };
    for (const b of l.bugs) if (!FS.BUGS.some(x => x.id === b)) ok(`${b} is in the bug list`, false);
    let clean = false; try { clean = !err(start, null, 1) && l.bugs.every(b => err(start, b, 1)); } catch { } ok(`${l.id}: the starting code isn't enough`, !clean);
    const t0 = performance.now(); let runs = 0; for (const b of [null, ...l.bugs]) { let hit = 0, why = ''; try { for (let s = 1; s <= N; s++) { runs++; if (err(sol, b, s)) hit++; else if (b) why ||= `missed with seed ${s}`; } } catch (e) { why = e.message; hit = -1; } ok(`${l.id}, ${b ?? 'good chip'}: ${hit} of ${N} seeds report an error`, hit === (b ? N : 0), why); }
    console.log(`     ${((performance.now() - t0) / runs).toFixed(0)} ms per run`); if (l.budget && l.short) { ok(`${l.id}: 3 stars are possible`, !err(l.short(start), null, 1) && l.bugs.every(b => err(l.short(start), b, 1))); }
  }
}
for (const x of [...(FS.SHEET?.code ?? []), ...(FS.SHEET?.symptoms ?? [])]) if (x.lesson && !FS.LESSONS.some(l => l.id === x.lesson)) console.log(`note: the cheat sheet links to a lesson that doesn't exist: ${x.lesson}`);
for (const x of FS.FREE) for (const b of FS.BUGS.filter(b => b.chip === x.chip).slice(0, 1).map(b => b.id).concat(null)) { const r = FS.simulate(FS.job({ id: x.id, bench: x.bench, files: x.files, includes: x.includes, defines: x.defines }, {}, b ? { defines: { ['BUG_' + b]: true } } : {})); if (r.error) ok(`free bench ${x.id}${b ? ' with ' + b : ''} runs`, false, brief(r)); else if (!b && FS.runErrors(r).length) ok(`free bench ${x.id}: no errors on the good chip`, false, brief(r)); }
process.exitCode = bad ? 1 : 0; console.log(bad ? `${bad} problems` : `all good, ${list.length} lessons`);
