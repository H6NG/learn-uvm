// Covergroups and clocking blocks.
{
  const { SimError, V, bad, INT, T, FCtx, Scope, look, didYouMean, X, constX, Compiler, newFrame, Ev, Parser, maker, tname } = FS;
  const { num, known, truthy, mk } = V, isInt = t => t.k === 'int', C = Compiler.prototype, P = Parser.prototype;

  // ---------------------------------------------------------------- reading them
  P.covergroup = function () {
    const pos = this.c.pos; this.i++; const name = this.id('a covergroup name'), g = { k: 'covergroup', name, args: [], sample: [], ev: null, opt: {}, items: [], pos };
    const args = () => { const r = []; let t = null, dir = 'input'; this.need('('); if (!this.is(')')) do { const p = this.c.pos; let d = null; for (const x of ['input', 'ref', 'const']) if (this.eat(x) && x !== 'const') d = x; if (d) dir = d; if (!(this.c.t === 'id' && (this.isAt(1, ',') || this.isAt(1, ')')))) t = this.type(true); r.push({ n: this.id('an argument name'), t, dims: this.dims(), dir, d: this.eat('=') ? this.expr() : null, pos: p }); } while (this.eat(',')); this.need(')'); return r; };
    if (this.is('(')) g.args = args();
    if (this.eat('with')) { this.need('function'); if (this.id() !== 'sample') this.err('Only "with function sample(...)" can go here.'); g.sample = args(); g.with = true; } else if (this.is('@')) g.ev = this.timing();
    this.need(';'); const isOpt = () => this.c.t === 'id' && /^(type_)?option$/.test(this.c.v) && this.isAt(1, '.');
    const opt = into => { const type = this.c.v === 'type_option'; this.i += 2; const n = this.id(); this.need('='); const e = this.expr(); this.need(';'); if (!type) into[n] = e; };
    while (!this.eat('endgroup')) {
      if (this.eat(';')) continue; if (this.c.t === 'eof') this.err(`The covergroup "${name}" never ends.`, pos, 'Add endgroup.'); if (isOpt()) { opt(g.opt); continue; }
      const p = this.c.pos; let label = null; if (this.c.t === 'id' && this.isAt(1, ':')) { label = this.id(); this.i++; }
      const cross = this.is('cross'); if (!cross && !this.is('coverpoint')) this.err(`I expected coverpoint, cross or option here, but found ${this.shown(this.c)}.`); this.i++;
      const it = { cross, name: label, opt: {}, bins: null, pos: p }; if (cross) { it.of = [this.id('a coverpoint name')]; while (this.eat(',')) it.of.push(this.id('a coverpoint name')); if (it.of.length < 2) this.err('A cross needs at least two coverpoints.', p); } else it.e = this.expr();
      it.iff = this.eat('iff') ? (this.need('('), (e => (this.need(')'), e))(this.expr())) : null;
      if (this.eat('{')) {
        it.bins = []; while (!this.eat('}')) {
          if (this.eat(';')) continue; if (isOpt()) { opt(it.opt); continue; } const bp = this.c.pos; if (this.is('wildcard')) throw new FS.Unsupported('Wildcard bins are valid SystemVerilog, but this simulator doesn\'t support them yet.', bp);
          const kind = this.c.v; if (!['bins', 'ignore_bins', 'illegal_bins'].includes(kind)) this.err(`I expected bins, ignore_bins or illegal_bins, but found ${this.shown(this.c)}.`); this.i++;
          const b = { kind, name: this.id('a name for the bin'), pos: bp }; if (!cross && this.eat('[')) { b.each = true; if (!this.is(']')) b.n = this.expr(); this.need(']'); } this.need('=');
          if (cross) b.sel = this.binsel(0); else if (this.eat('default')) b.def = true;
          else if (this.is('(')) { b.trans = []; do { this.need('('); const s = []; do { const set = [this.range()]; while (this.eat(',')) set.push(this.range()); let rep = null; if (this.eat('[')) { this.need('*'); rep = this.expr(); this.need(']'); } s.push({ set, rep }); } while (this.eat('=>') || (this.is('=') && this.isAt(1, '>') && (this.i += 2))); this.need(')'); b.trans.push(s); } while (this.eat(',')); }
          else { this.need('{', 'around the values'); b.set = this.list(() => this.range(), '}'); this.need('}'); if (this.is('with')) throw new FS.Unsupported('"with" filters on bins are valid SystemVerilog, but this simulator doesn\'t support them yet.', this.c.pos); }
          if (this.eat('iff')) { this.need('('); b.iff = this.expr(); this.need(')'); } this.need(';'); it.bins.push(b);
        }
      } else this.need(';');
      g.items.push(it);
    }
    this.label(name, 'endgroup'); return g;
  };
  P.binsel = function (lv) { // binsof(a) intersect {..} && !binsof(b.low) || (...)
    if (lv < 2) { let l = this.binsel(lv + 1); const op = lv ? '&&' : '||'; while (this.eat(op)) l = { op, a: l, b: this.binsel(lv + 1) }; return l; }
    if (this.eat('!')) return { op: '!', a: this.binsel(2) }; if (this.eat('(')) { const e = this.binsel(0); this.need(')'); return e; }
    const pos = this.c.pos; this.need('binsof'); this.need('('); const cp = this.id('a coverpoint name'), bin = this.eat('.') ? this.id('a bin name') : null; this.need(')'); let set = null; if (this.eat('intersect')) { this.need('{'); set = this.list(() => this.range(), '}'); this.need('}'); } return { op: 'of', cp, bin, set, pos };
  };
  P.clocking = function (def) {
    const pos = this.c.pos; this.need('clocking'); const name = this.id('a clocking block name'), ev = this.timing(), sigs = [], skew = { input: '1step', output: null }; this.need(';');
    const sk = () => { if (!this.eat('#')) return undefined; if (this.c.t === 'id' && this.c.v === '1step') { this.i++; return '1step'; } if (this.c.t === 'num' && this.c.v.v === 1 && this.la().t === 'id' && this.la().v === 'step') { this.i += 2; return '1step'; } if (this.c.v === '1step') { this.i++; return '1step'; } return this.prim(); };
    while (!this.eat('endclocking')) {
      if (this.eat(';')) continue; if (this.c.t === 'eof') this.err(`The clocking block "${name}" never ends.`, pos, 'Add endclocking.');
      const isDef = this.eat('default'), d = {}; for (const x of ['input', 'output', 'inout']) if (this.eat(x)) d[x] = sk() ?? null; if (!Object.keys(d).length) this.err(`I expected input or output here, but found ${this.shown(this.c)}.`);
      if (isDef) { if ('input' in d) skew.input = d.input ?? '1step'; if ('output' in d) skew.output = d.output; if (this.eat('output')) skew.output = sk() ?? null; this.need(';'); continue; }
      if (this.eat('output')) d.output = sk() ?? null; const io = 'inout' in d; do sigs.push({ n: this.id('a signal name'), i: 'input' in d || io ? d.input ?? skew.input : null, o: 'output' in d || io ? { d: d.output ?? skew.output } : null, pos: this.k[this.i - 1].pos, e: this.eat('=') ? this.expr() : null }); while (this.eat(',')); this.need(';');
    }
    this.label(name, 'endclocking'); return { k: 'clocking', name, ev, sigs, pos };
  };

  // ---------------------------------------------------------------- covergroups
  const TOP = Number.MAX_SAFE_INTEGER, inSet = (s, v) => s.some(([a, b]) => v >= a && v <= b);
  C.cgSet = function (l, sc, t) { // [{e} | {a, b}] to [[lo, hi]], clipped to what the variable can hold
    const lo = t.s ? -(2 ** (t.w - 1)) : 0, hi = t.w > 52 ? TOP : t.s ? 2 ** (t.w - 1) - 1 : 2 ** t.w - 1, one = (z, d) => z.k === 'dollar' ? d : this.constNum(z, sc);
    return l.map(r => r.e ? (v => [v, v])(this.constNum(r.e, sc)) : [one(r.a, lo), one(r.b, hi)]).map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => a <= b);
  };
  C.cgValues = function (set, pos) { const r = []; for (const [a, b] of set) { if (b - a + r.length > 4096) bad('This makes more than 4,096 bins.', pos, 'Group the values, for example bins b[8] = {[0:255]}.'); for (let v = a; v <= b; v++) r.push(v); } return r; };
  const optN = (c, o, n, d, sc) => o[n] ? c.constNum(o[n], sc) : d;
  C.cgComp = function (t) { // compile the covergroup once per class version
    if (t.c) return t.c; const g = t.g, F = new FCtx(null, t.cls, { task: false, name: g.name }), sc = new Scope(t.sc, 'func', F), save = this.reads; this.reads = null; // no signal tracking here
    const arg = a => { const ty = this.dimmed(this.type(a.t, t.sc), a.dims, t.sc), i = F.slot(); sc.put(a.n, { k: a.dir === 'ref' ? 'ref' : 'loc', F, i, t: ty, const: true, arg: true }, a.pos); return { n: a.n, t: ty, i, dir: a.dir, a }; };
    const c = t.c = { F, sc, args: g.args.map(arg), sample: g.sample.map(arg), items: [], by: new Map() }, least = optN(this, g.opt, 'at_least', 1, sc), amax = optN(this, g.opt, 'auto_bin_max', 64, sc);
    const point = (it, name, hidden) => {
      const x = this.ex(it.e, sc); if (!isInt(x.t)) bad(`A coverpoint needs a number or an enum, not ${tname(x.t)}.`, it.pos); const e = x.e, ty = x.t, bins = [], extra = [], user = it.bins?.filter(b => b.kind === 'bins') ?? [], nm = v => ty.enum ? ty.enum.names[ty.enum.vals.findIndex(q => num(q, ty.w, ty.s) === v)] ?? v : v;
      const drop = (it.bins ?? []).filter(b => b.kind !== 'bins' && b.set).flatMap(b => this.cgSet(b.set, sc, ty)), max = optN(this, it.opt, 'auto_bin_max', amax, sc);
      const add = (name, o, b) => bins.push({ name, iff: b?.iff ? this.test(b.iff, sc) : null, ...o }), trans = (b, into) => { const ss = b.trans.map(s => s.flatMap(q => Array(q.rep ? this.constNum(q.rep, sc) : 1).fill(this.cgSet(q.set, sc, ty)))); const txt = s => s.map(q => q.map(([a, z]) => a === z ? nm(a) : `${nm(a)}:${nm(z)}`).join(',')).join('=>'); if (b.each) for (const s of ss.flatMap(s => s.reduce((l, q) => { const one = q.flatMap(([a, z]) => { const r = []; for (let v = a; v <= z && r.length < 256; v++) r.push([[v, v]]); return r; }), r = l.flatMap(p => one.map(o => [...p, o])); if (r.length > 4096) throw new FS.Unsupported('That is more than 4096 transition bins, too many for this simulator.', b.pos); return r; }, [[]]))) into(`${b.name}[${txt(s)}]`, [s]); else into(b.name, ss); };
      for (const b of it.bins ?? []) {
        if (b.kind !== 'bins') { const o = { name: b.name, bad: b.kind === 'illegal_bins', iff: b.iff ? this.test(b.iff, sc) : null, pos: b.pos }; if (b.trans) trans(b, (n, s) => extra.push({ ...o, seq: s })); else if (b.set) extra.push({ ...o, set: this.cgSet(b.set, sc, ty) }); else if (b.def) extra.push({ ...o, def: true }); continue; }
        if (b.def) { extra.push({ name: b.name, def: true, count: true }); continue; } if (b.trans) { trans(b, (n, s) => add(n, { seq: s }, b)); continue; }
        const set = this.cgSet(b.set, sc, ty); if (!b.each) { const vs = set.reduce((n, [a, z]) => n + z - a + 1, 0) < 4097 ? this.cgValues(set, b.pos).filter(v => !inSet(drop, v)) : [1]; if (vs.length) add(b.name, { set }, b); continue; }
        const vs = this.cgValues(set, b.pos).filter(v => !inSet(drop, v)), n = b.n ? Math.min(this.constNum(b.n, sc), vs.length) : 0;
        if (!b.n) { for (const v of new Set(vs)) add(`${b.name}[${nm(v)}]`, { set: [[v, v]] }, b); continue; } const per = Math.floor(vs.length / n);
        for (let i = 0; i < n; i++) { const q = vs.slice(i * per, i === n - 1 ? undefined : (i + 1) * per); add(`${b.name}[${i}]`, { set: q.map(v => [v, v]), txt: q.length > 1 ? `${q[0]}..${q.at(-1)}` : String(q[0]) }, b); }
      }
      if (!user.length) {
        if (ty.enum) for (const q of ty.enum.vals) { const v = num(q, ty.w, ty.s); if (!inSet(drop, v)) add(`auto[${nm(v)}]`, { set: [[v, v]] }); }
        else { const lo = ty.s ? -(2 ** (ty.w - 1)) : 0, tot = 2 ** Math.min(ty.w, 52), n = Math.min(tot, max), per = Math.floor(tot / n); for (let i = 0; i < n; i++) { const a = lo + i * per, z = i === n - 1 ? lo + tot - 1 : a + per - 1; if (a === z && inSet(drop, a)) continue; add(a === z ? `auto[${a}]` : `auto[${a}:${z}]`, { set: [[a, z]] }); } }
      }
      const len = Math.max(0, ...[...bins, ...extra].flatMap(b => (b.seq ?? []).map(s => s.length)));
      return { name, hidden, bins, extra, drop, len, least: optN(this, it.opt, 'at_least', least, sc), weight: optN(this, it.opt, 'weight', 1, sc), iff: it.iff ? this.test(it.iff, sc) : null, val: fr => { const v = e(fr); return known(v) ? num(v, ty.w, ty.s) : null; }, nm, ty, pos: it.pos };
    };
    g.items.forEach((it, k) => {
      if (!it.cross) { const p = point(it, it.name ?? (it.e.k === 'id' ? it.e.n : it.e.k === 'mem' ? it.e.n : `coverpoint_${k}`)); if (c.by.has(p.name)) bad(`Two coverpoints are called "${p.name}".`, it.pos, 'Give each one a label, such as  op_cp: coverpoint op;'); c.by.set(p.name, p); c.items.push(p); return; }
      const ps = it.of.map(n => { const p = c.by.get(n); if (p) { if (p.cross) bad('A cross can\'t contain another cross.', it.pos); return p; } const q = point({ e: { k: 'id', n, pos: it.pos }, opt: {}, pos: it.pos }, n, true); c.items.push(q); return q; });
      const total = ps.reduce((n, p) => n * p.bins.length, 1); if (total > 20000) bad(`This cross would have ${total.toLocaleString('en')} bins.`, it.pos, 'Give the coverpoints fewer, wider bins.');
      const sel = s => { // a cross bin selector as f(indexes) => boolean
        if (s.op === '!') { const f = sel(s.a); return i => !f(i); } if (s.op !== 'of') { const f = sel(s.a), h = sel(s.b); return s.op === '&&' ? i => f(i) && h(i) : i => f(i) || h(i); }
        const k = it.of.indexOf(s.cp); if (k < 0) bad(`"${s.cp}" isn't part of this cross.`, s.pos, `It crosses ${it.of.join(' and ')}.`); const p = ps[k], set = s.set && this.cgSet(s.set, sc, p.ty);
        if (s.bin && !p.bins.some(b => b.name === s.bin || b.name.startsWith(s.bin + '['))) bad(`${s.cp} has no bin called "${s.bin}".`, s.pos, `Its bins: ${p.bins.slice(0, 8).map(b => b.name).join(', ')}`); const ok = p.bins.map(b => (!s.bin || b.name === s.bin || b.name.startsWith(s.bin + '[')) && (!set || (b.set ?? []).some(([a, z]) => set.some(([u, v]) => a <= v && z >= u)))); return i => ok[i[k]];
      };
      const named = (it.bins ?? []).filter(b => b.kind === 'bins').map(b => ({ name: b.name, f: sel(b.sel) })), out = (it.bins ?? []).filter(b => b.kind === 'ignore_bins').map(b => sel(b.sel)), ill = (it.bins ?? []).filter(b => b.kind === 'illegal_bins').map(b => ({ name: b.name, f: sel(b.sel), pos: b.pos }));
      const bins = named.map(b => ({ name: b.name })), map = new Map(); for (let n = 0; n < total; n++) { let q = n; const i = ps.map(() => 0); for (let k = ps.length - 1; k >= 0; k--) { i[k] = q % ps[k].bins.length; q = Math.floor(q / ps[k].bins.length); } const bd = ill.find(b => b.f(i)); if (bd) { map.set(i.join(), { bad: bd }); continue; } if (out.some(f => f(i))) continue; const hit = named.map((b, j) => b.f(i) ? j : -1).filter(j => j >= 0); if (hit.length) map.set(i.join(), hit); else { map.set(i.join(), [bins.length]); bins.push({ name: `<${i.map((j, k) => ps[k].bins[j].name).join(',')}>`, at: i }); } }
      const x = { cross: true, name: it.name ?? it.of.join('_x_'), ps, bins, map, least: optN(this, it.opt, 'at_least', least, sc), weight: optN(this, it.opt, 'weight', 1, sc), iff: it.iff ? this.test(it.iff, sc) : null, pos: it.pos }; if (c.by.has(x.name)) bad(`Two parts of this covergroup are called "${x.name}".`, it.pos); c.by.set(x.name, x); c.items.push(x);
    });
    c.ev = g.ev ? this.timed(g.ev, sc) : null; this.reads = save; return c;
  };
  C.newCg = function (t, args, sc, pos) {
    const c = this.cgComp(t), g = t.g, K = this.K, bind = this.cgBind(c.args, args, sc, pos, `The covergroup ${g.name}`);
    return new X(t, fr => {
      const f = newFrame(c.F.n, null, fr.self); bind(fr, f); const o = { t, c, fr: f, id: (this.cgs ??= []).length, on: true, name: g.name, n: 0, items: c.items.map(p => ({ p, hits: new Array(p.bins.length).fill(0), hist: [], ex: new Map() })) }; this.cgs.push(o);
      const own = fr.self && t.cls ? [t.cls.name, fr.self.id] : [null, 0]; this.xray('covergroup', [o.id, g.name, own[0], c.items.filter(p => !p.hidden).map(p => ({ n: p.name, x: p.cross ? p.ps.map(q => q.name) : null, least: p.least, bins: p.bins.map(b => b.txt ? `${b.name} ${b.txt}` : b.name), at: p.cross ? p.bins.map(b => b.at ?? null) : null, dims: p.cross ? p.ps.map(q => q.bins.map(b => b.name)) : null }))]);
      if (c.ev) K.spawn((function* (me) { for (;;) { K.tick(pos); yield* c.ev(f); me.cgSample(o); } })(this)); return o;
    });
  };
  C.cgBind = function (formals, args, sc, pos, label) {
    if (args.length > formals.length) bad(`${label} takes ${formals.length} argument${formals.length === 1 ? '' : 's'}, but this gives it ${args.length}.`, pos);
    const l = formals.map((p, k) => { const a = args.find(a => a.n === p.n) ?? (args[k] && !args[k].n ? args[k] : null), e = a?.e ?? p.a.d; if (!e) bad(`${label} is missing its argument "${p.n}".`, pos); const x = this.ex(e, sc, p.t); if (p.dir === 'ref') { if (!x.L) bad(`The ref argument "${p.n}" needs a variable.`, pos); return (fr, f) => { f.s[p.i] = x.L.bind(fr); }; } const v = this.conv(x, p.t, pos); return (fr, f) => { f.s[p.i] = v(fr); }; });
    return (fr, f) => { for (const b of l) b(fr, f); };
  };
  C.cgSample = function (o) {
    if (!o.on) return; o.n++; const fr = o.fr, now = [], hits = new Map();
    const hit = (it, k, i) => { if (++it.hits[i] === it.p.least && !it.p.hidden) now.push([k, i]); }; let vis = -1;
    for (const it of o.items) {
      const p = it.p; if (!p.hidden) vis++; if (p.iff && !p.iff(fr)) continue;
      if (p.cross) { let cs = [[]]; for (const q of p.ps) { const h = hits.get(q); cs = h ? cs.flatMap(c => h.map(i => [...c, i])) : []; } for (const c of cs) { const h = p.map.get(c.join()); if (!h) continue; if (h.bad) this.sev('error', `Illegal bin "${h.bad.name}" of ${p.name} was hit.`, p.pos); else for (const i of h) hit(it, vis, i); } continue; }
      const v = p.val(fr); if (v === null) { it.hist = []; continue; } if (p.len) { it.hist.push(v); if (it.hist.length > p.len) it.hist.shift(); }
      const seq = b => b.seq.some(s => s.length <= it.hist.length && s.every((q, i) => inSet(q, it.hist[it.hist.length - s.length + i]))), m = b => (b.seq ? seq(b) : inSet(b.set, v)) && (!b.iff || b.iff(fr));
      const x = p.extra.filter(b => !b.def && m(b)), ill = x.find(b => b.bad); if (ill) this.sev('error', `Illegal bin "${ill.name}" of ${p.name} was hit, with the value ${p.nm(v)}.`, ill.pos); if (x.some(b => !b.seq)) continue;
      const h = []; p.bins.forEach((b, i) => { if (m(b)) { h.push(i); hit(it, vis, i); } }); if (!h.length) for (const b of p.extra) if (b.def) { if (b.bad) this.sev('error', `Illegal bin "${b.name}" of ${p.name} was hit, with the value ${p.nm(v)}.`, b.pos); }
      hits.set(p, h);
    }
    if (now.length) this.xray('cover', [o.id, now, o.n, this.cgCov(o)]);
  };
  const itemCov = it => it.p.bins.length ? 100 * it.hits.filter(h => h >= it.p.least).length / it.p.bins.length : null;
  C.cgCov = function (o) { let s = 0, w = 0; for (const it of o.items) { if (it.p.hidden) continue; const c = itemCov(it); if (c === null) continue; s += c * it.p.weight; w += it.p.weight; } return w ? s / w : 100; };
  C.cgMember = function (x, n, args, sc, pos) {
    const t = x.t, c = this.cgComp(t), e = x.e, nul = o => { if (!o) throw new SimError(`Null covergroup: "${t.g.name}" was never created.`, pos, `Create it in the constructor: ${t.g.name} = new();`); return o; };
    if (n === 'sample') { const b = this.cgBind(c.sample, args ?? [], sc, pos, `${t.g.name}.sample`); return new X(T.void, fr => { const o = nul(e(fr)); b(fr, o.fr); this.cgSample(o); }); }
    if (n === 'get_inst_coverage') return new X(T.real, fr => this.cgCov(nul(e(fr)))); if (n === 'get_coverage') return new X(T.real, fr => { nul(e(fr)); const l = this.cgs.filter(o => o.t === t); return l.reduce((s, o) => s + this.cgCov(o), 0) / l.length; });
    if (n === 'start' || n === 'stop') return new X(T.void, fr => { nul(e(fr)).on = n === 'start'; }); if (n === 'set_inst_name') { const v = this.ex(args[0].e, sc).e; return new X(T.void, fr => { nul(e(fr)).name = v(fr); }); }
    const p = c.by.get(n); if (p) return new X({ k: 'cgp', p }, fr => nul(e(fr)).items.find(i => i.p === p)); bad(`The covergroup ${t.g.name} has nothing called "${n}".`, pos, didYouMean({ m: new Map([...c.by, ['sample'], ['get_coverage'], ['get_inst_coverage']]), up: null }, n));
  };

  // The final picture, for checks and views.
  C.coverage = function () { return (this.cgs ?? []).map(o => ({ id: o.id, name: o.name, group: o.t.g.name, samples: o.n, pct: this.cgCov(o), items: o.items.filter(i => !i.p.hidden).map(i => ({ name: i.p.name, cross: !!i.p.cross, pct: itemCov(i) ?? 100, bins: i.p.bins.map((b, k) => [b.name, i.hits[k]]), least: i.p.least })) })); };

  // ---------------------------------------------------------------- clocking blocks
  C.clkBuild = function (d, sc) { // one live clocking block: samples inputs at the edge, and drives outputs just after it
    const K = this.K, cb = { d, ev: new Ev(), v: new Map(), wait: [] }, ins = d.sigs.filter(s => s.i !== null).map(s => { const x = sc.m.get(s.n); if (x?.k !== 'sig') bad(`There is no signal called "${s.n}" here.`, s.pos, didYouMean(sc, s.n)); x.sig.hist ??= [[-1, x.sig.v]]; cb.v.set(s.n, maker(x.t)()); return [s.n, x.sig, s.i === '1step' ? 0 : this.constNum(s.i, sc)]; });
    if (d.ev.k !== 'events') bad('A clocking block needs a clock edge, such as @(posedge clk).', d.pos); const w = this.timed(d.ev, sc);
    this.starts.unshift(() => K.spawn((function* () { const fr = newFrame(0, null, null); for (;;) { K.tick(d.pos); yield* w(fr); for (const [n, s, k] of ins) { const t = k ? K.now - k : K.now - 1; let v = s.hist[0][1]; for (const h of s.hist) if (h[0] <= t) v = h[1]; cb.v.set(n, v); } K.obs.push(() => { K.trigger(cb.ev); const l = cb.wait; cb.wait = []; for (const f of l) f(); }); } // it wakes others only after the registers have changed
      })()));
    return cb;
  };
  C.clkMember = function (x, n, pos) {
    const d = x.t.d, s = d.sigs.find(s => s.n === n), K = this.K, e = x.e; if (!s) bad(`The clocking block ${d.name} has nothing called "${n}".`, pos, `It has: ${d.sigs.map(s => s.n).join(', ')}`); const t = x.t.sc.m.get(n).t, skew = s.o?.d ? this.constNum(s.o.d, x.t.sc) : 0;
    const y = new X(t, s.i === null ? () => { throw new SimError(`"${n}" is an output of ${d.name}, so it can't be read through it.`, pos, 'Read the signal itself instead.'); } : fr => e(fr).v.get(n));
    if (s.i !== null && !s.o) { y.ro = 'input'; return y; }
    const drive = (cb, v) => { // driven twice in one time step: only the last value reaches the wire
      const m = (cb.due ??= new Map()), old = m.get(n); if (old && old.at === K.now + skew) { old.v = v; return; } const me = { at: K.now + skew, v }, g = cb.sig(n), go = () => { if (m.get(n) === me) m.delete(n); K.set(g, me.v); }; m.set(n, me);
      if (skew > 0) K.spawn((function* () { yield K.delay(skew); go(); })()); else K.obs.push(go);
    };
    y.clk = true; y.root = fr => e(fr).sig(n); y.L = { set: () => { throw new SimError('A clocking block signal needs <=, not =.', pos); }, bind: fr => { const cb = e(fr); return { g: () => cb.sig(n).v, s: v => { if (cb.ev.at === K.now) drive(cb, v); else cb.wait.push(() => drive(cb, v)); } }; } }; return y;
  };
}
