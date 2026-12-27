// Recursive-descent parser. AST nodes are plain objects {k: kind, pos, ...}.
{
  const LATER = { // valid SystemVerilog that this simulator doesn't run
    property: 'Assertions (SVA)', sequence: 'Assertions (SVA)', assume: 'Assertions (SVA)', cover: 'Assertions (SVA)', expect: 'Assertions (SVA)',
    program: 'Program blocks', bind: 'bind', checker: 'Checkers', union: 'Unions', randsequence: 'randsequence', primitive: 'Primitives', force: 'force', release: 'release', alias: 'alias', specify: 'specify blocks', wait_order: 'wait_order', generate: 'generate blocks', genvar: 'generate blocks',
  };
  const PREC = { '||': 2, '&&': 3, '|': 4, '^': 5, '~^': 5, '^~': 5, '&': 6, '==': 7, '!=': 7, '===': 7, '!==': 7, '==?': 7, '!=?': 7, '<': 8, '<=': 8, '>': 8, '>=': 8, '<<': 9, '>>': 9, '<<<': 9, '>>>': 9, '+': 10, '-': 10, '*': 11, '/': 11, '%': 11, '**': 12 };
  const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '<<<=', '>>>=']);
  const INTS = { bit: [1, false, false], logic: [1, false, true], reg: [1, false, true], byte: [8, true, false], shortint: [16, true, false], int: [32, true, false], longint: [64, true, false], integer: [32, true, true], time: [64, false, true] };

  class Parser {
    constructor(toks) { this.k = toks; this.i = 0; this.last = toks.at(-1)?.pos; toks.push({ t: 'eof', v: 'the end of the file', pos: this.last }); }
    get c() { return this.k[this.i]; }
    la(n = 1) { return this.k[Math.min(this.i + n, this.k.length - 1)]; }
    is(v) { const c = this.k[this.i]; return c.v === v && (c.t === 'op' || c.t === 'kw'); }
    isAt(n, v) { const c = this.la(n); return c.v === v && (c.t === 'op' || c.t === 'kw'); }
    eat(v) { if (this.is(v)) return this.k[this.i++]; return null; }
    shown(t) { return t.t === 'str' ? `"${t.v}"` : t.t === 'num' ? 'a number' : t.t === 'eof' ? t.v : `"${t.v}"`; }
    err(msg, pos = this.c.pos, hint) { throw new FS.SimError(msg, pos, hint); }
    need(v, why) {
      if (this.is(v)) return this.k[this.i++];
      const prev = this.k[this.i - 1];
      if (v === ';' && prev) this.err('A semicolon is missing at the end of this line.', prev.pos, `I expected ; before ${this.shown(this.c)}.`);
      this.later(); this.err(`I expected "${v}"${why ? ' ' + why : ''} but found ${this.shown(this.c)}.`);
    }
    later() { const c = this.c; if (c.t === 'kw' && LATER[c.v]) throw new FS.Unsupported(`${LATER[c.v]} are valid SystemVerilog, but this simulator doesn't run them yet.`.replace(/^(bind|force|release|alias|randsequence|wait_order) are/, '$1 is').replace('run them', 'support them'), c.pos); }
    id(what = 'a name') { const c = this.c; if (c.t === 'id') { this.i++; return c.v; } if (c.t === 'kw') this.err(`"${c.v}" is a SystemVerilog keyword, so it can't be used as ${what}.`); this.err(`I expected ${what} but found ${this.shown(c)}.`); }
    label(name, end) { if (this.eat(':')) { const p = this.c.pos, l = this.is('new') ? (this.i++, 'new') : this.id('the closing name'); if (name && l !== name) this.err(`This ${end} says "${l}", but it closes "${name}".`, p); } }
    list(f, end) { const r = []; if (this.is(end)) return r; do r.push(f()); while (this.eat(',')); return r; }

    // --- top level
    file() { const r = []; while (this.c.t !== 'eof') { if (this.eat(';')) continue; const d = this.item('unit'); if (d) r.push(...[].concat(d)); } return r; }
    item(where) {
      const c = this.c, pos = c.pos;
      switch (c.t === 'kw' ? c.v : '') {
        case 'module': case 'interface': return this.module(c.v);
        case 'package': { this.i++; const name = this.id(), items = []; this.need(';'); while (!this.eat('endpackage')) { if (this.eat(';')) continue; if (this.c.t === 'eof') this.err(`The package "${name}" never ends.`, pos, 'Add endpackage.'); items.push(...[].concat(this.item('package') ?? [])); } this.label(name, 'endpackage'); return { k: 'package', name, items, pos }; }
        case 'import': { this.i++; const l = this.list(() => { const p = this.c.pos, pkg = this.id('a package name'); this.need('::'); const n = this.eat('*') ? '*' : this.id(); return { k: 'import', pkg, n, pos: p }; }, ';'); this.need(';'); return l; }
        case 'virtual': if (this.isAt(1, 'class')) { this.i++; return this.cls(true, pos); } break;
        case 'class': return this.cls(false, pos);
        case 'covergroup': return this.covergroup();
        case 'typedef': return this.typedef();
        case 'function': case 'task': return this.func({});
        case 'extern': this.err('extern belongs inside a class here.');
        case 'localparam': case 'parameter': { const l = this.params(); this.need(';'); return l; }
      }
      if (c.t === 'op' && c.v === '$') this.err('Unexpected $.');
      this.later();
      if (where !== 'unit' || this.isDecl()) return this.decl({ stat: true });
      this.err(c.t === 'kw' && /^end/.test(c.v) ? `This ${c.v} has nothing to close.` : `I didn't expect ${this.shown(c)} here.`, pos, 'Outside of modules, packages and classes only declarations are allowed.');
    }
    typedef() {
      const pos = this.c.pos; this.need('typedef');
      if (this.eat('class')) { const n = this.id(); this.need(';'); return { k: 'fwd', name: n, pos }; }
      const t = this.type(), name = this.id('a type name'), dims = this.dims(); this.need(';');
      return { k: 'typedef', name, t: dims.length ? { k: 'dims', t, dims, pos } : t, pos };
    }
    params() { // after 'parameter' or 'localparam'
      const local = this.c.v === 'localparam'; this.i++; const r = [];
      if (this.eat('type')) { do { const pos = this.c.pos, name = this.id(); this.need('='); r.push({ k: 'param', type: true, name, local, d: this.type(), pos }); } while (this.eat(',') && this.c.t === 'id'); return r; }
      let t = null; if (!(this.c.t === 'id' && this.isAt(1, '='))) t = this.type(true);
      do { const pos = this.c.pos, name = this.id(); this.dims(); this.need('='); r.push({ k: 'param', name, t, local, d: this.expr(), pos }); } while (this.is(',') && this.la().t === 'id' && this.isAt(2, '=') && ++this.i);
      return r;
    }
    paramPorts() { // #( ... )
      const r = []; if (!this.eat('#')) return r; this.need('(');
      let type = false, t = null;
      if (!this.is(')')) do {
        this.eat('parameter') || this.eat('localparam');
        if (this.eat('type')) type = true; else if (this.c.t === 'id' && (this.isAt(1, '=') || this.isAt(1, ',') || this.isAt(1, ')'))) { /* keeps the previous kind */ } else { type = false; t = this.type(true); }
        const pos = this.c.pos, name = this.id('a parameter name'); this.dims();
        r.push({ k: 'param', name, type, t, d: this.eat('=') ? (type ? this.type() : this.expr()) : null, pos });
      } while (this.eat(','));
      this.need(')'); return r;
    }

    // --- modules and interfaces
    module(kind) {
      const pos = this.c.pos; this.i++; const auto = !!this.eat('automatic'); if (!auto) this.eat('static');
      const name = this.id(`the ${kind}'s name`), end = 'end' + kind, items = []; const imps = [];
      while (this.is('import')) imps.push(...this.item('unit'));
      const params = this.paramPorts(), ports = [];
      if (this.eat('(')) {
        let dir = 'inout', t = null, iface = null;
        if (!this.is(')')) do {
          const p = this.c.pos; let d = null;
          for (const x of ['input', 'output', 'inout', 'ref']) if (this.eat(x)) d = x;
          if (d) { dir = d; iface = null; t = null; }
          if (!d && this.c.t === 'id' && (this.la().t === 'id' || this.isAt(1, '.'))) { // interface port, or a typedef'd one
            const n = this.id(); let mp = null; if (this.eat('.')) mp = this.id('a modport name'); iface = { n, mp }; t = { k: 'name', path: [{ n }], pos: p };
            ports.push({ name: this.id('a port name'), iface, t, dir, dims: this.dims(), pos: p }); continue;
          }
          if (d || !(this.c.t === 'id')) { this.eat('wire') || this.eat('var'); t = this.c.t === 'id' && !(this.la().t === 'id') ? { k: 'int', w: 1, s: false, f: true, dims: [], pos: p } : this.type(true); iface = null; }
          ports.push({ name: this.id('a port name'), iface, t, dir, dims: this.dims(), d: this.eat('=') ? this.expr() : null, pos: p });
        } while (this.eat(','));
        this.need(')', 'to close the port list');
      }
      this.need(';');
      while (!this.eat(end)) {
        if (this.eat(';')) continue;
        if (this.c.t === 'eof') this.err(`The ${kind} "${name}" never ends.`, pos, `Add ${end}.`);
        items.push(...[].concat(this.modItem() ?? []));
      }
      this.label(name, end);
      return { k: 'module', auto, kind, name, params, ports, items: [...imps, ...items], pos };
    }
    modItem() {
      const c = this.c, pos = c.pos;
      if (c.t === 'kw') switch (c.v) {
        case 'always': case 'always_comb': case 'always_ff': case 'always_latch': this.i++; return { k: 'always', kind: c.v, body: this.stmt(), pos };
        case 'initial': case 'final': this.i++; return { k: c.v, body: this.stmt(), pos };
        case 'assign': { this.i++; if (this.eat('#')) this.prim(); const l = this.list(() => { const l = this.lval(), p = this.c.pos; this.need('='); return { k: 'assign', l, r: this.expr(), pos: p }; }, ';'); this.need(';'); return l; }
        case 'modport': { this.i++; const l = this.list(() => { const name = this.id(); this.need('('); let dir = 'input'; const ps = this.list(() => { for (const d of ['input', 'output', 'inout', 'ref', 'import', 'clocking']) if (this.eat(d)) dir = d; this.eat('task') || this.eat('function'); return { dir, n: this.id() }; }, ')'); this.need(')'); return { k: 'modport', name, ps, pos }; }, ';'); this.need(';'); return l; }
        case 'clocking': return this.clocking();
        case 'default': if (this.isAt(1, 'clocking')) { this.i++; return this.clocking(true); } break;
        case 'assert': this.later(); this.err('Assertions outside a block are not supported here yet.');
        case 'wire': case 'tri': case 'var': case 'logic': case 'reg': case 'bit': return this.decl({ net: c.v === 'wire' || c.v === 'tri' });
      }
      if (c.t === 'id' && (this.isAt(1, '#') || this.la().t === 'id')) { // instance: name #(params) inst (ports);
        const save = this.i, mod = this.id(); let params = [];
        if (this.eat('#')) { this.need('('); params = this.conns(true); }
        if (this.c.t === 'id' && this.isAt(1, '(')) {
          const insts = this.list(() => { const p = this.c.pos, name = this.id('an instance name'); this.need('('); return { k: 'inst', mod, params, name, conns: this.conns(), pos: p }; }, ';');
          this.need(';'); return insts;
        }
        this.i = save;
      }
      return this.item('module');
    }
    conns() { const r = this.list(() => { const pos = this.c.pos; if (this.eat('.*')) return { star: true, pos }; if (this.eat('.')) { const n = this.id(); if (!this.eat('(')) return { n, e: { k: 'id', n, pos }, pos }; const e = this.is(')') ? null : this.exprOrType(); this.need(')'); return { n, e, pos }; } return { e: this.exprOrType(), pos }; }, ')'); this.need(')'); return r; }

    // --- types
    dims() { // [a:b] [n] [$] [] [type]
      const r = [];
      while (this.is('[')) {
        const pos = this.c.pos; this.i++;
        if (this.eat(']')) { r.push({ dyn: true, pos }); continue; }
        if (this.is('$')) { this.i++; const max = this.eat(':') ? this.expr() : null; this.need(']'); r.push({ q: true, max, pos }); continue; }
        if (this.eat('*')) { this.need(']'); r.push({ key: { k: 'int', w: 32, s: true, f: false, dims: [], pos }, pos }); continue; }
        if ((this.c.t === 'kw' && (INTS[this.c.v] || this.c.v === 'string')) || (this.c.t === 'id' && this.isAt(1, ']') && !/^[A-Z][A-Z0-9_]*$/.test(this.c.v) && this.typeNames?.has(this.c.v))) { const key = this.type(); this.need(']'); r.push({ key, pos }); continue; }
        const a = this.expr(); if (this.eat(':')) r.push({ a, b: this.expr(), pos }); else r.push({ n: a, pos }); this.need(']');
      }
      return r;
    }
    type(implicit = false) {
      const c = this.c, pos = c.pos;
      if (c.t === 'kw') {
        if (INTS[c.v]) { this.i++; const [w, s0, f] = INTS[c.v]; let s = s0; if (this.eat('signed')) s = true; else if (this.eat('unsigned')) s = false; return { k: 'int', w, s, f, dims: ['bit', 'logic', 'reg'].includes(c.v) ? this.dims() : [], pos, name: c.v }; }
        switch (c.v) {
          case 'signed': case 'unsigned': if (implicit) { this.i++; return { k: 'int', w: 1, s: c.v === 'signed', f: true, dims: this.dims(), pos }; } break;
          case 'string': this.i++; return { k: 'string', pos }; case 'void': this.i++; return { k: 'void', pos };
          case 'real': case 'realtime': case 'shortreal': this.i++; return { k: 'real', pos };
          case 'event': this.i++; return { k: 'event', pos }; case 'chandle': this.i++; return { k: 'chandle', pos };
          case 'virtual': { this.i++; this.eat('interface'); const n = this.id('an interface name'); if (this.eat('#')) { this.need('('); this.conns(); } const mp = this.eat('.') ? this.id('a modport name') : null; return { k: 'vif', n, mp, pos }; }
          case 'enum': {
            this.i++; const base = this.is('{') ? null : this.type(true); this.need('{');
            const m = this.list(() => { const p = this.c.pos, n = this.id('a value name'); let cnt = null; if (this.eat('[')) { cnt = this.expr(); this.need(']'); } return { n, cnt, v: this.eat('=') ? this.expr() : null, pos: p }; }, '}'); this.need('}'); return { k: 'enum', base, m, pos, dims: this.dims() };
          }
          case 'struct': {
            this.i++; const packed = !!this.eat('packed'); const s = !!this.eat('signed'); this.eat('unsigned'); this.need('{'); const f = [];
            while (!this.eat('}')) { const rnd = this.eat('rand') || this.eat('randc'); const t = this.type(); do f.push({ n: this.id('a field name'), t, dims: this.dims(), rnd: !!rnd, d: this.eat('=') ? this.expr() : null }); while (this.eat(',')); this.need(';'); }
            return { k: 'struct', packed, s, f, dims: packed ? this.dims() : [], pos };
          }
          case 'type': this.i++; this.need('('); { const e = this.exprOrType(); this.need(')'); return { k: 'typeof', e, pos }; }
        }
        this.later(); this.err(`I expected a type but found ${this.shown(c)}.`);
      }
      if (c.t === 'id') { const path = this.path(); return { k: 'name', path, dims: this.is('[') ? this.dims() : [], pos }; }
      if (implicit && this.is('[')) return { k: 'int', w: 1, s: false, f: true, dims: this.dims(), pos };
      if (implicit) return null;
      this.err(`I expected a type but found ${this.shown(c)}.`);
    }
    path() { // a::b#(..)::c
      const r = [];
      do { const pos = this.c.pos, n = this.id(); let args = null; if (this.is('#') && this.isAt(1, '(')) { this.i += 2; args = this.conns(); } r.push({ n, args, pos }); } while (this.is('::') && this.la().t === 'id' && ++this.i);
      return r;
    }
    exprOrType() {
      const c = this.c;
      if (c.t === 'kw' && (INTS[c.v] || ['string', 'virtual', 'real', 'event', 'struct', 'enum', 'void'].includes(c.v)) && !this.isAt(1, "'")) return { k: 'typeexpr', t: this.type(), pos: c.pos };
      if (c.t === 'id' && this.isAt(1, '#')) { const s = this.i, t = this.type(); if (this.is(')') || this.is(',')) return { k: 'typeexpr', t, pos: c.pos }; this.i = s; }
      return this.expr();
    }
    // Is this statement a declaration? Looks ahead over "a::b#(...)[..]" for a following name.
    isDecl() {
      const c = this.c;
      if (c.t === 'kw') return !!INTS[c.v] || ['string', 'real', 'realtime', 'shortreal', 'event', 'enum', 'struct', 'virtual', 'const', 'static', 'automatic', 'var', 'chandle', 'typedef', 'parameter', 'localparam', 'wire', 'union', 'void'].includes(c.v) && !(c.v === 'void' && this.isAt(1, "'"));
      if (c.t !== 'id') return false;
      let j = this.i; const at = (n, v) => this.k[n]?.v === v && this.k[n].t === 'op';
      const skip = (o, e) => { let d = 0; do { if (at(j, o) || (o === '(' && at(j, "'{"))) d += at(j, o) ? 1 : 0; else if (at(j, e)) d--; if (this.k[j].t === 'eof') return false; j++; } while (d); return true; };
      for (;;) {
        if (this.k[j]?.t !== 'id') return false; j++;
        if (at(j, '#')) { j++; if (!at(j, '(') || !skip('(', ')')) return false; }
        if (at(j, '::')) { j++; continue; } break;
      }
      while (at(j, '[')) if (!skip('[', ']')) return false;
      return this.k[j]?.t === 'id' && [';', '=', ',', '['].some(v => at(j + 1, v));
    }
    decl(mods = {}) { // type a = x, b[3];
      const pos = this.c.pos; if (this.is('typedef')) return this.typedef();
      if (this.is('parameter') || this.is('localparam')) { const l = this.params(); this.need(';'); return l; }
      for (;;) { if (this.eat('const')) mods.const = true; else if (this.eat('static')) mods.stat = true; else if (this.eat('automatic')) mods.auto = true; else if (this.eat('var')); else if (this.eat('wire') || this.eat('tri')) mods.net = true; else break; }
      const t = mods.net && this.c.t === 'id' && !(this.la().t === 'id') ? { k: 'int', w: 1, s: false, f: true, dims: [], pos } : this.type(true) ?? { k: 'int', w: 1, s: false, f: true, dims: [], pos };
      if (t.k === 'void') this.err('A variable can\'t have the type void.', pos);
      const r = [];
      do { const p = this.c.pos, name = this.id('a variable name'), dims = this.dims(); r.push({ k: 'var', name, t, dims, init: this.eat('=') ? this.expr() : null, ...mods, pos: p }); } while (this.eat(','));
      if (r.length && this.is('(')) this.err(`"${this.shown(this.c)}" doesn't fit here.`, this.c.pos, 'Module instances go directly inside a module, not inside a block or class.');
      this.need(';'); return r;
    }

    // --- classes
    cls(virt, pos) {
      this.need('class'); this.eat('automatic'); const name = this.id('a class name'), params = this.paramPorts(); let base = null, bargs = null;
      if (this.eat('extends')) { base = { k: 'name', path: this.path(), dims: [], pos: this.k[this.i - 1].pos }; if (this.eat('(')) { bargs = this.list(() => this.expr(), ')'); this.need(')'); } }
      if (this.is('implements')) throw new FS.Unsupported('Interface classes are valid SystemVerilog, but this simulator doesn\'t support them.', this.c.pos);
      this.need(';'); const items = [];
      while (!this.eat('endclass')) {
        if (this.eat(';')) continue;
        if (this.c.t === 'eof') this.err(`The class "${name}" never ends.`, pos, 'Add endclass. A missing end, endfunction or endtask inside the class can also cause this.');
        items.push(...[].concat(this.clsItem() ?? []));
      }
      this.label(name, 'endclass');
      return { k: 'class', name, params, base, bargs, items, virt, pos };
    }
    clsItem() {
      const m = {}, pos = this.c.pos;
      for (;;) {
        const c = this.c; if (c.t !== 'kw') break;
        if (c.v === 'virtual' && !(this.isAt(1, 'function') || this.isAt(1, 'task') || this.isAt(1, 'protected') || this.isAt(1, 'local'))) break;
        if (['local', 'protected', 'static', 'virtual', 'pure', 'extern', 'const', 'rand', 'randc', 'automatic'].includes(c.v)) { m[c.v] = true; this.i++; } else break;
      }
      const c = this.c;
      if (c.v === 'function' || c.v === 'task') return this.func(m);
      if (c.v === 'constraint') {
        this.i++; const name = this.id('a constraint name'); if (m.extern || this.eat(';')) throw new FS.Unsupported('Constraints written outside the class are not supported here yet.', c.pos);
        return { k: 'constraint', name, body: this.cblock(), pos: c.pos };
      }
      if (c.v === 'covergroup') return this.covergroup();
      if (c.v === 'class') this.err('Classes inside classes are not supported here.');
      if (c.v === 'typedef') return this.typedef();
      if (c.v === 'parameter' || c.v === 'localparam') { const l = this.params(); this.need(';'); return l; }
      this.later();
      if (c.t === 'kw' && /^end/.test(c.v)) this.err(`This ${c.v} doesn't match anything here.`, pos, 'An "end" too many, or a "begin" too few?');
      if (!this.isDecl()) this.err(`I didn't expect ${this.shown(c)} directly inside a class.`, pos, 'Statements must be inside a function or task.');
      return this.decl({ rand: m.rand ? 'rand' : m.randc ? 'randc' : null, stat: m.static, const: m.const, prot: m.protected ? 'protected' : m.local ? 'local' : null });
    }
    func(m) {
      const pos = this.c.pos, task = this.c.v === 'task', end = task ? 'endtask' : 'endfunction'; this.i++;
      const auto = !!this.eat('automatic'); if (!auto) this.eat('static'); let ret = null, cls = null, name;
      if (!task && !this.is('new')) { // the return type is optional
        const n = this.c.t === 'id' && (this.isAt(1, '(') || this.isAt(1, ';') || (this.isAt(1, '::') && (this.isAt(2, 'new') || (this.la(2).t === 'id' && (this.isAt(3, '(') || this.isAt(3, ';'))))));
        if (!n) ret = this.type(true); ret ??= n ? { k: 'int', w: 1, s: false, f: true, dims: [], pos } : { k: 'void', pos };
      }
      if (this.eat('new')) name = 'new'; else { name = this.id(`the ${task ? 'task' : 'function'}'s name`); if (this.eat('::')) { cls = name; name = this.eat('new') ? 'new' : this.id(); } }
      const args = []; let dir = 'input', t = null;
      if (this.eat('(')) {
        if (!this.is(')')) do {
          let d = null, cst = !!this.eat('const'); const p = this.c.pos;
          for (const x of ['input', 'output', 'inout', 'ref']) if (this.eat(x)) d = x;
          if (d) { dir = d; }
          this.eat('var');
          if (!(this.c.t === 'id' && (this.isAt(1, ',') || this.isAt(1, ')') || this.isAt(1, '='))) || (d && !t)) t = this.c.t === 'id' && (this.isAt(1, ',') || this.isAt(1, ')')) ? { k: 'int', w: 1, s: false, f: true, dims: [], pos: p } : this.type(true);
          args.push({ n: this.id('an argument name'), t, dims: this.dims(), dir, cst, d: this.eat('=') ? this.expr() : null, pos: p });
        } while (this.eat(','));
        this.need(')', 'to close the argument list');
      }
      this.need(';'); const f = { k: 'func', auto, name, cls, task, ret, args, body: null, m, pos };
      if (m.pure || m.extern) return f;
      const body = [];
      while (!this.eat(end)) {
        if (this.c.t === 'eof' || (this.c.t === 'kw' && /^end(class|module|package|function|task)$/.test(this.c.v))) this.err(`The ${task ? 'task' : 'function'} "${name}" is missing its ${end}.`, pos, `I reached ${this.shown(this.c)} first. A "begin" without an "end" can also cause this.`);
        if (this.is('end')) this.err(`This "end" has no matching "begin" in ${name}.`);
        body.push(this.stmt());
      }
      this.label(name, end); f.body = { k: 'block', body, pos }; f.end = this.k[this.i - 1].pos; return f;
    }

    // --- constraints
    cblock() { this.need('{'); const r = []; while (!this.eat('}')) { if (this.eat(';')) continue; r.push(this.citem()); } return r; }
    citem() {
      const pos = this.c.pos;
      if (this.eat('solve')) { const a = this.list(() => this.expr(), 'before'); this.need('before'); const b = this.list(() => this.expr(), ';'); this.need(';'); return { k: 'solve', a, b, pos }; }
      if (this.eat('if')) { this.need('('); const c = this.expr(); this.need(')'); const a = this.cset(), b = this.eat('else') ? this.cset() : null; return { k: 'cif', c, a, b, pos }; }
      if (this.eat('foreach')) { this.need('('); const n = this.id(); this.need('['); const v = this.id(); if (this.is(',') || this.isAt(1, '[')) throw new FS.Unsupported('foreach in a constraint takes one index here.', pos); this.need(']'); this.need(')'); return { k: 'ceach', n, v, body: this.cset(), pos }; }
      if (this.eat('unique')) { this.need('{'); const l = this.list(() => this.expr(), '}'); this.need('}'); this.need(';'); return { k: 'cuniq', l, pos }; }
      const soft = !!this.eat('soft'), e = this.expr();
      if (this.eat('->')) return { k: 'cif', c: e, a: this.cset(), b: null, pos };
      if (this.eat('dist')) { this.need('{'); const l = this.list(() => { const r = this.range(); let w = null, each = true; if (this.eat(':=')) w = this.expr(); else if (this.eat(':/')) { w = this.expr(); each = false; } return { r, w, each }; }, '}'); this.need('}'); this.need(';'); return { k: 'dist', e, l, pos, soft }; }
      this.need(';'); return { k: 'cexpr', e, soft, pos };
    }
    cset() { return this.is('{') ? this.cblock() : [this.citem()]; }
    range() { if (this.is('[')) { this.i++; const lim = () => this.eat('$') ? { k: 'dollar', pos: this.c.pos } : this.expr(); const a = lim(); this.need(':'); const b = lim(); this.need(']'); return { a, b }; } return { e: this.expr() }; }

    // --- statements
    stmt() {
      const c = this.c, pos = c.pos;
      if (c.t === 'id' && this.isAt(1, ':') && !this.isAt(2, ':')) { this.i += 2; const s = this.stmt(); s.label = c.v; return s; }
      if (c.t === 'kw') switch (c.v) {
        case 'begin': { this.i++; let label = this.eat(':') ? this.id() : null; const body = []; while (!this.eat('end')) { if (this.c.t === 'eof' || (this.c.t === 'kw' && /^(end(class|module|package|function|task|case|interface)|join)/.test(this.c.v))) this.err('This "begin" has no matching "end".', pos, `I reached ${this.shown(this.c)} first.`); body.push(this.stmt()); } this.label(label, 'end'); return { k: 'block', body, label, pos }; }
        case 'fork': { this.i++; const label = this.eat(':') ? this.id() : null; const decls = [], body = []; while (!this.is('join') && !this.is('join_any') && !this.is('join_none')) { if (this.c.t === 'eof' || (this.c.t === 'kw' && /^end/.test(this.c.v))) this.err('This fork has no join.', pos, 'End it with join, join_any or join_none.'); (this.isDecl() ? decls : body).push(this.stmt()); } const kind = this.c.v; this.i++; this.label(label, kind); return { k: 'fork', decls, body, kind, label, pos }; }
        case 'unique': case 'unique0': case 'priority': this.i++; return this.stmt();
        case 'if': { this.i++; this.need('(', 'after if'); const e = this.expr(); this.need(')'); const a = this.stmt(), b = this.eat('else') ? this.stmt() : null; return { k: 'if', c: e, a, b, pos }; }
        case 'case': case 'casez': case 'casex': {
          this.i++; this.need('('); const e = this.expr(); this.need(')'); const ins = !!this.eat('inside'), items = [];
          while (!this.eat('endcase')) { if (this.c.t === 'eof') this.err('This case has no endcase.', pos); if (this.eat('default')) { this.eat(':'); items.push({ d: true, s: this.stmt() }); continue; } const l = this.list(() => ins ? this.range() : { e: this.expr() }, ':'); this.need(':', 'after the case value'); items.push({ l, s: this.stmt() }); }
          return { k: 'case', kind: c.v, e, ins, items, pos };
        }
        case 'for': {
          this.i++; this.need('('); let init = [];
          if (!this.is(';')) { if (this.isDecl()) { this.eat('automatic'); const t = this.type(); do { const p = this.c.pos, name = this.id(); this.need('='); init.push({ k: 'var', auto: true, name, t, dims: [], init: this.expr(), pos: p }); } while (this.eat(',')); } else init = this.list(() => this.simple(), ';'); }
          this.need(';'); const cond = this.is(';') ? null : this.expr(); this.need(';'); const step = this.list(() => this.simple(), ')'); this.need(')');
          return { k: 'for', init, c: cond, step, body: this.stmt(), pos };
        }
        case 'foreach': { this.i++; this.need('('); let e = { k: 'id', n: this.id(), pos: this.k[this.i - 1].pos }; for (;;) { if (this.eat('.')) { e = { k: 'mem', e, n: this.id(), pos }; continue; } if (!this.is('[')) break; let d = 0, j = 0; do { d += this.isAt(j, '[') ? 1 : this.isAt(j, ']') ? -1 : 0; j++; } while (d && j < 60); if (!this.isAt(j, '.')) break; this.i++; const i = this.expr(); this.need(']'); e = { k: 'idx', e, i, pos }; } this.need('['); const vars = this.list(() => this.is(',') ? null : { n: this.id('an index name'), pos: this.k[this.i - 1].pos }, ']'); this.need(']'); this.need(')'); return { k: 'foreach', e, vars, body: this.stmt(), pos }; }
        case 'while': { this.i++; this.need('('); const e = this.expr(); this.need(')'); return { k: 'while', c: e, body: this.stmt(), pos }; }
        case 'do': { this.i++; const body = this.stmt(); this.need('while'); this.need('('); const e = this.expr(); this.need(')'); this.need(';'); return { k: 'do', c: e, body, pos }; }
        case 'repeat': { this.i++; this.need('('); const n = this.expr(); this.need(')'); return { k: 'repeat', n, body: this.stmt(), pos }; }
        case 'forever': this.i++; return { k: 'forever', body: this.stmt(), pos };
        case 'return': { this.i++; const e = this.is(';') ? null : this.expr(); this.need(';'); return { k: 'return', e, pos }; }
        case 'break': case 'continue': this.i++; this.need(';'); return { k: c.v, pos };
        case 'disable': { this.i++; if (this.eat('fork')) { this.need(';'); return { k: 'disfork', pos }; } const n = this.id(); this.need(';'); return { k: 'disable', n, pos }; }
        case 'wait': { this.i++; if (this.eat('fork')) { this.need(';'); return { k: 'waitfork', pos }; } this.need('('); const e = this.expr(); this.need(')'); return { k: 'wait', e, body: this.eat(';') ? null : this.stmt(), pos }; }
        case 'assert': { this.i++; if (this.is('property')) this.later(); this.eat('final') || (this.eat('#') && this.i++); this.need('('); const e = this.expr(); this.need(')'); if (this.eat(';')) return { k: 'assert', e, pos }; const a = this.is('else') ? null : this.stmt(); return { k: 'assert', e, a, b: this.eat('else') ? this.stmt() : null, pos }; }
        case 'randcase': { this.i++; const items = []; while (!this.eat('endcase')) { const w = this.expr(); this.need(':'); items.push({ w, s: this.stmt() }); } return { k: 'randcase', items, pos }; }
        case 'void': this.i++; this.need("'"); this.need('('); { const e = this.expr(); this.need(')'); this.need(';'); return { k: 'expr', e, vd: true, pos }; }
        case 'else': this.err('This else has no if in front of it.', pos, 'If the "if" part has more than one statement, wrap them in begin and end.');
      }
      if (this.eat(';')) return { k: 'null', pos };
      if (this.is('#') || this.is('@') || this.is('@*')) { const ev = this.timing(); return { k: 'timed', ev, body: this.eat(';') ? null : this.stmt(), pos }; }
      if (this.eat('->') || this.eat('->>')) { const e = this.lval(); this.need(';'); return { k: 'trigger', e, pos }; }
      if (this.isDecl()) return { k: 'decl', d: [].concat(this.decl()), pos };
      this.later();
      if (c.t === 'kw' && /^(end|join)/.test(c.v)) this.err(`This "${c.v}" doesn't match anything here.`, pos);
      const s = this.simple(); this.need(';'); return s;
    }
    timing() {
      const pos = this.c.pos;
      if (this.eat('#')) { if (this.eat('(')) { const e = this.expr(); this.need(')'); return { k: 'delay', e, pos }; } return { k: 'delay', e: this.prim(), pos }; }
      if (this.eat('@*')) return { k: 'star', pos };
      this.need('@');
      if (this.eat('(')) { if (this.eat('*')) { this.need(')'); return { k: 'star', pos }; } const l = []; do l.push(this.evt()); while (this.eat('or') || this.eat(',')); this.need(')'); return { k: 'events', l, pos }; }
      return { k: 'events', l: [{ e: this.lval(true), pos }], pos };
    }
    evt() { const pos = this.c.pos, edge = this.eat('posedge') ? 'pos' : this.eat('negedge') ? 'neg' : this.eat('edge') ? 'both' : null; const e = this.expr(); return { edge, e, iff: this.eat('iff') ? this.expr() : null, pos }; }
    simple() { // assignment or call, without the semicolon
      const pos = this.c.pos;
      if (this.is('++') || this.is('--')) { const op = this.c.v; this.i++; return { k: 'op=', op: op[0], l: this.lval(), r: { k: 'num', v: { w: 32, s: true, v: 1 }, pos }, pos }; }
      const l = this.lval(), c = this.c;
      if (this.is('++') || this.is('--')) { this.i++; return { k: 'op=', op: c.v[0], l, r: { k: 'num', v: { w: 32, s: true, v: 1 }, pos }, pos }; }
      if (this.is('<=')) { this.i++; let dly = null; if (this.is('#')) dly = this.timing(); return { k: 'nba', l, r: this.expr(), dly, pos }; }
      if (c.t === 'op' && ASSIGN.has(c.v)) { this.i++; if (c.v === '=') { let ev = null; if (this.is('#') || this.is('@')) ev = this.timing(); return { k: 'set', l, r: this.expr(), ev, pos }; } return { k: 'op=', op: c.v.slice(0, -1), l, r: this.expr(), pos }; }
      if (l.k === 'call' || l.k === 'sys' || l.k === 'new' || l.k === 'with') return { k: 'expr', e: l, pos };
      if (l.k === 'mem' || l.k === 'id' || l.k === 'scope') return { k: 'expr', e: { k: 'call', f: l, args: [], bare: true, pos: l.pos }, pos };
      this.err(`I expected = or a call here, but found ${this.shown(c)}.`);
    }
    lval() { if (this.is('{')) { const pos = this.c.pos; this.i++; const l = this.list(() => this.lval(), '}'); this.need('}'); return { k: 'cat', l, pos }; } return this.post(this.prim0()); }

    // --- expressions
    expr() { // conditional has the lowest precedence
      const c = this.bin(2);
      if (this.is('?')) { const pos = this.c.pos; this.i++; const a = this.expr(); this.need(':'); return { k: 'cond', c, a, b: this.expr(), pos }; }
      return c;
    }
    bin(p) {
      let l = this.unary();
      for (;;) {
        const c = this.c;
        if (this.is('inside') && p <= 8) { this.i++; this.need('{'); const r = this.list(() => this.range(), '}'); this.need('}'); l = { k: 'inside', e: l, r, pos: c.pos }; continue; }
        const q = c.t === 'op' ? PREC[c.v] : 0; if (!q || q < p) return l;
        this.i++; l = { k: 'bin', op: c.v === '^~' ? '~^' : c.v, a: l, b: this.bin(q + 1), pos: c.pos };
      }
    }
    unary() {
      const c = this.c;
      if (c.t === 'op' && ['!', '~', '-', '+', '&', '|', '^', '~&', '~|', '~^', '^~'].includes(c.v)) { this.i++; return { k: 'un', op: c.v === '^~' ? '~^' : c.v, e: this.unary(), pos: c.pos }; }
      if (this.is('++') || this.is('--')) { this.i++; return { k: 'inc', pre: true, op: c.v[0], l: this.lval(), pos: c.pos }; }
      const e = this.prim();
      if (this.is('++') || this.is('--')) { const op = this.c.v[0]; this.i++; return { k: 'inc', pre: false, op, l: e, pos: c.pos }; }
      return e;
    }
    prim() { return this.post(this.prim0()); }
    prim0() {
      const c = this.c, pos = c.pos;
      switch (c.t) {
        case 'num': case 'real': case 'time': case 'str':
          this.i++;
          if (c.t === 'num' && this.is("'") && this.isAt(1, '(')) { this.i += 2; const e = this.expr(); this.need(')'); return { k: 'cast', w: c.v, e, pos }; }
          return { k: c.t, v: c.v, pos };
        case 'sys': { this.i++; let args = []; if (this.eat('(')) { args = this.list(() => this.is(',') || this.is(')') ? null : this.exprOrType(), ')'); this.need(')'); } return { k: 'sys', n: c.v, args, pos }; }
        case 'id': {
          const path = this.path();
          if (path.length === 1 && !path[0].args) return { k: 'id', n: path[0].n, pos };
          if (this.is('::') && this.isAt(1, 'new')) { this.i += 2; return { k: 'new', t: { k: 'name', path, dims: [], pos }, args: this.args(), pos }; }
          return { k: 'scope', path, pos };
        }
        case 'kw':
          if (c.v === 'local' && this.isAt(1, '::')) { this.i += 2; const e = this.is('this') ? this.prim0() : { k: 'id', n: this.id(), pos }; return { k: 'outer', e, pos }; }
          if (c.v === 'null') { this.i++; return { k: 'null', pos }; }
          if (c.v === 'this' || c.v === 'super') { this.i++; return { k: c.v, pos }; }
          if (c.v === 'new') { this.i++; if (this.eat('[')) { const n = this.expr(); this.need(']'); let from = null; if (this.eat('(')) { from = this.expr(); this.need(')'); } return { k: 'newarr', n, from, pos }; } if (this.c.t === 'id' || this.is('this')) return { k: 'copy', e: this.prim(), pos }; return { k: 'new', args: this.args(), pos }; }
          if (INTS[c.v] || ['string', 'real', 'signed', 'unsigned', 'void'].includes(c.v)) { const t = c.v === 'signed' || c.v === 'unsigned' ? (this.i++, c.v) : this.type(); if (this.eat("'")) { this.need('('); const e = this.expr(); this.need(')'); return { k: 'cast', t, e, pos }; } this.err('A type name can\'t be used as a value.', pos); }
          break;
        case 'op':
          if (c.v === '(') { this.i++; const e = this.expr(); this.need(')'); return { k: 'par', e, pos }; }
          if (c.v === '$') { this.i++; return { k: 'dollar', pos }; }
          if (c.v === '{') {
            this.i++; if (this.eat('}')) return { k: 'pat', l: [], pos };
            if (this.is('<<') || this.is('>>')) throw new FS.Unsupported('Streaming operators are valid SystemVerilog, but not supported here yet.', pos);
            const a = this.expr(); if (this.eat('{')) { const l = this.list(() => this.expr(), '}'); this.need('}'); this.need('}'); return { k: 'rep', n: a, l, pos }; }
            const l = [a]; while (this.eat(',')) l.push(this.expr()); this.need('}'); return { k: 'cat', l, pos };
          }
          if (c.v === "'{") {
            this.i++; if (this.eat('}')) return { k: 'pat', l: [], pos }; const l = [];
            do { if (this.eat('default')) { this.need(':'); l.push({ d: true, e: this.expr() }); continue; } const e = this.expr(); if (this.eat(':')) l.push({ key: e, e: this.expr() }); else if (this.is('{') && l.length === 0) { this.i++; const x = this.list(() => this.expr(), '}'); this.need('}'); this.need('}'); return { k: 'pat', n: e, l: x.map(e => ({ e })), pos }; } else l.push({ e }); } while (this.eat(','));
            this.need('}'); return { k: 'pat', l, pos };
          }
      }
      this.later(); this.err(`I expected a value but found ${this.shown(c)}.`);
    }
    args() { if (!this.eat('(')) return []; const r = this.list(() => { const pos = this.c.pos; if (this.is(',') || this.is(')')) return { e: null, pos }; if (this.eat('.')) { const n = this.id(); this.need('('); const e = this.is(')') ? null : this.expr(); this.need(')'); return { n, e, pos }; } return { e: this.exprOrType(), pos }; }, ')'); this.need(')'); return r; }
    post(e) {
      for (;;) {
        const pos = this.c.pos;
        if (this.eat('.')) { const n = this.eat('new') ? 'new' : ['unique', 'and', 'or', 'xor'].find(v => this.eat(v)) ?? this.id('a member name'); e = { k: 'mem', e, n, pos }; continue; }
        if (this.is('(') && ['id', 'mem', 'scope'].includes(e.k)) { const args = this.args(); e = { k: 'call', f: e, args, pos: e.pos }; continue; }
        if (this.is('[') && !this.isAt(1, '*')) {
          this.i++; const a = this.expr();
          if (this.eat(':')) { const b = this.expr(); this.need(']'); e = { k: 'part', e, a, b, pos }; }
          else if (this.is('+:') || this.is('-:')) { const up = this.c.v === '+:'; this.i++; const w = this.expr(); this.need(']'); e = { k: 'ipart', e, a, w, up, pos }; }
          else { this.need(']'); e = { k: 'idx', e, i: a, pos }; } continue;
        }
        if (this.is("'") && this.isAt(1, '(') && ['id', 'scope', 'par'].includes(e.k)) { this.i += 2; const x = this.expr(); this.need(')'); e = { k: 'cast', id: e, e: x, pos }; continue; }
        if (this.is('with') && (e.k === 'call' || e.k === 'mem' || e.k === 'scope')) {
          this.i++; if (this.is('{')) { e = { k: 'with', call: e, body: this.cblock(), pos }; continue; }
          this.need('('); const w = this.expr(); this.need(')'); e = { k: 'with', call: e, e: w, pos }; continue;
        }
        return e;
      }
    }
  }
  FS.Parser = Parser;
}
