// Turns the syntax tree into closures. Expressions become f(frame) => value.
// Statements become {b, f}: f(frame) runs it, and when b is set f is a generator that may wait.
// A frame is {s: local slots, up: enclosing frame, self: "this", root: the frame that holds the return value}.
{
  const { SimError, Unsupported, V, bad, INT, T, Obj, FCtx, Scope, look, didYouMean, tkey, tname, isA, maker, cloner, sameValue, Signal, Ev } = FS;
  const { big, mk, allX, known, sgn, num, truthy, resize, two } = V;
  const BRK = 1, CONT = 2, RET = 3;
  const isInt = t => t.k === 'int', isArr = t => t.k === 'queue' || t.k === 'dyn' || t.k === 'arr';
  const an = s => /^[aeiou]/i.test(s) ? 'an ' + s : 'a ' + s;
  const frame = (n, up, self) => { const f = { s: new Array(n), up, self, ret: undefined, root: null }; f.root = f; return f; };
  const sub = (n, up) => ({ s: new Array(n), up, self: up.self, ret: undefined, root: up.root });
  const NULLHINT = 'This handle doesn\'t point at an object. Was it created with new() or type_id::create()?';

  class X { // a compiled expression
    constructor(t, e, o) { this.t = t; this._e = e; this.ctx = null; if (o) Object.assign(this, o); }
    get e() { return this._e ??= this.ctx(this.t.w, this.t.s); }
    int(w, s) { if (this.ctx) return this.ctx(w, s); const r = resize(this.t.w, w, s && this.t.s), e = this.e; return r ? fr => r(e(fr)) : e; }
  }
  const constX = (t, v) => new X(t, () => v, { c: v });

  let uid = 0;
  class Compiler {
    constructor(K, opt = {}) {
      this.K = K; this.unit = new Scope(null, 'unit'); this.unit.F = null; this.pkgs = new Map(); this.mods = new Map(); this.specs = []; this.funcs = []; this.inits = []; this.starts = [];
      this.rng = new FS.Rng(opt.seed ?? 1); this.out = opt.out ?? (() => {}); this.xray = opt.xray ?? (() => {}); this.plus = opt.plus ?? {}; this.reads = null; this.dollar = []; this.objs = 0; this.live = false; this.warns = []; this.sigs = [];
      this.note = opt.note ?? (() => {});
    }
    warnOnce(a, msg, pos) { if (!a.$told) { a.$told = true; this.warnRun(msg, pos); } }
    warnRun(msg, pos) { this.note('warning', msg, pos); }

    // ---------- declarations
    load(items) {
      for (const d of items) {
        if (d.k === 'package') { const sc = new Scope(null, 'pkg'); sc.F = null; sc.name = d.name; if (this.pkgs.has(d.name)) bad(`The package "${d.name}" is declared twice.`, d.pos); this.pkgs.set(d.name, sc); for (const i of d.items) this.declare(i, sc); }
        else if (d.k === 'module') { if (this.mods.has(d.name)) bad(`The ${d.kind} "${d.name}" is declared twice.`, d.pos); this.mods.set(d.name, d); }
        else this.declare(d, this.unit);
      }
    }
    declare(d, sc) {
      switch (d.k) {
        case 'import': { const p = this.pkgs.get(d.pkg); if (!p) bad(`There is no package called "${d.pkg}".`, d.pos); (sc.imports ??= []).push([p, d.n]); return; }
        case 'typedef': if (d.t.k === 'enum') { this.enumType(d.t, sc, d.name); } sc.put(d.name, { k: 'typedef', ast: d.t, sc, name: d.name, t: d.t.k === 'enum' ? d.t.$t : null, pos: d.pos }, d.pos); return;
        case 'covergroup': sc.put(d.name, { k: 'typedef', ast: { k: 'cgref', g: d }, sc, name: d.name, t: null, pos: d.pos }, d.pos); return;
        case 'fwd': if (!sc.m.has(d.name)) sc.m.set(d.name, { k: 'fwd', fwd: true }); return;
        case 'class': sc.put(d.name, { k: 'class', def: d, sc, specs: new Map() }, d.pos); return;
        case 'func': {
          if (d.cls) { const c = sc.m.get(d.cls); if (c?.k !== 'class') bad(`There is no class called "${d.cls}" here.`, d.pos); const p = c.def.items.find(i => i.k === 'func' && i.name === d.name && i.m.extern); if (!p) bad(`"${d.cls}" has no extern declaration for "${d.name}".`, d.pos); p.body = d.body; p.args = d.args; p.end = d.end; return; }
          this.func(d, sc, null); return;
        }
        case 'param': { const t = d.type ? null : d.t ? this.type(d.t, sc) : null; if (d.type) sc.put(d.name, { k: 'type', t: this.type(d.d, sc) }, d.pos); else { const x = this.ex(d.d, sc, t), tt = t ?? x.t; sc.put(d.name, { k: 'param', t: tt, v: this.conv(x, tt, d.pos)(null) }, d.pos); } return; }
        case 'var': { const t = this.dimmed(this.type(d.t, sc), d.dims, sc), s = this.signal(d.name, t, sc); sc.put(d.name, { k: 'sig', sig: s, t, const: d.const }, d.pos); if (d.init) this.inits.push(() => { const f = this.init(d, t, sc); s.v = f(null); }); return; }
        default: bad('This declaration doesn\'t belong here.', d.pos);
      }
    }
    init(d, t, sc) { return this.conv(this.ex(d.init, sc, t), t, d.pos); }
    signal(name, t, sc) { const s = new Signal(name, t, maker(t)()); s.path = sc.path ? sc.path + '.' + name : name; s.tr = null; this.sigs.push(s); return s; }
    func(d, sc, cls) {
      const f = { d, name: d.name, sc, cls, task: d.task, stat: !!d.m.static, virt: !!(d.m.virtual || d.m.pure), sig: null, run: null };
      f.run = fr => { this.body(f); return f.run(fr); };
      sc.put(d.name, { k: 'func', f }, d.pos); this.funcs.push(f); return f;
    }

    // ---------- types
    type(a, sc) {
      switch (a.k) {
        case 'int': { let t = INT(a.w, a.s, a.f); return a.dims.length ? this.packed(INT(1, a.s, a.f), a.dims, sc, a.s) : t; }
        case 'string': return T.str; case 'real': return T.real; case 'void': return T.void; case 'event': return T.event; case 'chandle': return T.null;
        case 'enum': return a.$t && a.$sc === sc ? a.$t : this.enumType(a, sc, null);
        case 'struct': return this.structType(a, sc);
        case 'dims': return this.dimmed(this.type(a.t, sc), a.dims, sc);
        case 'typeof': return a.e.k === 'typeexpr' ? this.type(a.e.t, sc) : this.ex(a.e, sc).t;
        case 'typeexpr': return this.type(a.t, sc);
        case 'cgref': return { k: 'cg', g: a.g, sc, cls: a.cls ?? null };
        case 'vif': { const d = this.mods.get(a.n); if (!d || d.kind !== 'interface') bad(`There is no interface called "${a.n}".`, a.pos); return { k: 'vif', i: d, mp: a.mp }; }
        case 'name': {
          const p = a.path[0];
          if (a.path.length === 1 && !look(sc, p.n)) {
            if (p.n === 'mailbox') return { k: 'mailbox', e: p.args?.length ? this.type(p.args[0].e.k === 'typeexpr' ? p.args[0].e.t : { k: 'name', path: [{ n: p.args[0].e.n, pos: p.pos }], pos: p.pos }, sc) : null };
            if (p.n === 'semaphore' || p.n === 'process') return { k: p.n };
          }
          const s = this.resolve(a.path, sc), t = this.asType(s, a.pos, a.path.at(-1).n);
          return a.dims?.length ? this.packed(t, a.dims, sc, t.s) : t;
        }
      }
      bad('I don\'t understand this type.', a.pos);
    }
    asType(s, pos, n) {
      if (s.k === 'typedef') return s.t ??= this.named(this.type(s.ast, s.sc), s);
      if (s.k === 'type') return s.t; if (s.k === 'spec') return { k: 'class', c: s.spec }; if (s.k === 'class') return { k: 'class', c: this.spec(s, null, null, pos) };
      if (s.k === 'fwd') bad(`"${n}" was announced with typedef, but never written.`, pos);
      bad(`"${n}" isn't a type.`, pos);
    }
    named(t, s) { if (t.struct && !t.struct.name) t.struct.name = s.name; if (t.k === 'ustruct' && !t.name) t.name = s.name; return t; }
    range(d, sc) { if (d.n) { const n = this.constNum(d.n, sc); return [n - 1, 0]; } if (d.dyn || d.q || d.key) bad('This size must be a fixed range, such as [7:0].', d.pos); return [this.constNum(d.a, sc), this.constNum(d.b, sc)]; }
    packed(t, dims, sc, s) { if (!isInt(t)) bad('Only bit-like types can have a range in front of the name.', dims[0].pos); for (let i = dims.length - 1; i >= 0; i--) { const [m, l] = this.range(dims[i], sc), n = Math.abs(m - l) + 1; if (!(n > 0 && n < 65536)) bad('This range isn\'t a sensible size.', dims[i].pos); t = INT(n * t.w, i === 0 && s, t.f, { el: t, dim: [m, l] }); } return t; }
    dimmed(t, dims, sc) {
      for (let i = dims.length - 1; i >= 0; i--) {
        const d = dims[i];
        if (d.q) t = { k: 'queue', e: t, max: d.max ? this.constNum(d.max, sc) + 1 : 0 }; else if (d.dyn) t = { k: 'dyn', e: t }; else if (d.key) t = { k: 'assoc', e: t, key: this.type(d.key, sc) };
        else if (d.n && (d.n.k === 'id' || d.n.k === 'scope') && this.maybeType(d.n, sc)) t = { k: 'assoc', e: t, key: this.maybeType(d.n, sc) };
        else { const [a, b] = d.n ? [0, this.constNum(d.n, sc) - 1] : this.range(d, sc); t = { k: 'arr', e: t, n: Math.abs(a - b) + 1, lo: Math.min(a, b), down: a > b }; }
      }
      return t;
    }
    maybeType(e, sc) { if (e.k === 'typeexpr') return this.type(e.t, sc); if (e.k !== 'id' && e.k !== 'scope') return null; const path = e.k === 'id' ? [{ n: e.n, pos: e.pos }] : e.path; if (path.length === 1 && !look(sc, path[0].n)) return ['process', 'mailbox', 'semaphore'].includes(path[0].n) ? this.type({ k: 'name', path, pos: e.pos }, sc) : null; let s; try { s = this.resolve(path, sc); } catch { return null; } return ['typedef', 'type', 'spec', 'class'].includes(s.k) ? this.asType(s, e.pos, path.at(-1).n) : null; }
    enumType(a, sc, name) {
      const base = a.base ? this.type(a.base, sc) : INT(32, true), en = { id: ++uid, name, names: [], vals: [] }, t = INT(base.w, base.s, base.f, { enum: en }); let next = 0n;
      for (const m of a.m) {
        if (m.v) { const x = this.ex(m.v, sc); next = big(this.conv(x, base, m.pos)(null)); }
        const cnt = m.cnt ? this.constNum(m.cnt, sc) : 0;
        for (let i = 0; i < (cnt || 1); i++) { const v = mk(base.w, next), n = cnt ? m.n + i : m.n; if (en.vals.includes(v)) bad(`"${n}" has the same value as "${en.names[en.vals.indexOf(v)]}".`, m.pos); en.names.push(n); en.vals.push(v); sc.put(n, { k: 'param', t, v }, m.pos); next++; }
      }
      a.$t = t; a.$sc = sc; return a.dims?.length ? this.packed(t, a.dims, sc, false) : t;
    }
    structType(a, sc) {
      if (a.$t && a.$sc === sc) return a.$t;
      const f = a.f.map(x => ({ n: x.n, t: this.dimmed(this.type(x.t, sc), x.dims, sc) })); let t;
      if (a.packed) { let lo = 0; for (let i = f.length - 1; i >= 0; i--) { if (!isInt(f[i].t)) bad(`"${f[i].n}" can't go in a packed struct.`, a.pos); f[i].lo = lo; lo += f[i].t.w; } t = INT(lo, a.s, f.some(x => x.t.f), { struct: { id: ++uid, f } }); }
      else t = { k: 'ustruct', id: ++uid, f };
      a.$t = t; a.$sc = sc; return t;
    }
    // a::b#(...)::c to a symbol
    resolve(path, sc) {
      let s = null, first = true;
      for (const p of path) {
        if (first) {
          const r = look(sc, p.n);
          if (!r) { if (path.length > 1 && this.pkgs.has(p.n)) { s = { k: 'pkg', sc: this.pkgs.get(p.n) }; first = false; continue; } if (p.n === '$unit') { s = { k: 'pkg', sc: this.unit }; first = false; continue; } if (this.mods.get(p.n)?.kind === 'interface') bad(`"${p.n}" is an interface, and a variable can only hold a handle to one.`, p.pos, `Write: virtual ${p.n}`); bad(`I don't know what "${p.n}" is.`, p.pos, didYouMean(sc, p.n, path.length === 1 ? 'Check the spelling, and that it is declared above this line.' : undefined)); }
          s = r.s; first = false;
        } else if (s.k === 'pkg') { const m = s.sc.m.get(p.n); if (!m) bad(`The package has nothing called "${p.n}".`, p.pos, didYouMean(s.sc, p.n)); s = m; }
        else {
          const t = this.asType(s, p.pos, p.n); if (t.k !== 'class') bad(`:: only works on a class or a package, and this is ${an(tname(t))}.`, p.pos);
          this.lay(t.c); const csc = new Scope(null, 'class'); csc.m = t.c.sc.m; csc.spec = t.c; const r = look(csc, p.n);
          if (!r) bad(`The class "${t.c.name}" has nothing called "${p.n}".`, p.pos, p.n === 'type_id' ? 'Register the class with `uvm_object_utils or `uvm_component_utils.' : didYouMean(csc, p.n)); s = r.s;
        }
        if (p.args) { if (s.k !== 'class') { if (s.k === 'spec') s = s.sym; else bad(`"${p.n}" doesn't take parameters.`, p.pos); } s = { k: 'spec', spec: this.spec(s, p.args, sc, p.pos), sym: s }; }
      }
      return s;
    }

    // ---------- classes
    spec(sym, args, sc, pos) { // one version of a class for one set of parameters
      const d = sym.def, vals = [], psc = new Scope(sym.sc, 'params'); // a default may use an earlier parameter
      d.params.forEach((p, i) => {
        const g = args?.find(a => a.n === p.name) ?? (args && !args[i]?.n ? args[i] : null);
        if (p.type) { const a = g?.e ? this.maybeType(g.e, sc) : p.d ? this.type(p.d, psc) : null; if (!a) bad(g ? `The parameter ${p.name} of "${d.name}" needs a type.` : `"${d.name}" needs a value for the parameter ${p.name}.`, pos, `Write ${d.name}#(your_type).`); vals.push({ k: 'type', t: a, noinherit: true }); }
        else { const t = p.t ? this.type(p.t, psc) : null; if (!g?.e && !p.d) bad(`"${d.name}" needs a value for the parameter ${p.name}.`, pos); const x = g?.e ? this.ex(g.e, sc, t) : this.ex(p.d, psc, t), tt = t ?? x.t; vals.push({ k: 'param', t: tt, v: this.conv(x, tt, pos)(null), noinherit: true }); }
        psc.m.set(p.name, vals.at(-1));
      });
      if (args && args.length > d.params.length) bad(`"${d.name}" takes ${d.params.length} parameter${d.params.length === 1 ? '' : 's'}, but got ${args.length}.`, pos);
      const key = vals.map(v => v.k === 'type' ? tkey(v.t) : typeof v.v === 'object' && v.v ? 'x' : typeof v.v + v.v).join('|');
      let s = sym.specs.get(key); if (s) return s;
      s = { id: ++uid, def: d, name: d.name, sc: new Scope(sym.sc, 'class'), base: null, props: [], own: new Map(), cons: [], state: 0, vm: new Map(), pos: d.pos, key };
      s.sc.spec = s; d.params.forEach((p, i) => s.sc.m.set(p.name, vals[i])); s.sc.m.set(d.name, { k: 'spec', spec: s, sym, noinherit: true });
      sym.specs.set(key, s); this.specs.push(s); return s;
    }
    lay(s) { // fill in the members
      if (s.state) { if (s.state === 1) bad(`"${s.name}" extends itself.`, s.pos); return s; }
      s.state = 1; const d = s.def;
      if (d.base) { const t = this.type(d.base, s.sc); if (t.k !== 'class') bad(`"${s.name}" can only extend a class.`, d.base.pos); s.base = this.lay(t.c); }
      s.n0 = s.base ? s.base.np : 0; s.np = s.n0; s.state = 2; const later = [];
      for (const i of d.items) {
        if (i.k === 'var') { if (!i.stat) { const p = { k: 'prop', n: i.name, i: s.np++, d: i, spec: s, prot: i.prot, rand: i.rand, const: i.const }; s.props.push(p); s.sc.put(i.name, p, i.pos); } else { const b = { k: 'box', d: i, spec: s, v: undefined, prot: i.prot, const: i.const }; s.sc.put(i.name, b, i.pos); later.push(b); } }
        else if (i.k === 'covergroup') { const p = { k: 'prop', n: i.name, i: s.np++, d: { t: { k: 'cgref', g: i, cls: s }, dims: [], pos: i.pos }, spec: s }; s.props.push(p); s.sc.put(i.name, p, i.pos); }
        else if (i.k === 'func') { const f = this.func(i, s.sc, s); s.own.set(i.name, f); if (i.m.static && i.m.virtual) bad('A method can\'t be both static and virtual.', i.pos); }
        else if (i.k === 'constraint') { const c = { name: i.name, d: i }; s.cons.push(c); s.sc.m.set(i.name, { k: 'cons', c }); }
        else this.declare(i, s.sc);
      }
      for (const [n, f] of s.own) { const b = s.base && this.method(s.base, n); if (b && n !== 'new') { if (b.virt) f.virt = true; if (b.task !== f.task) bad(`"${n}" is a ${b.task ? 'task' : 'function'} in ${b.cls.name}, so it must be one here too.`, f.d.pos, n.endsWith('_phase') ? 'Only run_phase is a task. The other phases are functions.' : undefined); if (b.virt && b.d.args.length !== f.d.args.length) bad(`"${n}" has ${f.d.args.length} argument${f.d.args.length === 1 ? '' : 's'}, but the version in ${b.cls.name} has ${b.d.args.length}.`, f.d.pos, `It should be: ${n}(${b.d.args.map(a => a.n).join(', ')})`); } }
      for (const b of later) { if (b.d.init) { const go = () => { b.v = this.init(b.d, this.pt(b), s.sc)(null); }; if (this.live) go(); else this.inits.push(go); } }
      return s;
    }
    pt(p) { return p.t ??= this.dimmed(this.type(p.d.t, p.spec.sc), p.d.dims, p.spec.sc); } // property type, found late so classes can refer to each other
    method(s, n) { for (; s; s = s.base) { this.lay(s); const f = s.own.get(n); if (f) return f; } return null; }
    vfind(c, n) { let f = c.vm.get(n); if (!f) c.vm.set(n, f = this.method(c, n)); return f; }
    chain(s) { const r = []; for (; s; s = s.base) r.unshift(this.lay(s)); return r; }
    make(s) { // a new object with default values
      if (!s.mk) { const l = this.chain(s).flatMap(c => c.props).map(p => maker(this.pt(p))); s.mk = l; }
      const o = new Obj(s, ++this.objs), m = s.mk, p = new Array(m.length); for (let i = 0; i < m.length; i++) p[i] = m[i](); o.p = p; return o;
    }
    ctor(s) { // the constructor, written or implied
      if (s.ct) return s.ct; this.lay(s); let f = s.own.get('new');
      if (!f) {
        const b = s.base && this.ctor(s.base), need = b?.d.args.filter(a => !a.d);
        if (need?.length && !s.def.bargs) bad(`"${s.name}" needs a constructor, because ${s.base.name} expects ${b.d.args.map(a => a.n).join(' and ')}.`, s.pos, `Add: function new(${b.d.args.map(a => (a.t.k === 'string' ? 'string ' : a.t.k === 'name' ? a.t.path.map(p => p.n).join('::') + ' ' : '') + a.n).join(', ')}); super.new(${b.d.args.map(a => a.n).join(', ')}); endfunction`);
        f = { d: { k: 'func', name: 'new', args: [], ret: { k: 'void' }, body: { k: 'block', body: [], pos: s.pos }, m: {}, pos: s.pos }, name: 'new', sc: s.sc, cls: s, task: false, stat: false, virt: false }; f.run = fr => { this.body(f); return f.run(fr); }; this.funcs.push(f);
      }
      f.ctor = true; return s.ct = f;
    }
    newX(s, args, sc, pos) {
      this.lay(s); if (s.def.virt) bad(`"${s.name}" is a virtual class, so you can't create one directly.`, pos, 'Extend it and create the extended class.');
      if (!s.pure) { s.pure = true; for (const c of this.chain(s)) for (const [n, f] of c.own) if (f.d.m.pure && this.method(s, n).d.m.pure) bad(`"${s.name}" must write its own "${n}", because ${c.name} only announces it.`, s.pos); }
      const f = this.ctor(s), call = this.invoke(f, args, sc, pos, `${s.name}::new`);
      return new X({ k: 'class', c: s }, fr => { const o = this.make(s); call(fr, o, f); return o; });
    }

    // ---------- functions
    sig(f) { // argument and return types
      if (f.sig) return f.sig;
      const F = new FCtx(null, f.cls, f), sc = new Scope(f.sc, 'func', F), g = f.sig = { F, sc, args: [], ret: null };
      if (!f.task && f.name !== 'new') { g.ret = this.type(f.d.ret, f.sc); if (g.ret.k !== 'void') { g.ri = F.slot(); sc.m.set(f.name, { k: 'loc', F, i: g.ri, t: g.ret, fn: f }); } } else g.ret = T.void;
      for (const a of f.d.args) { const t = this.dimmed(this.type(a.t, f.sc), a.dims, f.sc), i = F.slot(); sc.put(a.n, { k: a.dir === 'ref' ? 'ref' : 'loc', F, i, t, const: a.cst, arg: true, over: a.n === f.name }, a.pos); g.args.push({ n: a.n, t, i, dir: a.dir, a }); }
      return g;
    }
    body(f) { // compile on first use
      f.busy = true; const g = this.sig(f), save = [this.reads, this.dollar]; this.dollar = []; const own = new Set(); this.reads = own;
      if (!f.d.body) { if (f.d.m.pure) bad(`"${f.name}" is pure virtual and has no body.`, f.d.pos); bad(`"${f.name}" was declared extern, but its body is missing.`, f.d.pos); }
      f.run = () => { throw new SimError('Internal: recursion while compiling.', f.d.pos); };
      let list = f.d.body.body;
      if (f.ctor || f.name === 'new') {
        const s = f.cls, k = list.findIndex(x => x.k === 'expr' && x.e.k === 'call' && x.e.f.k === 'mem' && x.e.f.e.k === 'super' && x.e.f.n === 'new');
        if (k < 0 && s.base) { const b = this.ctor(s.base), need = b.d.args.filter(a => !a.d); if (need.length && !s.def.bargs) bad(`This constructor must call super.new(${b.d.args.map(a => a.n).join(', ')}) first.`, f.d.pos); }
        list = k < 0 ? [{ k: 'basenew', pos: f.d.pos }, { k: 'propinit', pos: f.d.pos }, ...list] : [...list.slice(0, k + 1), { k: 'propinit', pos: f.d.pos }, ...list.slice(k + 1)];
      }
      const st = this.seq(list.map(x => this.st(x, g.sc))), run = st.f; f.reads = own; [this.reads, this.dollar] = save;
      if (!f.task) { if (st.b) bad('A function can\'t wait.', f.d.pos); const r = g.ri; f.run = r === undefined ? fr => { run(fr); } : fr => { run(fr); return fr.s[r]; }; }
      else f.run = st.b ? run : function* (fr) { run(fr); };
      f.done = true;
    }
    // Prepares a call. Returns (caller frame, self, function to run) => result or generator.
    invoke(f, args, sc, pos, label) {
      const g = this.sig(f), bind = g.args.map(() => null), outs = [], K = this.K; let pi = 0;
      for (const a of args) {
        let k = pi; if (a.n) { k = g.args.findIndex(x => x.n === a.n); if (k < 0) bad(`${label} has no argument called "${a.n}".`, a.pos, `It takes: ${g.args.map(x => x.n).join(', ') || 'nothing'}`); } else pi++;
        const p = g.args[k]; if (!p) bad(`${label} takes ${g.args.length} argument${g.args.length === 1 ? '' : 's'}, but this gives it ${args.length}.`, a.pos ?? pos, g.args.length ? `It takes: ${g.args.map(x => x.n).join(', ')}` : undefined);
        if (!a.e) continue; const i = p.i;
        if (p.dir === 'input') { const c = this.conv(this.ex(a.e, sc, p.t), p.t, a.pos ?? pos); bind[k] = (fr, nf) => { nf.s[i] = c(fr); }; }
        else if (p.dir === 'ref') { // stays linked to the caller's variable for as long as the call runs
          const x = this.ex(a.e, sc, p.t); if (!x.L && !p.a.cst) bad(`The ref argument "${p.n}" needs a variable to refer to.`, a.pos ?? pos); if (!this.eqv(x.t, p.t)) bad(`The ref argument "${p.n}" needs exactly ${an(tname(p.t))}, but this is ${an(tname(x.t))}.`, a.pos ?? pos);
          const e = x.e; bind[k] = x.L ? (fr, nf) => { nf.s[i] = x.L.bind(fr); if (x.sig && !x.bit) nf.s[i].sig = x.sig(fr); } : (fr, nf) => { const v = e(fr); nf.s[i] = { g: () => v }; };
        }
        else {
          const x = this.ex(a.e, sc, p.t); if (!x.L) bad(`The ${p.dir} argument "${p.n}" needs a variable to write to.`, a.pos ?? pos);
          const m = maker(p.t), back = this.conv(new X(p.t, nf => nf.s[i]), x.t, a.pos ?? pos), into = p.dir === 'output' ? null : this.conv(x, p.t, a.pos ?? pos);
          bind[k] = into ? (fr, nf) => { nf.s[i] = into(fr); } : (fr, nf) => { nf.s[i] = m(); }; outs.push((fr, nf) => x.L.set(fr, back(nf)));
        }
      }
      g.args.forEach((p, k) => {
        if (bind[k]) return; if (!p.a.d) bad(`${label} is missing its argument "${p.n}".`, pos, `It takes: ${g.args.map(x => x.n).join(', ')}`);
        const save = this.reads; this.reads = null; const c = this.conv(this.ex(p.a.d, g.sc, p.t), p.t, p.a.pos); this.reads = save; const i = p.i; bind[k] = p.dir === 'ref' ? (fr, nf) => { const v = c(nf); nf.s[i] = { g: () => v }; } : (fr, nf) => { nf.s[i] = c(nf); };
      });
      const n = bind.length, rm = g.ri !== undefined ? maker(g.ret) : null, ri = g.ri; let depth = 0;
      const enter = (fr, self) => { const nf = frame(g.F.n, null, self); for (let i = 0; i < n; i++) bind[i](fr, nf); if (rm) nf.s[ri] = rm(); return nf; };
      if (f.task) return function* (fr, self, r) { K.tick(pos); const nf = enter(fr, self); yield* r.run(nf); for (const o of outs) o(fr, nf); };
      return (fr, self, r) => { K.tick(pos); if (++depth > 400) { depth = 0; throw new SimError(`${label} keeps calling itself.`, pos); } const nf = enter(fr, self), v = r.run(nf); depth--; for (const o of outs) o(fr, nf); return v; };
    }
    callF(f, args, sc, pos, self, virt) {
      const label = f.cls ? `${f.cls.name}::${f.name}` : f.name, call = this.invoke(f, args, sc, pos, label), g = f.sig, n = f.name;
      if (this.reads && !f.cls && !f.task) { if (!f.done && !f.busy) this.body(f); for (const s of f.reads ?? []) this.reads.add(s); }
      const chk = self && (fr => { const o = self(fr); if (o === null) throw new SimError(`Null handle: "${n}" was called on an object that doesn't exist.`, pos, NULLHINT); return o; });
      const pick = virt ? o => this.vfind(o.c, n) : () => f;
      if (f.task) return new X(T.void, null, { gen: function* (fr) { const o = chk ? chk(fr) : null; yield* call(fr, o, pick(o)); }, name: label });
      return new X(g.ret, chk ? fr => { const o = chk(fr); return call(fr, o, pick(o)); } : fr => call(fr, null, f), { isCall: true });
    }

    // ---------- conversions
    conv(x, t, pos, why) {
      const a = x.t;
      if (x.gen) bad(`"${x.name}" is a task, so it has no value.`, pos);
      if (a.k === 'void') bad('This function returns nothing, so there is no value to use.', pos);
      if (t.k === 'int') {
        if (isInt(a)) {
          if (t.enum && a.enum !== t.enum && !x.loose) bad(`This needs a value of the enum type ${tname(t)}, not ${an(tname(a))}.`, pos, t.enum.name ? `Use one of its names (${t.enum.names.slice(0, 4).join(', ')}${t.enum.names.length > 4 ? ', ...' : ''}), or convert with ${t.enum.name}'(value).` : undefined);
          const W = Math.max(t.w, a.w), e = x.int(W, a.s), r = resize(W, t.w, false), z = a.f && !t.f ? two(t.w) : null;
          return r ? z ? fr => z(r(e(fr))) : fr => r(e(fr)) : z ? fr => z(e(fr)) : e;
        }
        if (a.k === 'real') { const e = x.e; return fr => mk(t.w, BigInt(Math.round(e(fr)))); }
        if (a.k === 'string' && x.lit) { let v = 0n; for (const c of x.c) v = (v << 8n) | BigInt(c.charCodeAt(0) & 255); const r = mk(t.w, v); return () => r; }
      } else if (t.k === 'real') { if (a.k === 'real') return x.e; if (isInt(a)) { const e = x.e; return fr => num(e(fr), a.w, a.s) || 0; } }
      else if (t.k === 'string') { if (a.k === 'string') return x.e; if (isInt(a)) bad('A number can\'t go straight into a string.', pos, 'Use $sformatf("%0d", value).'); }
      else if (t.k === 'class') { if (a.k === 'null') return x.e; if (a.k === 'class') { this.lay(a.c); if (isA(a.c, t.c)) return x.e; this.lay(t.c); const A = tname(a), B = tname(t); bad(`${an(A)[0].toUpperCase() + an(A).slice(1)} can't be stored in ${an(B)} handle.`, pos, isA(t.c, a.c) ? `${B} is a more specific kind of ${A}. Use $cast(target, source).` : a.c.def === t.c.def ? 'Different parameters make different types, even when they come from the same class.' : `${B} is not a parent of ${A}.`); } }
      else if (t.k === 'vif') { if (a.k === 'null') return x.e; if (a.k === 'vif') { if (a.i === t.i) return x.e; bad(`This is ${an(a.i.name)}, but ${an(t.i.name)} is needed.`, pos); } }
      else if (t.k === 'mailbox') { if (a.k === 'null' || a.k === 'mailbox') return x.e; }
      else if (t.e || t.k === 'ustruct') { if (this.eqv(a, t)) { const c = cloner(t), e = x.e; return x.fresh ? e : fr => c(e(fr)); } if (isArr(a) && (t.k === 'queue' || t.k === 'dyn') && this.eqv(a.e, t.e)) { const c = cloner(t), e = x.e; return fr => c(e(fr)); } }
      else if (a.k === 'null' || a.k === t.k) return x.e;
      bad(`${an(tname(a))[0].toUpperCase() + an(tname(a)).slice(1)} can't be used as ${an(tname(t))}${why ?? ''}.`, pos);
    }
    eqv(a, b) { if (a === b) return true; if (a.k !== b.k) return false; if (isInt(a)) return a.w === b.w && a.enum === b.enum; if (a.k === 'arr') return a.n === b.n && this.eqv(a.e, b.e); if (a.k === 'assoc') return this.eqv(a.key, b.key) && this.eqv(a.e, b.e); if (a.e && b.e) return this.eqv(a.e, b.e); return tkey(a) === tkey(b); }
    test(ast, sc) { // for if, while and friends: f(frame) => JS boolean
      const x = this.ex(ast, sc), e = x.gen ? bad(`"${x.name}" is a task, so it can't be used as a condition.`, ast.pos) : x.t.k === 'void' ? bad('This function returns nothing, so it can\'t be a condition.', ast.pos) : x.e;
      if (isInt(x.t)) return fr => truthy(e(fr)); if (x.t.k === 'real') return fr => e(fr) !== 0;
      if (x.t.k === 'class' || x.t.k === 'vif') bad('Compare the handle with null here.', ast.pos, 'For example: if (item != null)');
      bad(`${an(tname(x.t))[0].toUpperCase() + an(tname(x.t)).slice(1)} can't be used as a condition.`, ast.pos);
    }
    index(ast, sc) { const x = this.ex(ast, sc); if (!isInt(x.t)) bad('An index must be a number.', ast.pos); const e = x.e, { w, s } = x.t; return fr => num(e(fr), w, s); }
    constNum(ast, sc) { const x = this.ex(ast, sc); if (!isInt(x.t)) bad('This needs a number.', ast.pos); let v; try { v = x.e(null); } catch (e) { if (e instanceof SimError) throw e; bad('This must be a constant, not a variable.', ast.pos, 'Use a number, a parameter or a localparam.'); } return num(v, x.t.w, x.t.s); }

    // ---------- expressions. want: the type the context would like, used by '{...}, new and []
    ex(a, sc, want) {
      switch (a.k) {
        case 'num': if (a.v.fill) { const f = a.v.fill; return new X(INT(1, false, f === 'x' || f === 'z'), null, { ctx: w => { const v = f === '0' ? mk(w, 0n) : f === '1' ? mk(w, V.ones(w)) : mk(w, f === 'z' ? V.ones(w) : 0n, V.ones(w)); return () => v; } }); } return constX(INT(a.v.w, a.v.s, a.v.v instanceof FS.X4), a.v.v);
        case 'str': return new X(T.str, () => a.v, { c: a.v, lit: true });
        case 'real': case 'time': return constX(T.real, a.v);
        case 'null': return constX(T.null, null);
        case 'par': { const x = this.ex(a.e, sc, want); return new X(x.t, x._e, { ctx: x.ctx, c: x.c, reads: x.reads }); }
        case 'typeexpr': if (a.t.k === 'name' && a.t.path.length > 1) return this.ex({ k: 'scope', path: a.t.path, pos: a.pos }, sc, want); bad('A type can\'t be used as a value.', a.pos);
        case 'dollar': { const d = this.dollar.at(-1); if (!d) bad('$ only has a meaning inside the [ ] of a queue.', a.pos); return new X(INT(32, true), d); }
        case 'this': { const F = this.cls(sc, a.pos, 'this'); return new X({ k: 'class', c: F.spec }, F.w ? fr => fr.up.self : fr => fr.self); }
        case 'super': { const F = this.cls(sc, a.pos, 'super'); if (!F.spec.base) bad(`"${F.spec.name}" doesn't extend anything, so there is no super.`, a.pos); return new X({ k: 'class', c: F.spec.base }, fr => fr.self, { sup: true }); }
        case 'outer': { let c = sc; while (c && c.kind !== 'with') c = c.up; if (!c) bad('local:: only has a meaning inside an inline "with" constraint.', a.pos); return this.up(this.ex(a.e, c.up)); }
        case 'id': { const r = look(sc, a.n); if (!r) { if (a.n === 'process' || a.n === 'mailbox') bad(`"${a.n}" is a type, not a value.`, a.pos); bad(`I don't know what "${a.n}" is.`, a.pos, didYouMean(sc, a.n, 'Check the spelling, and that it is declared where this line can see it.')); } return this.symX(r, a, sc); }
        case 'scope': {
          if (a.path[0].n === 'process' && a.path.length === 2) { const v = ['FINISHED', 'RUNNING', 'WAITING', 'SUSPENDED', 'KILLED'].indexOf(a.path[1].n); if (v >= 0) return constX(INT(32, true), v); if (a.path[1].n === 'self') return new X({ k: 'process' }, () => this.K.cur); }
          return this.symX({ s: this.resolve(a.path, sc) }, { n: a.path.at(-1).n, pos: a.pos }, sc);
        }
        case 'mem': return this.member(a, sc);
        case 'call': return this.call(a, sc);
        case 'with': return this.withX(a, sc);
        case 'sys': return this.sys(a, sc);
        case 'idx': return this.idx(a, sc);
        case 'part': case 'ipart': return this.part(a, sc);
        case 'un': return this.un(a, sc);
        case 'bin': return this.bin(a, sc);
        case 'cond': {
          const c = this.ex(a.c, sc), x = this.ex(a.a, sc, want), y = this.ex(a.b, sc, want), ce = c.e;
          if (!isInt(c.t)) bad('The part before ? must be a condition.', a.pos);
          if (isInt(x.t) && isInt(y.t)) {
            const en = x.t.enum && x.t.enum === y.t.enum ? { enum: x.t.enum } : null, t = INT(Math.max(x.t.w, y.t.w), x.t.s && y.t.s, x.t.f || y.t.f || c.t.f, en);
            return new X(t, null, { ctx: (w, s) => { const p = x.int(w, s), q = y.int(w, s); return fr => { const v = ce(fr); if (truthy(v)) return p(fr); if (known(v)) return q(fr); const i = p(fr), j = q(fr); return mk(w, big(i) & big(j), V.unk(i) | V.unk(j) | (big(i) ^ big(j))); }; } });
          }
          const t = want ?? (x.t.k === 'null' ? y.t : x.t.k === 'class' && y.t.k === 'class' && isA(this.lay(x.t.c), this.lay(y.t.c)) ? y.t : x.t), p = this.conv(x, t, a.a.pos), q = this.conv(y, t, a.b.pos); return new X(t, fr => truthy(ce(fr)) ? p(fr) : q(fr));
        }
        case 'inside': { const f = this.inside(this.ex(a.e, sc), a.r, sc, a.pos); return new X(INT(1), fr => f(fr) ? 1 : 0); }
        case 'cat': return this.cat(a, sc, want);
        case 'rep': { const n = a.n, x = this.cat({ k: 'cat', l: a.l, pos: a.pos }, sc); if (x.t.k === 'string') { const c = this.index(n, sc), e = x.e; return new X(T.str, fr => e(fr).repeat(Math.max(0, c(fr) || 0))); } const c = this.constNum(n, sc); if (!(c > 0)) bad('The repeat count must be at least 1.', a.pos); const f = V.concat(new Array(c).fill(x.t.w)), e = x.e; return new X(INT(c * x.t.w, false, x.t.f), fr => f(new Array(c).fill(e(fr)))); }
        case 'pat': return this.pat(a, sc, want);
        case 'new': {
          let t = want; if (a.t) t = this.type(a.t, sc); if (!t) bad('new needs a variable with a known type on its left.', a.pos);
          if (t.k === 'mailbox') { const n = a.args[0]?.e ? this.index(a.args[0].e, sc) : () => 0; return new X(t, fr => ({ q: [], max: n(fr) })); }
          if (t.k === 'semaphore') { const n = a.args[0]?.e ? this.index(a.args[0].e, sc) : () => 0; return new X(t, fr => ({ n: n(fr) })); }
          if (t.k === 'cg') return this.newCg(t, a.args, sc, a.pos);
          if (t.k !== 'class') bad(t.k === 'dyn' ? 'A dynamic array needs a size.' : `new can't create ${an(tname(t))}.`, a.pos, t.k === 'dyn' ? 'Write new[size].' : undefined); return this.newX(t.c, a.args, sc, a.pos);
        }
        case 'newarr': { if (want?.k !== 'dyn') bad('new[...] only works for a dynamic array.', a.pos); const n = this.index(a.n, sc), m = maker(want.e), f = a.from ? this.conv(this.ex(a.from, sc, want), want, a.pos) : null; return new X(want, fr => { const o = f ? f(fr) : [], k = n(fr); return Array.from({ length: k }, (_, i) => i < o.length ? o[i] : m()); }, { fresh: true }); }
        case 'copy': { const x = this.ex(a.e, sc), e = x.e; if (x.t.k !== 'class') bad('Only an object can be copied this way.', a.pos); return new X(x.t, fr => { const o = e(fr); if (!o) throw new SimError('Null handle: there is no object to copy.', a.pos, NULLHINT); const c = new Obj(o.c, ++this.objs), l = this.chain(o.c).flatMap(q => q.props).map(p => cloner(this.pt(p))); c.p = o.p.map((v, i) => l[i] ? l[i](v) : v); return c; }); }
        case 'cast': return this.cast(a, sc);
        case 'inc': { const x = this.ex(a.l, sc); if (!x.L || !isInt(x.t)) bad(`${a.op}${a.op} needs a number variable.`, a.pos); const f = V.bin[a.op](x.t.w), e = x.e; return new X(x.t, fr => { const o = e(fr), v = f(o, x.t.w > 32 ? 1n : 1); x.L.set(fr, v); return a.pre ? v : o; }); }
      }
      bad('I can\'t evaluate this.', a.pos);
    }
    up(x) { const g = f => f && (fr => f(fr.up)), r = new X(x.t, x.ctx ? null : g(x.e), { c: x.c }); if (x.ctx) r.ctx = (w, s) => g(x.ctx(w, s)); return r; }
    cls(sc, pos, what) { let w = false; for (let c = sc; c; c = c.up) { if (c.kind === 'with') { w = true; continue; } if (c.kind === 'func' && c.F.fn?.stat) bad(`A static method has no "${what}", because it doesn't belong to one object.`, pos); if (c.kind === 'class') return { spec: c.spec, w }; } bad(`"${what}" only has a meaning inside a class.`, pos); }
    symX({ s, w }, a, sc) {
      const pos = a.pos;
      switch (s.k) {
        case 'loc': {
          let n = 0, F = sc.F; while (F && F !== s.F) { F = F.up; n++; } if (!F) bad(`"${a.n}" can't be reached from here.`, pos); const i = s.i, t = s.t;
          const at = n === 0 ? fr => fr : n === 1 ? fr => fr.up : n === 2 ? fr => fr.up.up : fr => { for (let k = n; k; k--) fr = fr.up; return fr; };
          return this.store(t, n === 0 ? fr => fr.s[i] : fr => at(fr).s[i], n === 0 ? (fr, v) => { fr.s[i] = v; } : (fr, v) => { at(fr).s[i] = v; }, s.const && 'const');
        }
        case 'ref': { let n = 0, F = sc.F; while (F && F !== s.F) { F = F.up; n++; } const i = s.i, at = fr => { for (let k = n; k; k--) fr = fr.up; return fr.s[i]; }; const x = this.store(s.t, fr => at(fr).g(), (fr, v) => { at(fr).s(v); }, s.const && 'const'); if (x.L) x.L.bind = at; if (isInt(s.t)) x.sig = fr => at(fr).sig ?? bad(`"${a.n}" isn't linked to a signal, so it can't be waited on.`, pos); return x; }
        case 'prop': {
          if (this.cvars && !w) this.cvars.add(s.i); const i = s.i; let own = false, q = sc; for (; q && !own; q = q.up) if (q.kind === 'with') own = !w;
          if (!own) this.cls(sc, pos, a.n); const g = w ? fr => fr.up.self : fr => fr.self; return this.store(this.pt(s), fr => g(fr).p[i], (fr, v) => { g(fr).p[i] = v; }, s.const && !sc.F?.fn?.ctor && 'const', { prop: s, rpath: !w && s.rand ? String(i) : undefined });
        }
        case 'box': if (s.v === undefined) s.v = maker(this.pt(s))(); return this.store(this.pt(s), () => s.v, (fr, v) => { s.v = v; }, s.const && 'const');
        case 'sig': return this.sigX(s.sig, s.t, s.const && 'const');
        case 'param': return constX(s.t, s.v);
        case 'inst': return new X({ k: 'vif', i: s.inst.def }, () => s.inst, { inst: s.inst });
        case 'iter': return new X(s.t, s.e, { iter: s });
        case 'clocking': return new X({ k: 'clk', d: s.d, sc: s.sc }, () => s.cb);
        case 'func': return this.symCall(s.f, a, [], sc, w);
        case 'cons': return new X({ k: 'cons', c: s.c }, fr => fr.self);
        case 'class': case 'spec': case 'typedef': case 'type': case 'fwd': bad(`"${a.n}" is a type, not a value.`, pos, s.k === 'spec' || s.k === 'class' ? 'Declare a variable of this class first.' : undefined);
      }
      bad(`"${a.n}" can't be used as a value.`, pos);
    }
    store(t, get, set, ro, o) { const x = new X(t, get, o); if (ro) x.ro = ro; else x.L = { set, bind: fr => ({ g: () => get(fr), s: v => set(fr, v) }) }; return x; }
    sigX(s, t, ro) { const K = this.K; this.reads?.add(s); const x = new X(t, () => s.v, { sig: () => s, root: () => s }); if (ro) x.ro = ro; else { const b = { g: () => s.v, s: v => K.set(s, v) }; x.L = { set: (fr, v) => K.set(s, v), bind: () => b }; } return x; }
    // A piece of a vector: bits lo(frame) .. lo+w-1 of x.
    bits(x, lo, t, W = x.t.w) {
      const e = x.e, w = t.w, miss = x.t.f || t.f ? allX(w) : mk(w, 0n), K = this.K;
      const fix = typeof lo === 'number' ? lo : null, at = fix === null ? lo : () => fix, bitOK = l => l >= 0 && l + w <= W;
      const y = new X(t, fr => { const l = at(fr); return bitOK(l) ? V.slice(e(fr), l, w) : miss; });
      if (x.sig && w === 1) { y.sig = x.sig; y.bit = at; } if (x.root) y.root = x.root;
      if (x.L) y.L = { set: (fr, v) => { const l = at(fr); if (bitOK(l)) x.L.set(fr, V.patch(e(fr), W, l, w, v)); }, bind: fr => { const l = at(fr), b = x.L.bind(fr); return { g: () => V.slice(b.g(), l, w), s: v => { if (bitOK(l)) b.s(V.patch(b.g(), W, l, w, v)); } }; } };
      if (x.ro) y.ro = x.ro; return y;
    }
    protCheck(p, sc, pos, n) { if (!p.prot) return; let c = null; for (let q = sc; q; q = q.up) if (q.kind === 'class') { c = q.spec; break; } if (p.prot === 'local' ? c?.def !== p.spec.def : !c || !(isA(this.lay(c), p.spec) || this.chain(c).some(b => b.def === p.spec.def))) bad(`"${n}" is ${p.prot} to ${p.spec.name}, so it can't be used here.`, pos); }
    member(a, sc, args) {
      const n = a.n, pos = a.pos, x = this.ex(a.e, sc), t = x.t, e = x.gen ? null : x.e;
      if (x.gen) bad(`"${x.name}" is a task, so it has no value.`, pos);
      if (t.k === 'class') {
        this.lay(t.c); const csc = new Scope(null, 'class'); csc.m = t.c.sc.m; csc.spec = t.c; const r = look(csc, n);
        if (!r) { if (['randomize', 'srandom', 'rand_mode', 'constraint_mode', 'get_randstate', 'pre_randomize', 'post_randomize'].includes(n)) return this.objBuiltin(x, n, args ?? [], sc, pos); bad(`${t.c.name} has nothing called "${n}".`, pos, didYouMean(csc, n)); }
        const s = r.s;
        if (s.k === 'prop') { this.protCheck(s, sc, pos, n); const i = s.i, o = fr => { const q = e(fr); if (q === null) throw new SimError(`Null handle: tried to use "${n}" of ${an(t.c.name)} that doesn't exist.`, pos, NULLHINT); return q; }; const rp = this.cvars && x.rpath !== undefined && s.rand ? `${x.rpath}.${i}` : undefined; if (rp) this.cvars.add(rp); const y = this.store(this.pt(s), fr => o(fr).p[i], (fr, v) => { o(fr).p[i] = v; }, s.const && 'const', { prop: s, rpath: rp }); if (y.L) y.L.bind = fr => { const q = o(fr); return { g: () => q.p[i], s: v => { q.p[i] = v; } }; }; return args ? bad(`"${n}" is a variable, not a method.`, pos) : y; }
        if (s.k === 'func') { const f = s.f; return this.callF(f, args ?? [], sc, pos, f.stat ? null : e, f.virt && !x.sup); }
        if (s.k === 'cons') return new X({ k: 'cons', c: s.c }, e); return this.symX(r, a, sc);
      }
      if (t.k === 'vif') {
        const P = this.proto(t.i), m = P.m.get(n); if (!m) bad(`The interface ${t.i.name} has nothing called "${n}".`, pos, didYouMean(P, n));
        const inst = x.inst, o = inst ? () => inst : fr => { const q = e(fr); if (q === null) throw new SimError(`Null virtual interface: tried to use "${n}", but no interface was ever connected.`, pos, this.pkgs.has('uvm_pkg') ? 'The usual cause is a uvm_config_db get() that failed. Check that its type, path and name match the set().' : 'It is still null. Point it at a real interface first.'); return q; };
        if (m.k === 'sig') { if (inst) { const s = inst.sc.m.get(n).sig; return this.sigX(s, s.t); } const K = this.K, y = new X(m.t, fr => o(fr).sigs.get(n).v, { sig: fr => o(fr).sigs.get(n), root: fr => o(fr).sigs.get(n) }); y.L = { set: (fr, v) => K.set(o(fr).sigs.get(n), v), bind: fr => { const s = o(fr).sigs.get(n); return { g: () => s.v, s: v => K.set(s, v) }; } }; return y; }
        if (m.k === 'func') { const call = this.invoke(m.f, args ?? [], sc, pos, `${t.i.name}.${n}`); const get = fr => o(fr).sc.m.get(n).f; if (m.f.task) return new X(T.void, null, { name: n, gen: function* (fr) { yield* call(fr, null, get(fr)); } }); return new X(m.f.sig.ret, fr => call(fr, null, get(fr)), { isCall: true }); }
        if (m.k === 'clocking') return new X({ k: 'clk', d: m.d, sc: m.sc }, fr => o(fr).sc.m.get(n).cb);
        if (m.k === 'param') return constX(m.t, m.v); if (m.k === 'modport') return x; bad(`"${n}" can't be used here.`, pos);
      }
      if (t.k === 'cg') return this.cgMember(x, n, args, sc, pos); if (t.k === 'clk') return this.clkMember(x, n, pos);
      if (t.k === 'cgp') { if (n === 'get_inst_coverage' || n === 'get_coverage') return new X(T.real, fr => { const it = e(fr); return it.p.bins.length ? 100 * it.hits.filter(h => h >= it.p.least).length / it.p.bins.length : 100; }); bad(`A coverpoint has no "${n}".`, pos); }
      if (t.struct) { const f = t.struct.f.find(f => f.n === n); if (f) return this.bits(x, f.lo, f.t); bad(`The struct ${t.struct.name ?? ''} has no field "${n}".`, pos, `Its fields: ${t.struct.f.map(f => f.n).join(', ')}`); }
      if (t.k === 'ustruct') { const i = t.f.findIndex(f => f.n === n); if (i < 0) bad(`The struct has no field "${n}".`, pos, `Its fields: ${t.f.map(f => f.n).join(', ')}`); return this.elem(x, t.f[i].t, () => i); }
      if (x.iter && n === 'index') return new X(INT(32, true), x.iter.ix);
      return this.builtin(x, n, args ?? [], sc, pos, null, a.e);
    }
    elem(x, t, at, chk) { // element of an array held by reference
      const own = x.own ?? x.e, K = this.K, m = maker(t), touch = x.root ? fr => { const s = x.root(fr); if (s) K.touch(s); } : null;
      const y = new X(t, fr => { const l = x.e(fr), i = at(fr); return i >= 0 && i < l.length ? l[i] : (chk?.(i, l), m()); }, { root: x.root, own: fr => { const l = own(fr), i = at(fr); return i >= 0 && i < l.length ? l[i] : m(); } });
      const put = (l, i, v) => { if (i >= 0 && i < l.length) l[i] = v; else if (i === l.length && x.t.k === 'queue') l.push(v); else chk?.(i, l, true); };
      if (x.ro) y.ro = x.ro; else y.L = { set: (fr, v) => { put(own(fr), at(fr), v); touch?.(fr); }, bind: fr => { const l = own(fr), i = at(fr), s = x.root?.(fr); return { g: () => l[i], s: v => { put(l, i, v); if (s) K.touch(s); } }; } };
      return y;
    }
    key(ast, sc, kt, pos) { const x = this.ex(ast, sc, kt), f = this.conv(kt.enum ? Object.assign(x, { loose: true }) : x, kt, pos); if (!isInt(kt)) return f; const { w, s } = kt; return s && w <= 32 ? fr => sgn(f(fr), w) : f; }
    idx(a, sc) {
      const x = this.ex(a.e, sc), t = x.t, e = x.e, pos = a.pos;
      if (isInt(t)) {
        const el = t.el ?? INT(1, false, t.f), [m, l] = t.dim ?? [t.w - 1, 0], n = Math.abs(m - l) + 1, i = this.index(a.i, sc);
        const lo = m >= l ? k => (k - l) * el.w : k => (l - k) * el.w; const c = this.constOf(a.i, sc); if (c !== null && (c < Math.min(m, l) || c > Math.max(m, l))) bad(`Bit ${c} doesn't exist. The range is [${m}:${l}].`, pos);
        return this.bits(x, c !== null ? lo(c) : fr => { const k = lo(i(fr)); return k >= 0 && k < n * el.w ? k : -1; }, el);
      }
      if (isArr(t)) {
        this.dollar.push(fr => (e(fr).length - 1) >>> 0); const i = this.index(a.i, sc); this.dollar.pop(); const lo = t.lo ?? 0, at = lo ? fr => i(fr) - lo : i;
        return this.elem(x, t.e, at, (k, l, w) => (Number.isNaN(k) && !w) || this.warnOnce(a, `Index ${Number.isNaN(k) ? 'x' : k + lo} is outside this array, which has ${l.length} element${l.length === 1 ? '' : 's'}. The ${w ? 'write was ignored' : 'read gives the default value'}.`, pos));
      }
      if (t.k === 'assoc') {
        const k = this.key(a.i, sc, t.key, pos), m = maker(t.e), own = x.own ?? e, y = new X(t.e, fr => { const l = e(fr), q = k(fr); return l.has(q) ? l.get(q) : m(); }, { own: fr => { const l = own(fr), q = k(fr); let v = l.get(q); if (v === undefined) l.set(q, v = m()); return v; } });
        if (!x.ro) y.L = { set: (fr, v) => { own(fr).set(k(fr), v); }, bind: fr => { const l = own(fr), q = k(fr); return { g: () => l.get(q), s: v => { l.set(q, v); } }; } }; return y;
      }
      if (t.k === 'string') { const i = this.index(a.i, sc), get = fr => { const s = e(fr), k = i(fr); return k < s.length ? s.charCodeAt(k) & 255 : 0; }; return x.L ? this.store(INT(8, true), get, (fr, v) => { const s = e(fr), k = i(fr), c = Number(V.big(v)) & 255; if (k < s.length && c) x.L.set(fr, s.slice(0, k) + String.fromCharCode(c) + s.slice(k + 1)); }) : new X(INT(8, true), get); }
      bad(`${an(tname(t))[0].toUpperCase() + an(tname(t)).slice(1)} can't be indexed with [ ].`, pos);
    }
    constOf(a, sc) { if (a.k === 'num' && !a.v.fill) return num(a.v.v, a.v.w, a.v.s); if (a.k === 'id') { const r = look(sc, a.n); if (r?.s.k === 'param' && isInt(r.s.t)) return num(r.s.v, r.s.t.w, r.s.t.s); } if (a.k === 'bin' || a.k === 'un' || a.k === 'par') { try { if (this.isConst(a, sc)) return this.constNum(a, sc); } catch { return null; } } return null; }
    isConst(a, sc) { return a.k === 'num' || (a.k === 'id' && look(sc, a.n)?.s.k === 'param') || (a.k === 'bin' && this.isConst(a.a, sc) && this.isConst(a.b, sc)) || ((a.k === 'un' || a.k === 'par') && this.isConst(a.e, sc)); }
    part(a, sc) {
      const x = this.ex(a.e, sc), t = x.t, pos = a.pos;
      if (isInt(t)) {
        const el = t.el ?? INT(1, false, t.f), [m, l] = t.dim ?? [t.w - 1, 0], down = m >= l;
        if (a.k === 'part') { const p = this.constNum(a.a, sc), q = this.constNum(a.b, sc); if (down !== p >= q && p !== q) bad(`This range runs the wrong way. The variable is declared [${m}:${l}].`, pos); if (Math.max(p, q) > Math.max(m, l) || Math.min(p, q) < Math.min(m, l)) bad(`[${p}:${q}] goes outside the variable, which is [${m}:${l}].`, pos); const n = Math.abs(p - q) + 1; return this.bits(x, (down ? q - l : l - q) * el.w, INT(n * el.w, false, t.f, { el, dim: [n - 1, 0] })); }
        const w = this.constNum(a.w, sc), i = this.index(a.a, sc); return this.bits(x, fr => { const k = i(fr), b = a.up === down ? k : a.up ? k + w - 1 : k - w + 1; return (down ? b - l : l - b) * el.w; }, INT(w * el.w, false, t.f));
      }
      if (isArr(t)) { const e = x.e; this.dollar.push(fr => (e(fr).length - 1) >>> 0); const p = this.index(a.a, sc), q = a.k === 'part' ? this.index(a.b, sc) : null, w = q ? 0 : this.constNum(a.w, sc); this.dollar.pop(); const c = cloner(t), lo = t.lo ?? 0; return new X({ k: 'queue', e: t.e }, fr => { const i = p(fr) - lo, j = q ? q(fr) - lo : i + w - 1; return c(e(fr).slice(Math.max(0, Math.min(i, j)), Math.max(i, j) + 1)); }, { fresh: true }); }
      bad('A range [a:b] only works on vectors, queues and arrays.', pos);
    }
    un(a, sc) {
      const x = this.ex(a.e, sc), t = x.t, op = a.op;
      if (t.k === 'real' && (op === '-' || op === '+')) { const e = x.e; return new X(T.real, op === '-' ? fr => -e(fr) : e); }
      if (op === '!') { if (t.k === 'class' || t.k === 'vif') bad('Compare the handle with null here.', a.pos, 'For example: if (item == null)'); if (!isInt(t)) bad(`! needs a number, not ${an(tname(t))}.`, a.pos); const e = x.e; return new X(INT(1, false, t.f), fr => { const v = e(fr); return truthy(v) ? 0 : known(v) ? 1 : allX(1); }); }
      if (!isInt(t)) bad(`${op} needs a number, not ${an(tname(t))}.`, a.pos);
      if (op === '-' || op === '+' || op === '~') return new X(INT(t.w, t.s, t.f), null, { c: undefined, ctx: (w, s) => { const e = x.int(w, s); if (op === '+') return e; if (op === '~') { const f = V.not(w); return fr => f(e(fr)); } const f = V.bin['-'](w), z = w > 32 ? 0n : 0; return fr => f(z, e(fr)); } });
      const neg = op.length === 2, f = V.reduce[neg ? op[1] : op](t.w), e = x.e; return new X(INT(1, false, t.f), neg ? fr => { const v = f(e(fr)); return known(v) ? v ^ 1 : v; } : fr => f(e(fr)));
    }
    bin(a, sc) {
      const op = a.op, pos = a.pos;
      if (op === '&&' || op === '||') { const p = this.bool(a.a, sc), q = this.bool(a.b, sc), or = op === '||'; return new X(INT(1), fr => { const v = p(fr); if (or ? truthy(v) : known(v) && !truthy(v)) return or ? 1 : 0; const w = q(fr); if (or ? truthy(w) : known(w) && !truthy(w)) return or ? 1 : 0; return known(v) && known(w) ? (or ? 0 : 1) : allX(1); }); }
      const isEq = op === '==' || op === '!=' || op === '===' || op === '!==' || op === '==?' || op === '!=?', x0 = this.ex(a.a, sc), y0 = this.ex(a.b, sc, isEq ? x0.t : undefined), x = isInt(y0.t) ? this.litInt(x0) : x0, y = isInt(x0.t) ? this.litInt(y0) : y0, s = x.t, t = y.t;
      if (x.gen || y.gen) bad(`"${(x.gen ? x : y).name}" is a task, so it has no value.`, pos);
      if (isInt(s) && isInt(t)) {
        if (isEq || ['<', '<=', '>', '>='].includes(op)) {
          const w = Math.max(s.w, t.w), sg = s.s && t.s, p = x.int(w, sg), q = y.int(w, sg);
          const f = op === '==' ? V.eq : op === '!=' ? (i, j) => { const r = V.eq(i, j); return known(r) ? r ^ 1 : r; } : op === '===' ? (i, j) => V.same(i, j) ? 1 : 0 : op === '!==' ? (i, j) => V.same(i, j) ? 0 : 1 : op === '==?' ? V.wild : op === '!=?' ? (i, j) => { const r = V.wild(i, j); return known(r) ? r ^ 1 : r; } : V.rel(op, w, sg);
          return new X(INT(1, false, (s.f || t.f) && op.length < 3), fr => f(p(fr), q(fr)));
        }
        if (['<<', '>>', '<<<', '>>>'].includes(op)) { const n = y.e; return new X(INT(s.w, s.s, s.f || t.f), null, { ctx: (w, sg) => { const p = x.int(w, sg), f = op[0] === '<' ? V.shl(w) : V.shr(w, op === '>>>' && sg); return fr => f(p(fr), n(fr)); } }); }
        if (op === '**') return new X(INT(s.w, s.s, s.f), null, { ctx: (w, sg) => { const p = x.int(w, sg), n = y.e, f = V.bin[op](w); return fr => f(p(fr), n(fr)); } });
        const inv = op === '~^', o = inv ? '^' : op; if (!V.bin[o]) bad(`I don't know the operator ${op}.`, pos);
        return new X(INT(Math.max(s.w, t.w), s.s && t.s, s.f || t.f), null, { ctx: (w, sg) => { const p = x.int(w, sg), q = y.int(w, sg), f = V.bin[o](w, sg), g = inv ? V.not(w) : null; return g ? fr => g(f(p(fr), q(fr))) : fr => f(p(fr), q(fr)); } });
      }
      const cmp = { '==': (i, j) => i === j, '!=': (i, j) => i !== j, '===': (i, j) => i === j, '!==': (i, j) => i !== j, '<': (i, j) => i < j, '<=': (i, j) => i <= j, '>': (i, j) => i > j, '>=': (i, j) => i >= j }[op];
      if ((s.k === 'real' || isInt(s)) && (t.k === 'real' || isInt(t))) { const p = this.conv(x, T.real, pos), q = this.conv(y, T.real, pos); if (cmp) return new X(INT(1), fr => cmp(p(fr), q(fr)) ? 1 : 0); const f = { '+': (i, j) => i + j, '-': (i, j) => i - j, '*': (i, j) => i * j, '/': (i, j) => i / j, '**': (i, j) => i ** j }[op]; if (!f) bad(`${op} doesn't work on real numbers.`, pos); return new X(T.real, fr => f(p(fr), q(fr))); }
      if (s.k === 'string' && t.k === 'string') { if (!cmp) bad(`${op} doesn't work on strings.`, pos, op === '+' ? 'Join strings with {a, b}.' : undefined); const p = x.e, q = y.e; return new X(INT(1), fr => cmp(p(fr), q(fr)) ? 1 : 0); }
      if (isEq) {
        const p = x.e, q = y.e, ne = op[0] === '!'; const ref = t => ['class', 'null', 'vif', 'mailbox', 'semaphore', 'process', 'event', 'cg'].includes(t.k);
        if (ref(s) && ref(t)) { if (s.k !== 'null' && t.k !== 'null' && s.k !== t.k) bad(`${tname(s)} and ${tname(t)} can't be compared.`, pos); return new X(INT(1), ne ? fr => p(fr) !== q(fr) ? 1 : 0 : fr => p(fr) === q(fr) ? 1 : 0); }
        if ((s.e || s.k === 'ustruct') && (this.eqv(s, t) || (isArr(s) && isArr(t) && this.eqv(s.e, t.e)))) return new X(INT(1), fr => sameValue(s, p(fr), q(fr)) !== ne ? 1 : 0);
      }
      bad(`${op} can't be used between ${an(tname(s))} and ${an(tname(t))}.`, pos);
    }
    litInt(x) { if (!x.lit || !x.c) return x; const t = INT(8 * x.c.length); return constX(t, this.conv(x, t)(null)); } // "A" next to a number is a number
    bool(a, sc) { const x = this.ex(a, sc); if (x.gen) bad(`"${x.name}" is a task, so it can't be used as a condition.`, a.pos); if (isInt(x.t)) return x.e; const f = this.test(a, sc); return fr => f(fr) ? 1 : 0; }
    inside(x, rs, sc, pos) {
      if (x.t.k === 'string') { const e = x.e, l = rs.map(r => r.e ? this.conv(this.ex(r.e, sc), T.str, pos) : bad('Strings have no ranges.', pos)); return fr => { const v = e(fr); return l.some(f => f(fr) === v); }; }
      if (!isInt(x.t)) bad('inside needs a number on its left.', pos);
      const tests = rs.map(r => {
        if (r.e) { const y = this.ex(r.e, sc); if (isArr(y.t)) { const e = x.e, l = y.e; return fr => { const v = e(fr); return l(fr).some(q => V.same(q, v)); }; } if (!isInt(y.t)) bad('This value is not a number.', r.e.pos); const w = Math.max(x.t.w, y.t.w), s = x.t.s && y.t.s, p = x.int(w, s), q = y.int(w, s); return fr => truthy(V.wild(p(fr), q(fr))); }
        const lim = (z, op) => { if (z.k === 'dollar') return () => true; const y = this.ex(z, sc), w = Math.max(x.t.w, y.t.w), s = x.t.s && y.t.s, p = x.int(w, s), q = y.int(w, s), f = V.rel(op, w, s); return fr => truthy(f(p(fr), q(fr))); };
        const lo = lim(r.a, '>='), hi = lim(r.b, '<='); return fr => lo(fr) && hi(fr);
      });
      return fr => tests.some(f => f(fr));
    }
    cat(a, sc, want) {
      const xs = a.l.map(e => this.ex(e, sc, want?.e));
      if (want && (want.k === 'queue' || want.k === 'dyn') && !xs.every(x => x.t.k === 'string' && want.e.k !== 'string')) { const c = cloner(want), l = xs.map((x, i) => isArr(x.t) && !this.eqv(x.t, want.e) ? [1, this.conv(x, { k: 'queue', e: want.e }, a.l[i].pos)] : [0, this.conv(x, want.e, a.l[i].pos)]); return new X(want, fr => { const r = []; for (const [m, f] of l) m ? r.push(...f(fr)) : r.push(f(fr)); return r; }, { fresh: true }); }
      if (xs.some(x => x.t.k === 'string')) { const l = xs.map((x, i) => x.t.k === 'string' ? x.e : isInt(x.t) ? (f => fr => FS.bytes(f(fr)))(x.e) : bad(`${tname(x.t)} can't be joined to a string.`, a.l[i].pos)); return new X(T.str, fr => { let s = ''; for (const f of l) s += f(fr); return s; }); }
      xs.forEach((x, i) => { if (!isInt(x.t)) bad(`${an(tname(x.t))[0].toUpperCase() + an(tname(x.t)).slice(1)} can't go inside { }.`, a.l[i].pos); });
      const ws = xs.map(x => x.t.w), W = ws.reduce((p, q) => p + q, 0), f = V.concat(ws), es = xs.map(x => x.e), y = new X(INT(W, false, xs.some(x => x.t.f)), fr => f(es.map(e => e(fr))));
      if (xs.every(x => x.L)) { const put = (set, v) => { let lo = W; xs.forEach((x, i) => { lo -= ws[i]; const q = V.slice(v, lo, ws[i]); set(i, x.t.f ? q : two(ws[i])(q)); }); }; y.L = { set: (fr, v) => put((i, q) => xs[i].L.set(fr, q), v), bind: fr => { const b = xs.map(x => x.L.bind(fr)); return { g: () => f(b.map(q => q.g())), s: v => put((i, q) => b[i].s(q), v) }; } }; }
      return y;
    }
    pat(a, sc, want) {
      if (!want) bad("I can't tell what this '{ } should become.", a.pos, 'Assign it to a variable with a known type.');
      const val = (e, t) => this.conv(this.ex(e, sc, t), t, e.pos);
      if (a.n) { const n = this.constNum(a.n, sc); a = { ...a, n: null, l: Array.from({ length: n }).flatMap(() => a.l) }; }
      const def = a.l.find(i => i.d), l = a.l.filter(i => !i.d);
      if (want.k === 'queue' || want.k === 'dyn') { const f = l.map(i => val(i.e, want.e)); return new X(want, fr => f.map(g => g(fr)), { fresh: true }); }
      if (want.k === 'arr') { const f = l.map(i => val(i.e, want.e)); if (!def && f.length !== want.n) bad(`This array has ${want.n} elements, but the list has ${f.length}.`, a.pos); const d = def && val(def.e, want.e); return new X(want, fr => Array.from({ length: want.n }, (_, i) => i < f.length ? f[i](fr) : d(fr)), { fresh: true }); }
      if (want.k === 'assoc') { const f = l.map(i => [this.key(i.key, sc, want.key, a.pos), val(i.e, want.e)]); return new X(want, fr => new Map(f.map(([k, v]) => [k(fr), v(fr)])), { fresh: true }); }
      const fs = want.k === 'ustruct' ? want.f : want.struct?.f; if (!fs) { if (want.k === 'int' && want.el) { return this.ex({ k: 'cat', l: l.map(i => i.e), pos: a.pos }, sc); } bad(`'{ } can't make ${an(tname(want))}.`, a.pos); }
      const f = fs.map((q, i) => { const it = l.find(z => z.key && z.key.n === q.n) ?? (l[i] && !l[i].key ? l[i] : null) ?? def; if (!it) bad(`The field "${q.n}" has no value.`, a.pos); return val(it.e, q.t); });
      if (want.k === 'ustruct') return new X(want, fr => f.map(g => g(fr)), { fresh: true }); const c = V.concat(fs.map(q => q.t.w)); return new X(want, fr => c(f.map(g => g(fr))));
    }
    cast(a, sc) {
      const x = this.ex(a.e, sc), pos = a.pos;
      if (a.t === 'signed' || a.t === 'unsigned') { if (!isInt(x.t)) bad('This cast needs a number.', pos); return new X({ ...INT(x.t.w, a.t === 'signed', x.t.f) }, x.e); }
      let t = null, w = 0; if (a.w) w = num(a.w.v, a.w.w, false); else if (a.id) { t = this.maybeType(a.id.k === 'par' ? a.id.e : a.id, sc); if (!t) w = this.constNum(a.id, sc); } else t = this.type(a.t, sc);
      if (w) { if (!isInt(x.t)) bad('This cast needs a number.', pos); return new X(INT(w, x.t.s, x.t.f), (r => r)(this.conv(x, INT(w, x.t.s, x.t.f), pos))); }
      if (t.k === 'string' && isInt(x.t)) { const e = x.e; return new X(T.str, fr => FS.bytes(e(fr))); }
      if (t.k === 'string' && x.t.k === 'string') return x; if (t.enum) x.loose = true; if (t.k === 'class') bad('Use $cast(target, source) to convert between classes.', pos); if (t.k === 'void') return x;
      return new X(t, this.conv(x, t, pos));
    }

    // ---------- calls
    symCall(f, a, args, sc, w) {
      const pos = a.pos; if (!f.cls || f.stat) return this.callF(f, args, sc, pos, null, false);
      const c = this.cls(sc, pos, f.name); return this.callF(f, args, sc, pos, w || c.w ? fr => fr.up.self : fr => fr.self, f.virt);
    }
    call(a, sc) {
      const f = a.f, pos = f.pos ?? a.pos;
      if (f.k === 'id') {
        const r = look(sc, f.n); if (!r) { if (f.n === 'randomize') return this.objBuiltin(this.ex({ k: 'this', pos }, sc), 'randomize', a.args, sc, pos); bad(a.bare ? `I don't know what "${f.n}" is.` : `There is no function or task called "${f.n}".`, pos, didYouMean(sc, f.n)); }
        let s = r.s; if (s.k === 'loc' && s.fn) s = { k: 'func', f: s.fn }; if (s.k !== 'func') { if (a.bare) bad(`This line names "${f.n}" but does nothing with it.`, pos, 'Did you mean to assign it or call something?'); bad(`"${f.n}" isn't a function or task.`, pos); } return this.symCall(s.f, f, a.args, sc, r.w);
      }
      if (f.k === 'scope') {
        if (f.path[0].n === 'std' && f.path[1]?.n === 'randomize') return this.stdRand(a.args, null, sc, pos);
        if (f.path[0].n === 'process' && f.path[1]?.n === 'self') return new X({ k: 'process' }, () => this.K.cur);
        const s = this.resolve(f.path, sc); if (s.k !== 'func') bad(`"${f.path.at(-1).n}" isn't a function or task.`, pos); if (s.f.cls && !s.f.stat) { let c = null; for (let q = sc; q; q = q.up) if (q.kind === 'class') { c = q.spec; break; } if (c && isA(this.lay(c), s.f.cls)) return this.callF(s.f, a.args, sc, pos, fr => fr.self, false); bad(`"${s.f.name}" needs an object. Call it as object.${s.f.name}().`, pos); } return this.callF(s.f, a.args, sc, pos, null, false);
      }
      if (f.e.k === 'super' && f.n === 'new') { const c = this.cls(sc, pos, 'super').spec; if (!c.base) bad(`"${c.name}" doesn't extend anything, so there is no super.new.`, pos); const b = this.ctor(c.base), go = this.invoke(b, a.args, sc, pos, `${c.base.name}::new`); return new X(T.void, fr => go(fr, fr.self, b)); }
      return this.member(f, sc, a.args);
    }
    withX(a, sc) {
      const c = a.call, f = c.k === 'call' ? c.f : c, args = c.k === 'call' ? c.args : [];
      if (a.body) { if (f.k === 'scope') return this.stdRand(args, a.body, sc, a.pos); if (f.k === 'id' && f.n === 'randomize') return this.objBuiltin(this.ex({ k: 'this', pos: a.pos }, sc), 'randomize', args, sc, a.pos, a.body); if (f.n !== 'randomize') bad('with { } belongs to randomize().', a.pos); const x = this.ex(f.e, sc); if (x.t.k !== 'class') bad('Only an object can be randomized this way.', a.pos); return this.objBuiltin(x, 'randomize', args, sc, a.pos, a.body); }
      if (f.k !== 'mem') bad('This "with" doesn\'t belong here.', a.pos); return this.builtin(this.ex(f.e, sc), f.n, args, sc, a.pos, a.e, f.e);
    }

    // ---------- statements
    seq(l) {
      l = l.filter(Boolean); if (!l.length) return { b: false, f: () => {} }; if (l.length === 1) return l[0]; const n = l.length, fs = l.map(s => s.f);
      if (!l.some(s => s.b)) return { b: false, f: fr => { for (let i = 0; i < n; i++) { const r = fs[i](fr); if (r) return r; } } };
      const bs = l.map(s => s.b); return { b: true, f: function* (fr) { for (let i = 0; i < n; i++) { const r = bs[i] ? yield* fs[i](fr) : fs[i](fr); if (r) return r; } } };
    }
    hasFork(l) { const go = o => { if (!o || typeof o !== 'object') return false; if (Array.isArray(o)) return o.some(go); if (o.k === 'fork') return true; for (const k in o) if (k !== 'pos' && k[0] !== '$' && typeof o[k] === 'object' && go(o[k])) return true; return false; }; return go(l); }
    canWait(sc, pos, what) { for (let F = sc.F; F; F = F.up) { if (F.free) return; if (F.fn && !F.fn.task) bad(`A function can't use ${what}, because functions take no time.`, pos, 'Make it a task, or move this to a task such as run_phase.'); } if (sc.F?.comb) bad(`${sc.F.comb} can't use ${what}.`, pos); }
    local(d, sc) { // a variable inside a block
      let R = sc.F; while (R.up) R = R.up; let still = !d.auto && !(R.fn && (R.fn.cls || R.fn.d.auto)); for (let q = sc; q && still; q = q.up) if (q.auto) still = false;
      if (still && d.init && !d.stat) bad(`"${d.name}" gets its starting value here, but this block is static, so that would happen only once, before the simulation starts.`, d.pos, `Write "automatic" in front, or declare it first and give it a value on the next line.`);
      const t = this.dimmed(this.type(d.t, sc), d.dims, sc);
      if (still) { // one variable for the whole run, shared by everyone who passes here
        const i = R.slot(), init = d.init ? this.init(d, t, sc) : maker(t); sc.put(d.name, { k: 'loc', F: R, i, t, const: d.const }, d.pos); if (d.init && R.fn) throw new Unsupported('Static variables with a starting value inside a function or task are not supported here.', d.pos); return fr => { const s = fr.root.s; if (s[i] === undefined) s[i] = init(fr); };
      }
      const F = sc.F, i = F.slot(), init = d.init ? this.init(d, t, sc) : maker(t);
      sc.put(d.name, { k: 'loc', F, i, t, const: d.const }, d.pos);
      if (d.stat) { let done = false, v; const f = fr => { if (!done) { done = true; v = init(fr); } fr.s[i] = v; }; if (F.fn) bad('Static variables inside a method are not supported here.', d.pos); return f; }
      return fr => { fr.s[i] = init(fr); };
    }
    decls(l, sc) { const r = []; for (const d of l) { if (d.k === 'var') { const f = this.local(d, sc); r.push({ b: false, f: fr => { f(fr); } }); } else this.declare(d, sc); } return r; }
    st(a, sc) {
      const K = this.K, pos = a.pos;
      switch (a.k) {
        case 'null': return null;
        case 'block': {
          const own = a.body.some(s => s.k === 'decl' && s.d.some(d => d.k === 'var')) && this.hasFork(a.body), F = own ? new FCtx(sc.F, sc.F?.cls, null) : sc.F, s = new Scope(sc, 'block', F); if (own) F.free = false;
          if (a.label) s.label = a.label; const body = this.seq(a.body.map(x => this.st(x, s))), f = body.f; let r = body.f ? body : { b: false, f: () => {} };
          if (own) r = body.b ? { b: true, f: function* (fr) { return yield* f(sub(F.n, fr)); } } : { b: false, f: fr => f(sub(F.n, fr)) };
          if (a.label && s.used) { const L = s.label, g = r.f; r = r.b ? { b: true, f: function* (fr) { const c = yield* g(fr); return c?.dis === L ? 0 : c; } } : { b: false, f: fr => { const c = g(fr); return c?.dis === L ? 0 : c; } }; } return r;
        }
        case 'decl': { const l = this.decls(a.d, sc); return l.length ? this.seq(l) : null; }
        case 'expr': {
          const x = this.ex(a.e, sc); if (x.gen) { this.canWait(sc, pos, `the task ${x.name}`); const g = x.gen; return { b: true, f: function* (fr) { yield* g(fr); } }; }
          if (x.t.k !== 'void' && !a.vd && x.isCall !== undefined && x.isCall) this.warns.push({ msg: 'The result of this function is thrown away.', pos }); const e = x.e; if (x.must && !a.vd) this.warns.push({ msg: x.must, pos }); return { b: false, f: fr => { e(fr); } };
        }
        case 'set': {
          const x = this.lhs(a.l, sc); if (x.clk) bad('A clocking block signal needs <=, not =.', pos); const v = this.conv(this.ex(a.r, sc, x.t), x.t, a.r.pos); if (a.ev) { const w = this.timed(a.ev, sc); return { b: true, f: function* (fr) { const q = v(fr); yield* w(fr); x.L.set(fr, q); } }; }
          const set = x.L.set; return { b: false, f: fr => { set(fr, v(fr)); } };
        }
        case 'op=': { const x = this.lhs(a.l, sc), y = this.ex({ k: 'bin', op: a.op, a: a.l, b: a.r, pos }, sc); if (x.t.enum) y.loose = false; const v = this.conv(y, x.t, pos); return { b: false, f: fr => { x.L.set(fr, v(fr)); } }; }
        case 'nba': {
          const x = this.lhs(a.l, sc); if (!x.root && a.l.k !== 'cat') bad('<= can only write to signals. This is an ordinary variable.', pos, 'Use = here.'); const v = this.conv(this.ex(a.r, sc, x.t), x.t, a.r.pos), bind = x.L.bind;
          if (a.dly) { const n = this.time(a.dly.e, sc); return { b: false, f: fr => { const q = v(fr), b = bind(fr), d = n(fr); K.spawn((function* () { yield K.delay(d); K.nba.push(() => b.s(q)); })()); } }; }
          return { b: false, f: fr => { const q = v(fr), b = bind(fr); K.nba.push(() => b.s(q)); } };
        }
        case 'if': {
          const c = this.test(a.c, sc), A = this.st(a.a, sc) ?? { f: () => {} }, B = a.b ? this.st(a.b, sc) ?? { f: () => {} } : null, f = A.f, g = B?.f;
          if (!A.b && !B?.b) return { b: false, f: g ? fr => c(fr) ? f(fr) : g(fr) : fr => { if (c(fr)) return f(fr); } };
          return { b: true, f: function* (fr) { if (c(fr)) return A.b ? yield* f(fr) : f(fr); if (g) return B.b ? yield* g(fr) : g(fr); } };
        }
        case 'case': {
          const x = this.ex(a.e, sc), its = a.items.map(i => ({ d: i.d, s: this.st(i.s, sc) ?? { f: () => {} }, m: i.d ? null : a.ins ? this.inside(x, i.l, sc, pos) : this.caseMatch(x, i.l, a.kind, sc) })), arms = its.filter(i => !i.d), def = its.find(i => i.d)?.s, pick = fr => { for (const i of arms) if (i.m(fr)) return i.s; return def; };
          if (!its.some(i => i.s.b)) return { b: false, f: fr => pick(fr)?.f(fr) }; return { b: true, f: function* (fr) { const s = pick(fr); if (s) return s.b ? yield* s.f(fr) : s.f(fr); } };
        }
        case 'randcase': { const its = a.items.map(i => [this.index(i.w, sc), this.st(i.s, sc) ?? { f: () => {} }]), pick = fr => { const w = its.map(i => i[0](fr)); let n = this.rng.below(w.reduce((p, q) => p + q, 0)); for (let k = 0; k < w.length; k++) { n -= w[k]; if (n < 0) return its[k][1]; } }; return its.some(i => i[1].b) ? { b: true, f: function* (fr) { const s = pick(fr); if (s) return s.b ? yield* s.f(fr) : s.f(fr); } } : { b: false, f: fr => pick(fr)?.f(fr) }; }
        case 'for': {
          const s = new Scope(sc, 'block', sc.F), init = this.seq(a.init.map(i => i.k === 'var' ? (f => ({ f: fr => { f(fr); } }))(this.local(i, s)) : this.st(i, s))), c = a.c ? this.test(a.c, s) : () => true, step = this.seq(a.step.map(i => this.st(i, s)));
          return this.loop(this.st(a.body, s), pos, { init: init.f, c, step: step.f });
        }
        case 'while': return this.loop(this.st(a.body, sc), pos, { c: this.test(a.c, sc) });
        case 'do': return this.loop(this.st(a.body, sc), pos, { c: this.test(a.c, sc), late: true });
        case 'forever': { const b = this.st(a.body, sc); return this.loop(b, pos, { c: () => true }); }
        case 'repeat': { const n = this.index(a.n, sc), F = sc.F, i = F.slot(), j = F.slot(); return this.loop(this.st(a.body, sc), pos, { init: fr => { fr.s[i] = 0; fr.s[j] = n(fr) || 0; }, c: fr => fr.s[i] < fr.s[j], step: fr => { fr.s[i]++; } }); }
        case 'foreach': {
          let x = this.ex(a.e, sc), s = new Scope(sc, 'block', sc.F), body = null; const levels = [];
          a.vars.forEach((v, k) => { const t = x.t; if (!isArr(t) && t.k !== 'assoc' && !isInt(t) && t.k !== 'string') bad('foreach needs an array.', a.pos); const i = s.F.slot(), h = s.F.slot(), p = s.F.slot(), kt = t.k === 'assoc' ? t.key : INT(32, true); if (v) s.put(v.n, { k: 'loc', F: s.F, i, t: kt, const: true }, v.pos); const e = x.e;
            if (t.k === 'assoc') levels.push({ init: fr => { fr.s[h] = this.keys(e(fr), t.key); fr.s[p] = 0; if (fr.s[h].length) fr.s[i] = this.unkey(fr.s[h][0], t.key); }, c: fr => fr.s[p] < fr.s[h].length, step: fr => { const q = fr.s[h][++fr.s[p]]; if (q !== undefined) fr.s[i] = this.unkey(q, t.key); } });
            else { const lo = t.lo ?? 0, len = isInt(t) ? () => t.dim ? Math.abs(t.dim[0] - t.dim[1]) + 1 : t.w : fr => e(fr).length; levels.push({ init: fr => { fr.s[p] = 0; fr.s[i] = lo; }, c: fr => fr.s[p] < len(fr), step: fr => { fr.s[p]++; fr.s[i] = (lo + fr.s[p]) >>> 0; } }); }
            if (k < a.vars.length - 1) x = this.elem(x, t.e, fr => fr.s[i] - (t.lo ?? 0)); });
          body = this.st(a.body, s); for (const l of levels.reverse()) body = this.loop(body, pos, l); return body;
        }
        case 'break': return { f: () => BRK }; case 'continue': return { f: () => CONT };
        case 'return': {
          let F = sc.F; while (F?.up) { if (F.free) bad('return can\'t leave a fork.', pos); F = F.up; } const f = F?.fn; if (!f) bad('return only works inside a function or task.', pos);
          if (!a.e) return { f: () => RET }; const t = f.sig.ret; if (t.k === 'void') bad(`${f.task ? 'A task' : 'This function'} doesn't return a value.`, pos, 'Use plain return;'); const v = this.conv(this.ex(a.e, sc, t), t, a.e.pos, ', which is what this function returns'), i = f.sig.ri; return { f: fr => { fr.root.s[i] = v(fr); return RET; } };
        }
        case 'fork': return this.fork(a, sc);
        case 'waitfork': this.canWait(sc, pos, 'wait fork'); return { b: true, f: function* () { const k = K.cur.kids; const l = k ? [...k].filter(p => !p.done) : []; if (l.length) yield K.onDone(l, false); } };
        case 'disfork': return { f: () => { K.killKids(K.cur); } };
        case 'disable': { let s = sc; while (s && s.label !== a.n) s = s.up; if (!s) bad(`There is no block called "${a.n}" around this line.`, pos, 'disable can only leave a named block that contains it here.'); s.used = true; const c = { dis: a.n }; return { f: () => c }; }
        case 'wait': { this.canWait(sc, pos, 'wait'); const c = this.test(a.e, sc), b = a.body ? this.st(a.body, sc) : null; return { b: true, f: function* (fr) { if (!c(fr)) yield K.poll(() => c(fr), pos); if (b) return b.b ? yield* b.f(fr) : b.f(fr); } }; }
        case 'timed': { this.canWait(sc, pos, a.ev.k === 'delay' ? '#' : '@'); const w = this.timed(a.ev, sc), b = a.body ? this.st(a.body, sc) : null; return { b: true, f: b ? b.b ? function* (fr) { yield* w(fr); return yield* b.f(fr); } : function* (fr) { yield* w(fr); return b.f(fr); } : w }; }
        case 'trigger': { const x = this.ex(a.e, sc), e = x.e; if (x.t.k !== 'event') bad('-> needs an event.', pos); return { f: fr => { K.trigger(e(fr)); } }; }
        case 'assert': { const c = this.test(a.e, sc), A = a.a && this.st(a.a, sc), B = a.b && this.st(a.b, sc); if (A?.b || B?.b) bad('Waiting inside an assert action is not supported here.', pos); return { f: fr => { if (c(fr)) return A?.f(fr); if (B) return B.f(fr); this.sev('error', 'Assertion failed.', pos); } }; }
        case 'basenew': { const b = this.cls(sc, pos, 'super').spec.base; if (!b) return null; const f = this.ctor(b), go = this.invoke(f, (this.cls(sc, pos, 'super').spec.def.bargs ?? []).map(e => ({ e, pos })), sc, pos, `${b.name}::new`); return { f: fr => { go(fr, fr.self, f); } }; }
        case 'propinit': { const s = this.cls(sc, pos, 'this').spec, l = s.props.filter(p => p.d.init).map(p => { const f = this.conv(this.ex(p.d.init, sc, this.pt(p)), this.pt(p), p.d.pos), i = p.i; return fr => { fr.self.p[i] = f(fr); }; }); return l.length ? { f: fr => { for (const f of l) f(fr); } } : null; }
      }
      bad('This statement is not supported here.', pos);
    }
    lhs(a, sc) { const save = this.reads; this.reads = null; const x = this.ex(a, sc); this.reads = save; if (!x.L) bad(x.ro ? 'This is a constant, so it can\'t change.' : 'This can\'t be assigned to.', a.pos); return x; }
    caseMatch(x, l, kind, sc) {
      if (!isInt(x.t)) { const e = x.e, fs = l.map(i => this.conv(this.ex(i.e, sc, x.t), x.t, i.e.pos)); return fr => { const v = e(fr); return fs.some(f => f(fr) === v); }; }
      const fs = l.map(i => { const y = this.ex(i.e, sc); if (!isInt(y.t)) bad('This case value has the wrong type.', i.e.pos); const w = Math.max(x.t.w, y.t.w), s = x.t.s && y.t.s, p = x.int(w, s), q = y.int(w, s); const z = v => known(v) ? 0n : kind === 'casex' ? v.x : v.x & v.v; return kind === 'case' ? fr => V.same(p(fr), q(fr)) : fr => { const i = p(fr), j = q(fr), care = ~(z(i) | z(j)); return ((big(i) ^ big(j)) & care) === 0n && ((V.unk(i) ^ V.unk(j)) & care) === 0n; }; });
      return fr => fs.some(f => f(fr));
    }
    loop(b, pos, { init, c, step, late }) {
      b ??= { b: false, f: () => {} }; const K = this.K, f = b.f;
      if (!b.b) return { b: false, f: fr => { init?.(fr); if (!late && !c(fr)) return; do { K.tick(pos); const r = f(fr); if (r && r !== CONT) return r === BRK ? 0 : r; step?.(fr); } while (c(fr)); } };
      return { b: true, f: function* (fr) { init?.(fr); if (!late && !c(fr)) return; do { K.tick(pos); const r = yield* f(fr); if (r && r !== CONT) return r === BRK ? 0 : r; step?.(fr); } while (c(fr)); } };
    }
    fork(a, sc) {
      if (a.kind !== 'join_none') this.canWait(sc, a.pos, a.kind);
      const K = this.K, F = new FCtx(sc.F, sc.F?.cls, null), s = new Scope(sc, 'block', F); F.free = true; const pre = this.seq(a.decls.flatMap(d => this.decls(d.d, s))).f;
      const runs = a.body.map(x => { const G = new FCtx(F, F.cls, null), q = new Scope(s, 'block', G); G.free = true; const b = this.st(x, q) ?? { f: () => {} }; return function* (fr) { const g = sub(G.n, fr); if (b.b) yield* b.f(g); else b.f(g); }; });
      const start = fr => { const g = sub(F.n, fr); pre?.(g); return runs.map(r => K.spawn(r(g), K.cur)); };
      if (a.kind === 'join_none') return { f: fr => { start(fr); } }; const any = a.kind === 'join_any'; return { b: true, f: function* (fr) { const l = start(fr); if (l.length) yield K.onDone(l, any); } };
    }
    time(e, sc) { const x = this.ex(e, sc), f = x.e; if (x.t.k === 'real') return f; if (!isInt(x.t)) bad('A delay must be a number.', e.pos); return fr => num(f(fr), x.t.w, x.t.s) || 0; }
    timed(ev, sc) {
      const K = this.K; if (ev.k === 'delay') { const n = this.time(ev.e, sc); return function* (fr) { yield K.delay(n(fr)); }; } if (ev.k === 'star') bad('@* only works right after always.', ev.pos);
      const l = ev.l.map(i => {
        const save = this.reads; this.reads = new Set(); const x = this.ex(i.e, sc), rs = [...this.reads]; this.reads = save; const iff = i.iff ? this.test(i.iff, sc) : null;
        if (x.t.k === 'clk') { if (i.edge) bad('A clocking block already has its own edge.', i.pos, `Write @(${'cb'}).`); return fr => [{ o: x.e(fr).ev, iff: iff && (() => iff(fr)) }]; }
        if (x.t.k === 'event') { if (i.edge) bad('An event has no edges.', i.pos); return fr => { const o = x.e(fr); if (!o) throw new SimError('Null event.', i.pos); return [{ o, iff: iff && (() => iff(fr)) }]; }; }
        if (x.sig) return fr => [{ o: x.sig(fr), edge: i.edge === 'both' ? null : i.edge, bit: x.bit ? x.bit(fr) : i.edge ? 0 : undefined, iff: iff && (() => iff(fr)) }];
        if (!rs.length) bad('There is nothing here that can change.', i.pos, '@ needs a signal, a virtual interface signal, or an event.'); if (i.edge) bad('posedge and negedge need a single signal here.', i.pos); return fr => rs.map(o => ({ o, iff: iff && (() => iff(fr)) }));
      });
      const one = l.length === 1 ? l[0] : null; return function* (fr) { yield K.onAny(one ? one(fr) : l.flatMap(f => f(fr))); };
    }

    // ---------- modules
    proto(d) { // the names inside an interface, without building one
      if (d.$p) return d.$p; const sc = d.$p = new Scope(this.unit, 'proto', new FCtx(null)); sc.path = '';
      const n = this.sigs.length; this.members(d, sc, new Map(), true); this.sigs.length = n; return sc;
    }
    members(d, sc, given, proto) {
      for (const i of d.items) if (i.k === 'import') this.declare(i, sc);
      for (const p of d.params) { if (p.type) { sc.put(p.name, { k: 'type', t: given.get(p.name)?.t ?? this.type(p.d, sc) }, p.pos); continue; } const t = p.t ? this.type(p.t, sc) : null, x = given.get(p.name) ?? this.ex(p.d, sc, t), tt = t ?? x.t; sc.put(p.name, { k: 'param', t: tt, v: this.conv(x, tt, p.pos)(null) }, p.pos); }
      for (const p of d.ports) { if (p.iface && this.mods.get(p.iface.n)?.kind === 'interface') { if (!proto) continue; } const t = this.dimmed(this.type(p.t, sc), p.dims, sc); if (!sc.m.has(p.name)) sc.put(p.name, { k: 'sig', sig: this.signal(p.name, t, sc), t }, p.pos); }
      const rest = [];
      for (const i of d.items) switch (i.k) {
        case 'import': break;
        case 'var': { const t = this.dimmed(this.type(i.t, sc), i.dims, sc), s = this.signal(i.name, t, sc); if (i.net) s.v = isInt(t) ? mk(t.w, V.ones(t.w), V.ones(t.w)) : s.v; sc.put(i.name, { k: 'sig', sig: s, t, const: i.const }, i.pos); if (i.init) rest.push(i.net ? { k: 'assign', l: { k: 'id', n: i.name, pos: i.pos }, r: i.init, pos: i.pos } : { k: 'vinit', i, t, s }); break; }
        case 'typedef': case 'func': case 'param': case 'class': case 'fwd': case 'covergroup': this.declare(i, sc); break;
        case 'clocking': { const c = { k: 'clocking', d: i, sc, cb: null }; sc.put(i.name, c, i.pos); if (!proto) (sc.cbs ??= []).push(c); break; }
        case 'modport': sc.put(i.name, { k: 'modport' }, i.pos); break;
        default: rest.push(i);
      }
      return rest;
    }
    build(d, name, conns, params, psc, pos) { // one instance of a module or interface
      if ((this.depth = (this.depth ?? 0) + 1) > 30) bad(`"${d.name}" contains itself.`, pos);
      const sc = new Scope(this.unit, 'module', new FCtx(null)), inst = { def: d, name, sc, sigs: new Map(), kids: [] }, K = this.K; sc.path = name; sc.auto = d.auto;
      const given = new Map(), late = []; params.forEach((p, i) => { const q = p.n ? d.params.find(x => x.name === p.n) : d.params[i]; if (!q) bad(`${d.name} has no parameter ${p.n ? `"${p.n}"` : 'number ' + (i + 1)}.`, p.pos ?? pos); given.set(q.name, q.type ? { t: this.maybeType(p.e, psc) } : this.ex(p.e, psc)); });
      const ord = conns.filter(c => !c.n && !c.star); if (ord.length > d.ports.length) bad(`${d.name} has ${d.ports.length} port${d.ports.length === 1 ? '' : 's'}, but this connects ${ord.length}.`, pos);
      for (const c of conns) if (c.n && !d.ports.some(p => p.name === c.n)) bad(`${d.name} has no port called "${c.n}".`, c.pos, `Its ports: ${d.ports.map(p => p.name).join(', ')}`);
      const star = conns.some(c => c.star), isSig = [];
      d.ports.forEach((p, i) => {
        const c = conns.find(c => c.n === p.name) ?? (ord[i] ?? null), e = c ? c.e : star ? { k: 'id', n: p.name, pos } : null, ifc = p.iface && this.mods.get(p.iface.n)?.kind === 'interface';
        if (ifc) { if (!e) bad(`The interface port "${p.name}" of ${d.name} isn't connected.`, pos); const x = this.ex(e, psc); if (!x.inst || x.inst.def.name !== p.iface.n) bad(`The port "${p.name}" needs an instance of ${p.iface.n}.`, e.pos); sc.put(p.name, { k: 'inst', inst: x.inst }, p.pos); return; }
        if (!e) return; const save = this.reads; this.reads = null; const x = this.ex(e, psc); this.reads = save; isSig.push([p, x, e]);
      });
      const pre = new Map(); for (const [p, x] of isSig) { const s = x.sig && !x.bit && x.root ? x.sig(null) : null; if (s && isInt(x.t)) pre.set(p.name, s); }
      // A port tied straight to a signal of the same width shares it; anything else gets a continuous copy.
      const rest = (() => { for (const [n, s] of pre) { const p = d.ports.find(p => p.name === n); let t = null; try { t = this.dimmed(this.type(p.t, sc), p.dims, sc); } catch { t = null; } if (t && t.w === s.t.w) sc.m.set(n, { k: 'sig', sig: s, t }); } return this.members(d, sc, given, false); })();
      for (const [p, x, e] of isSig) { const s = sc.m.get(p.name).sig; if (x.sig && !x.bit && s === x.sig(null)) continue; if (p.dir === 'output') { if (!x.L) bad(`The output "${p.name}" needs a signal to drive.`, e.pos); const c = this.conv(new X(s.t, () => s.v), x.t, e.pos); late.push(() => K.comb(() => x.L.set(null, c(null)), [s])); } else { this.reads = new Set(); const c = this.conv(this.ex(e, psc), s.t, e.pos), rs = [...this.reads]; this.reads = null; late.push(() => K.comb(() => K.set(s, c(null)), rs)); } }
      for (const [n, s] of sc.m) if (s.k === 'sig') inst.sigs.set(n, s.sig);
      for (const c of sc.cbs ?? []) { c.cb = this.clkBuild(c.d, sc); c.cb.sig = n => sc.m.get(n).sig; }
      for (const i of rest) if (i.k === 'inst') { const m = this.mods.get(i.mod); if (!m) bad(`There is no module or interface called "${i.mod}".`, i.pos, didYouMean({ m: this.mods, up: null }, i.mod)); const k = this.build(m, `${name}.${i.name}`, i.conns, i.params, sc, i.pos); inst.kids.push(k); sc.put(i.name, { k: 'inst', inst: k }, i.pos); }
      for (const i of rest) this.modItem(i, sc, d);
      this.starts.push(...late); this.depth--; return inst;
    }
    modItem(i, sc, d) {
      const K = this.K, F = () => { const f = new FCtx(null); return f; };
      switch (i.k) {
        case 'inst': return;
        case 'vinit': { const f = this.init(i.i, i.t, sc); this.inits.push(() => { i.s.v = f(frame(0, null, null)); if (i.s.hist) i.s.hist = [[-1, i.s.v]]; }); return; }
        case 'assign': { this.reads = new Set(); const x = this.lhsR(i.l, sc), v = this.conv(this.ex(i.r, sc, x.t), x.t, i.r.pos), rs = [...this.reads]; this.reads = null; this.starts.push(() => K.comb(() => x.L.set(null, v(null)), rs)); return; }
        case 'initial': case 'final': { const G = F(), b = this.st(i.body, new Scope(sc, 'block', G)) ?? { f: () => {} }; if (i.k === 'final') { (this.finals ??= []).push(() => b.f(frame(G.n, null, null))); return; } this.starts.push(() => K.spawn((function* () { const fr = frame(G.n, null, null); if (b.b) yield* b.f(fr); else b.f(fr); })())); return; }
        case 'always': {
          const G = F(), s = new Scope(sc, 'block', G), kind = i.kind; let body = i.body; const star = body.k === 'timed' && body.ev.k === 'star';
          if (kind === 'always_comb' || kind === 'always_latch' || star) {
            if (star) body = body.body; G.comb = star ? 'always @*' : kind; this.reads = new Set(); const b = this.st(body, s) ?? { f: () => {} }, rs = [...this.reads]; this.reads = null; if (b.b) bad(`${G.comb} can't wait.`, i.pos); const fr = frame(G.n, null, null); this.starts.push(() => K.comb(() => { b.f(fr); }, rs)); return;
          }
          if (kind === 'always_ff' && !(body.k === 'timed' && body.ev.k === 'events')) bad('always_ff needs a clock edge, such as always_ff @(posedge clk).', i.pos);
          const b = this.st(body, s); if (!b?.b) bad('This always block never waits, so time could never move on.', i.pos, 'Add a clock edge, such as always @(posedge clk), or use always_comb.');
          this.starts.push(() => K.spawn((function* () { const fr = frame(G.n, null, null); for (;;) { K.tick(i.pos); yield* b.f(fr); } })())); return;
        }
      }
      bad('This doesn\'t belong directly inside a module.', i.pos);
    }
    lhsR(a, sc) { const x = this.ex(a, sc); if (!x.L) bad('This can\'t be driven.', a.pos); if (x.sig && this.reads) this.reads.delete(x.sig(null)); return x; }

    // Compile everything reachable, so mistakes show up before the run instead of halfway through it.
    checkAll() {
      const scan = m => { for (const s of m.values()) if (s.k === 'class' && !s.def.params.length) this.spec(s, null, null, s.def.pos); };
      scan(this.unit.m); for (const p of this.pkgs.values()) scan(p.m);
      let i = 0, j = 0; while (i < this.specs.length || j < this.funcs.length) { while (i < this.specs.length) { const s = this.lay(this.specs[i++]); for (const p of s.props) this.pt(p); for (const x of s.sc.m.values()) { if (x.k === 'box') this.pt(x); if (x.k === 'typedef') this.asType(x, s.pos, s.name); } if (!s.def.virt || s.own.has('new')) this.ctor(s); } while (j < this.funcs.length) { const f = this.funcs[j++]; if (!f.done && !f.d.m.pure && f.sc.kind !== 'proto') this.body(f); } }
    }
    start(tops) {
      for (const t of tops) { const d = this.mods.get(t); if (!d) bad(`There is no module called "${t}".`, null); this.top ??= []; this.top.push(this.build(d, t, [], [], this.unit, d.pos)); }
      this.checkAll(); this.live = true; for (let i = 0; i < this.inits.length; i++) this.inits[i](); for (const f of this.starts) f();
    }
  }
  FS.Compiler = Compiler; FS.X = X; FS.constX = constX; FS.newFrame = frame; FS.isIntT = isInt;
}
