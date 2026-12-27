// Turns a lesson plus the learner's code into simulator options. Used by the page and by the tests.
{
  const base = p => p.split('/').at(-1);
  // One lesson file holds the starting code and the answer. Between //[[ and //]], lines that begin with //| are what the
  // learner starts with, and the other lines are the answer.
  FS.split = text => {
    const start = [], sol = []; let on = false;
    for (const l of text.split('\n')) {
      if (/^\s*\/\/\[\[/.test(l)) { on = true; continue; } if (/^\s*\/\/\]\]/.test(l)) { on = false; continue; }
      if (!on) { start.push(l); sol.push(l); } else if (/^\s*\/\/\|/.test(l)) start.push(l.replace(/\/\/\| ?/, '')); else sol.push(l);
    }
    return { start: start.join('\n'), sol: sol.join('\n') };
  };
  FS.startOf = f => f.sol ? FS.FILES[f.src] : FS.split(FS.FILES[f.src]).start;
  FS.solOf = f => f.sol ? FS.FILES[f.sol] : FS.split(FS.FILES[f.src]).sol;
  const byName = l => new Map(l.map(p => [base(p), p]));
  // edits: {file name: text}. extra: {defines, seed, plus}
  FS.job = (lesson, edits = {}, extra = {}) => {
    const B = FS.BENCH[lesson.bench], own = new Map(lesson.files.map(f => [f.name, f])), text = p => edits[base(p)] ?? (own.has(base(p)) ? FS.startOf(own.get(base(p))) : FS.split(FS.FILES[p]).sol), inc = {}, files = [], used = new Set();
    if (B.uvm) { inc['uvm_macros.svh'] = FS.FILES['mini-uvm/uvm_macros.svh']; files.push({ name: 'uvm_pkg.sv', text: '`include "uvm_macros.svh"\n' + FS.FILES['mini-uvm/uvm_pkg.sv'] }); }
    for (const p of [...(B.includes ?? []), ...(lesson.includes ?? [])]) { inc[base(p)] = text(p); used.add(base(p)); }
    for (const p of lesson.compile ?? B.files) { files.push({ name: base(p), text: text(p) }); used.add(base(p)); }
    // A lesson file that isn't part of the bench is something its package includes, or, without UVM, a file of its own.
    for (const f of lesson.files) if (!used.has(f.name)) { const t = edits[f.name] ?? FS.startOf(f); if (B.uvm) inc[f.name] = t; else files.push({ name: f.name, text: t }); }
    if (B.uvm) inc['uvm_reg.svh'] = [...files.slice(1).map(f => f.text), ...Object.entries(inc).filter(([n]) => n !== 'uvm_macros.svh').map(e => e[1])].some(t => /uvm_reg/.test(t)) ? FS.FILES['mini-uvm/uvm_reg.svh'] : ''; // the register layer, only when it's used
    return { files, includes: inc, top: lesson.top ?? B.top, defines: { ...lesson.defines, ...extra.defines }, seed: extra.seed ?? 1, plus: { ...lesson.plus, ...extra.plus }, maxTime: 5e6 };
  };
  // Helpers for lesson checks. r is one finished run.
  FS.runErrors = r => r.log.filter(l => /^UVM_(ERROR|FATAL) (?!:)/.test(l.text) || l.sev === 'error' || l.sev === 'fatal');
  FS.has = (r, re) => r.log.some(l => re.test(l.text));                                                      // is there a log line like this?
  FS.lines = (r, re) => r.log.filter(l => re.test(l.text)).map(l => l.text);
  FS.reports = (r, id) => r.trace.filter(e => e.k === 'report' && (!id || e.a[1] === id)).map(e => ({ t: e.t, sev: e.a[0], id: e.a[1], msg: e.a[2], path: e.a[3] })); // UVM messages
  FS.sent = r => r.trace.filter(e => e.k === 'got').map(e => e.a[1].f);                                      // items the drivers received
  FS.seen = (r, re = /./) => r.trace.filter(e => e.k === 'broadcast' && re.test(e.a[0])).map(e => e.a[1].f); // items monitors broadcast
  FS.comps = r => new Map(r.trace.filter(e => e.k === 'component' && e.a[2] !== 'port').map(e => [e.a[0], { type: e.a[1], kind: e.a[2] }]));
  FS.wired = (r, from, to) => r.trace.some(e => e.k === 'connect' && from.test(e.a[0]) && to.test(e.a[1]));
  FS.cov = (r, name) => r.cover?.find(c => c.group === name || c.name === name) ?? null;
}
