// Turns a recorded run into steps with a caption and a full picture state each, so replay works in both directions.
{
  const MAX = 8000;
  // What every wire was just before each rising clock edge: that is what the chip and the monitor see.
  const samples = (r, clk) => {
    const at = {}, out = [], names = r.waves.sigs.map(s => s.path);
    for (const [t, i, v] of r.waves.ch) { const n = names[i]; if (n === clk && v === '1' && at[n] === '0') out.push({ t, v: { ...at } }); at[n] = v; }
    return out;
  };
  const num = h => /^[0-9a-f]+$/.test(h ?? '') ? parseInt(h, 16) : null, last = p => p.split('.').at(-1), up = p => p.split('.').slice(0, -1).join('.');
  const KIND = { sequencer: 'Sequencer', driver: 'Driver', monitor: 'Monitor', scoreboard: 'Scoreboard', subscriber: 'Subscriber', agent: 'agent', env: 'environment', test: 'test' };

  // The testbench as it was built: a tree of parts, and which of them are really connected.
  FS.tree = r => {
    const all = new Map(), box = k => k === 'test' || k === 'env' || k === 'agent';
    for (const e of r.trace) if (e.k === 'component' && e.a[2] !== 'port' && e.a[2] !== 'fifo') { const c = { path: e.a[0], type: e.a[1], kind: e.a[2], kids: [], name: last(e.a[0]), box: box(e.a[2]) }, p = all.get(up(c.path)); if (p && !p.box && p.kind !== 'component') continue; if (p) { p.kids.push(c); p.box = true; } c.top = !p; all.set(c.path, c); }
    const owner = p => { while (p && !all.has(p)) p = up(p); return all.get(p) ?? null; }, count = {}; for (const c of all.values()) count[c.kind] = (count[c.kind] ?? 0) + 1;
    for (const c of all.values()) { const twin = (all.get(up(c.path))?.kids ?? []).some(k => k !== c && k.kind === c.kind); c.title = KIND[c.kind] && !c.box && !twin ? KIND[c.kind] : c.name; c.say = twin && !c.box && KIND[c.kind] ? `${KIND[c.kind]} ${c.name}` : count[c.kind] > 1 && KIND[c.kind] ? `${c.title} ${c.kind === 'agent' || c.kind === 'scoreboard' || c.kind === 'subscriber' ? c.name : last(up(c.path))}` : c.title; }
    const wires = []; for (const e of r.trace) if (e.k === 'connect') { const a = owner(e.a[0]), b = owner(e.a[1]); if (a && b && a !== b && !a.box && !b.box) wires.push([a.path, b.path]); }
    // Ports that go through an environment or agent on the way: follow them to the parts at both ends.
    const links = r.trace.filter(e => e.k === 'connect').map(e => e.a), next = p => links.filter(l => l[0] === p).map(l => l[1]); for (const [a, b] of links) { const o = owner(a); if (!o || o.box) continue; const go = (p, n) => { const q = owner(p); if (q && !q.box) { if (q !== o && !wires.some(w => w[0] === o.path && w[1] === q.path)) wires.push([o.path, q.path]); } else if (n < 6) for (const x of next(p)) go(x, n + 1); }; go(b, 0); }
    const pins = new Set(r.trace.filter(e => e.k === 'config' && e.a[0] === 'hit' && ['driver', 'monitor'].includes(all.get(e.a[1])?.kind)).map(e => e.a[1]));
    return { all, roots: [...all.values()].filter(c => c.top), wires, owner, pins };
  };

  // B: the bench. detail: which quiet events also get a step ('build', 'config').
  FS.uvmSteps = (r, B, detail = []) => {
    const T = FS.tree(r), steps = [], dflt = f => { const v = Object.values(f).filter(x => typeof x !== 'object'); return v.slice(0, 4).join(' '); }, say = o => { try { return (B.label ? B.label(o.f, o.type) : null) ?? dflt(o.f); } catch { return dflt(o.f); } };
    const takes = B.takes?.length ? samples(r, B.clk).flatMap(s => B.takes.filter(k => k.when(n => s.v[n])).map(k => ({ t: s.t, label: k.label(n => s.v[n]), drv: k.drv }))) : [];
    let st = { stat: {}, toks: [], seqs: [], made: 0, chip: '' }; const seqs = new Map(), open = new Map(), tries = new Map(), score = new Map(); let k = 0, n = 0, at = 0, built = 0, mon = null, spread = 0;
    const add = (t, n, cap, patch = {}, kind = '') => { if (steps.length < MAX) { st = { ...st, ...patch }; steps.push({ t, n, e: at, cap, kind, st }); } };
    const stat = (p, s) => ({ ...st.stat, [p]: s }), tok = (key, where, label, bad = false) => [...st.toks.filter(x => x.key !== key), { key, at: where, label, bad }], drop = f => st.toks.filter(x => !f(x));
    const live = (id, s) => { const q = seqs.get(id); if (q) q.s = s; return [...seqs.values()].filter(q => q.on).map(q => ({ id: q.id, name: q.name, sqr: q.sqr, s: q.s })); }, nm = p => T.owner(p)?.say ?? last(p), nameSeq = id => { const q = seqs.get(id), many = [...seqs.values()].length > 1; return q ? many ? `Sequence ${q.name}` : 'Sequence' : 'Sequence'; };
    const wire = new Map(T.wires.map(([a, b]) => [b, a])), drvOf = sqr => T.wires.find(w => w[1] === sqr)?.[0] ?? null, sqrOf = drv => T.wires.find(w => w[0] === drv && T.all.get(w[1])?.kind === 'sequencer')?.[1];
    const take = s => { const d = [...T.all.values()].filter(c => c.kind === 'driver' && (!s.drv || s.drv.test(c.path))), q = d.length === 1 ? sqrOf(d[0].path) : null; add(s.t, n, `Clock edge: the chip takes ${s.label}.`, { chip: 'working on ' + s.label, toks: q ? tok('send:' + q, 'chip', s.label) : st.toks }); if (q) steps.at(-1).st.toks.find(t => t.key === 'send:' + q).from = d[0].path; };
    r.trace.forEach((e, i) => {
      while (k < takes.length && takes[k].t <= e.t) take(takes[k++]); n = e.n; at = i;
      const a = e.a, go = (cap, patch, kind) => add(e.t, e.n, cap, patch, kind);
      switch (e.k) {
        case 'component': if (a[2] === 'port' || a[2] === 'fifo') break; built++; st = { ...st, made: st.made + 1 }; if (detail.includes('build')) go(`${a[2] === 'test' ? 'UVM creates the test' : !up(a[0]) ? `${last(a[0])} is created at the very top, outside the test` : `${nm(up(a[0]))} creates ${last(a[0])}`}: ${a[1]}.`, { hot: a[0] }); break;
        case 'phase': if (a[0] === 'connect') go(`Build phase${detail.includes('build') ? ' done' : ''}: UVM created ${built} part${built === 1 ? '' : 's'}, from the top down.`, { hot: null }); else if (a[0] === 'end_of_elaboration') go(T.wires.length ? `Connect phase: ${T.wires.length} connection${T.wires.length === 1 ? '' : 's'} made.` : built > 2 ? 'Connect phase: nothing was connected.' : 'Connect phase.'); else if (a[0] === 'run') go('Run phase: the only phase that takes time. Every run_phase starts now.'); else if (a[0] === 'report' ) go('Report phase: everyone sums up.'); break;
        case 'config': if (!detail.includes('config') || (a[0] === 'miss' && a[2] === 'is_active')) break; go(a[0] === 'set' ? `config_db set: "${a[2]}" for "${a[1]}".` : a[0] === 'hit' ? `config_db get: ${last(a[1])} finds "${a[2]}" at ${a[1]}.` : `config_db get: ${last(a[1])} looks for "${a[2]}" at ${a[1]} and finds nothing.`, a[0] === 'set' ? {} : { stat: stat(a[1], a[0] === 'hit' ? `found ${a[2]}` : `no ${a[2]}`), hot: a[1] }, a[0] === 'miss' ? 'odd' : ''); break;
        case 'factory': if (a[0] !== a[1] && a[1] !== '<unknown>') go(`The factory was asked for ${a[0]}, and makes ${a[1]} instead.`); break;
        case 'objection': go(a[0] === 'raise' ? `${last(a[1])} raises an objection: “don’t stop yet”.` : `${last(a[1])} drops its objection.${a[2] > 0 ? ` ${a[2]} left.` : ''}`); break;
        case 'sequence': { if (a[0] === 'start') { seqs.set(a[4], { id: a[4], name: a[1], sqr: a[3], on: true, s: 'running' }); go(`The sequence ${a[2] === '<unknown>' ? a[1] : a[2]} starts${a[3] ? ` on ${nm(a[3])}` : ' without a sequencer of its own'}.`, { seqs: live() }); } else { const q = seqs.get(a[4]); if (q) q.on = false; go(`The sequence ${a[1]} is finished.`, { seqs: live() }); } break; }
        case 'queue': go(`${nameSeq(a[2])}: start_item. It asks for a turn and waits.`, { seqs: live(a[2], 'waiting for its turn') }); break;
        case 'ask': { const d = drvOf(a[0]); go(`${d ? nm(d) : 'Driver'}: get_next_item. It asks for an item and waits.`, { stat: stat(d, 'waiting for an item') }); break; }
        case 'grant': go(`${nm(a[0])} picks ${seqs.size > 1 ? a[1] : 'the sequence'}, so start_item returns.`, { seqs: live(a[2], 'filling in an item'), stat: stat(a[0], `chose ${a[1]}`) }); break;
        case 'lock': go(`${nameSeq(a[2])} locks ${nm(a[0])}. Nobody else gets a turn now.`, { seqs: live(a[2], 'has the lock'), stat: stat(a[0], `locked by ${a[1]}`) }); break;
        case 'unlock': go(`${nameSeq(a[2])} gives the lock back.`, { seqs: live(a[2], 'running'), stat: stat(a[0], '') }); break;
        case 'send': go(`${nameSeq(a[3])}: finish_item. It hands over ${say(a[1])} and waits for it to be done.`, { seqs: live(a[3], 'waiting in finish_item'), stat: stat(a[0], 'holding an item'), toks: tok('send:' + a[0], a[0], say(a[1])) }); open.set(a[0] + ':seq', a[3]); break;
        case 'got': {
          const l = say(a[1]), d = drvOf(a[0]), c = open.get(a[0]) === a[1].id ? tries.get(a[0]) + 1 : 1; tries.set(a[0], c); open.set(a[0], a[1].id);
          go(c > 1 ? `${nm(d ?? a[0])} gets ${l} again. It’s the same item, for the ${c}${['th', 'st', 'nd', 'rd'][c % 100 > 10 && c % 100 < 14 ? 0 : c % 10] ?? 'th'} time.` : `${nm(d ?? a[0])} gets ${l}.`, { stat: stat(d, 'driving ' + l), toks: tok('send:' + a[0], d, l, c > 1) }, c > 1 ? 'odd' : ''); break;
        }
        case 'done': { open.set(a[0], null); const d = drvOf(a[0]); go(`${d ? nm(d) : 'Driver'}: item_done. In the sequence, finish_item returns.`, { stat: { ...stat(d, 'finished the item'), [a[0]]: '' }, seqs: live(open.get(a[0] + ':seq'), 'running'), toks: drop(x => x.key === 'send:' + a[0]) }); break; }
        case 'broadcast': { const o = T.owner(a[0]); if (!o || o.box) break; if (o.kind === 'predictor' || o.type.startsWith('uvm_reg_predictor')) { if (!T.wires.some(w => w[0] === o.path)) go(`${o.say} updates the register model.`); break; } const l = say(a[1]); mon = o.path; spread = 0; go(`${o.say} saw ${l} and tells everyone who listens.`, { stat: stat(o.path, 'saw ' + l), chip: '', toks: [...drop(x => x.key.startsWith('seen:' + mon)), { key: 'seen:' + mon, at: o.path, label: l, bad: false }] }); if (!T.wires.some(w => w[0] === o.path)) steps.at(-1).cap = `${o.say} saw ${l}, but nobody is listening.`; break; }
        case 'receive': { const o = T.owner(a[0]); if (!o) break; const s = score.get(o.path) ?? { n: 0, bad: 0 }; s.n++; score.set(o.path, s); const l = say(a[1]), key = 'seen:' + (mon ?? '') + (spread++ ? ':' + spread : ''); go(o.kind === 'scoreboard' ? `${o.say} gets ${l}.` : `${o.say} gets ${l} too.`.replace(spread < 2 ? ' too' : '\0', ''), { stat: stat(o.path, `${s.n} received${s.bad ? `, ${s.bad} wrong` : ''}`), toks: tok(key, o.path, l).filter(x => x.key === key || x.at !== o.path || !x.key.startsWith('seen:')) }); break; }
        case 'cover': go(`New ground covered: ${a[1].length} bin${a[1].length === 1 ? '' : 's'}. Coverage is now ${a[3].toFixed(1)}%.`); break;
        case 'reg': if (a[0] === 'write' || a[0] === 'read') go(`Register ${last(String(a[1]))}: ${a[0]} ${a[2] ?? ''}`); break;
        case 'report': {
          const o = T.owner(String(a[3]).split('@@')[0]); if (a[1] === 'RNTST') break; const bad = a[0] === 'UVM_ERROR' || a[0] === 'UVM_FATAL', who = o ? o.say : a[3] === 'reporter' ? 'UVM' : a[3];
          if (bad && o) { const s = score.get(o.path); if (s) s.bad++; go(`${a[0]}: ${a[2]}`, { stat: s ? stat(o.path, `${s.n} received, ${s.bad} wrong`) : st.stat, hot: o.path, toks: st.toks.map(x => x.at === o.path && x.key.startsWith('seen:') ? { ...x, bad: true } : x) }, 'bad'); }
          else go(bad ? `${a[0]}: ${a[2]}` : `${who} says: ${a[2]}`, { hot: o?.path ?? null }, bad ? 'bad' : a[0] === 'UVM_WARNING' ? 'odd' : ''); break;
        }
        case 'run_end': go(a[0] == 0 ? 'Nobody ever raised an objection, so UVM ended the run phase at once.' : 'Nobody objects any more, so UVM ends the run phase.', { toks: [], chip: '', hot: null, seqs: [] }, a[0] == 0 ? 'odd' : ''); break;
      }
    });
    while (k < takes.length && steps.length < MAX) take(takes[k++]);
    if (r.error) add(r.error.t, r.log.length, r.error.msg, {}, 'bad');
    return steps;
  };

  // Plain SystemVerilog, without UVM: one step per printed line. The time is already shown in front, so a text that repeats it loses it.
  FS.untimed = e => e.text.replace(new RegExp(`^\\s*@?${e.t}( ?ns)?:? +`), '');
  FS.lineSteps = r => { const l = r.log.map((e, i) => ({ t: e.t, n: i + 1, e: r.trace.length, cap: (r.log.at(-1).t ? FS.untimed(e) : e.text) || ' ', kind: e.sev === 'error' || e.sev === 'fatal' ? 'bad' : '', st: {} })); if (r.error && !r.error.build) l.push({ t: r.error.t, n: r.log.length, e: r.trace.length, cap: r.error.msg, kind: 'bad', st: {} }); return l.slice(0, MAX); };

  // The same idea for the FIFO: one step per clock edge, next to a model of what should be inside.
  FS.fifoSteps = (r, B) => {
    const P = B.clk.replace(/clk$/, ''), errs = FS.runErrors(r), steps = [], q = []; let e = 0, missed = 0, wrong = 0;
    for (const { t, v } of samples(r, B.clk)) {
      const g = x => num(v[P + x]); if (g('rst') !== 0) continue; let hit = 0; while (e < errs.length && errs[e].t <= t) { e++; hit++; }
      const push = g('push') === 1, pop = g('pop') === 1, din = g('din'), dout = g('dout'), bad = q.length > 0 && dout !== q[0]; if (bad) { wrong++; if (!hit) missed++; }
      const does = push && pop ? `Push ${din} and pop.` : push ? `Push ${din}.` : pop ? 'Pop.' : 'No push, no pop.';
      const cap = bad ? `dout shows ${dout}, but the oldest value is ${q[0]}. ${hit ? 'Your check caught it.' : 'Nobody noticed.'}` : hit ? `Your check reported an error, but ${q.length ? `dout shows ${dout}, as it should` : 'the FIFO is empty, so there is nothing to compare'}.` : `${q.length ? `dout shows ${dout}, as it should.` : 'The FIFO is empty.'} Next: ${does}`;
      if (steps.length < MAX) steps.push({ t, n: errs[e - 1] ? r.log.indexOf(errs[e - 1]) + 1 : 0, cap, kind: bad || hit ? 'bad' : '', st: { q: [...q], push, pop, din, dout, bad, hit, wrong, missed } });
      const canPush = push && q.length < 4; if (pop && q.length) q.shift(); if (canPush) q.push(din);
    }
    return steps;
  };
}
