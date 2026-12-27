// Built-in methods, $system functions, text formatting and randomize().
{
  const { SimError, Unsupported, V, bad, INT, T, Obj, FCtx, Scope, look, tname, cloner, maker, X, constX, Compiler, sameValue } = FS;
  const { big, mk, known, sgn, num, truthy } = V, isInt = t => t.k === 'int';
  const C = Compiler.prototype, I32 = INT(32, true), BIT = INT(1);

  FS.bytes = v => { let s = '', n = big(v); while (n > 0n) { s = String.fromCharCode(Number(n & 255n)) + s; n >>= 8n; } return s; };
  const enumName = (t, v) => t.enum.names[t.enum.vals.findIndex(x => V.same(x, v))];
  const show = (t, v, deep = 0) => { // %p
    if (isInt(t)) { if (t.enum) return enumName(t, v) ?? V.dec(v, t.w, t.s); if (t.struct) return `'{${t.struct.f.map(f => `${f.n}:${show(f.t, V.slice(v, f.lo, f.t.w))}`).join(', ')}}`; return known(v) && t.w > 8 && !t.s ? `'h${V.digits(v, t.w, 4).replace(/^0+(?=.)/, '')}` : V.dec(v, t.w, t.s); }
    if (t.k === 'string') return `"${v}"`; if (t.k === 'real') return String(v);
    if (t.k === 'assoc') return `'{${[...v].map(([k, x]) => `${isInt(t.key) ? show(t.key, C.unkey(k, t.key)) : JSON.stringify(k)}:${show(t.e, x, deep + 1)}`).join(', ')}}`;
    if (t.e && Array.isArray(v)) return `'{${v.map(x => show(t.e, x, deep + 1)).join(', ')}}`;
    if (t.k === 'ustruct') return `'{${t.f.map((f, i) => `${f.n}:${show(f.t, v[i], deep + 1)}`).join(', ')}}`;
    if (v === null) return 'null'; if (v instanceof Obj) return `${v.c.name}@${v.id}`; return t.k;
  };
  FS.show = show; FS.enumName = enumName;
  const decW = t => t.w > 1023 ? 1 : t.s ? String(1n << BigInt(t.w - 1)).length + 1 : String((1n << BigInt(t.w)) - 1n).length;
  const fixed = (n, p) => { const m = 10 ** p, x = n * m; return Math.abs(x % 1) === 0.5 && x / m === n && Math.abs(x) < 1e15 ? (2 * Math.round(x / 2) / m).toFixed(p) : n.toFixed(p); }; // exact halves round to even, as in C
  // args: [{t, v, lit}]. A literal string is a format; it uses up the values after it.
  const format = (args, pos, radix = 'd') => {
    let out = '', i = 0;
    while (i < args.length) {
      const a = args[i++]; if (!a) { out += ' '; continue; }
      if (!a.lit) { out += a.t.k === 'string' ? a.v : isInt(a.t) ? one(radix, '', a, pos) : a.t.k === 'real' ? String(+a.v.toFixed(6)) : show(a.t, a.v); continue; }
      out += a.v.replace(/%(-?)(0?)(\d*)(?:\.(\d+))?([a-zA-Z%])/g, (m, left, z, w, p, c) => {
        if (c === '%') return '%'; if (c === 'm' || c === 'M') return 'top'; const x = args[i++]; if (!x) throw new SimError(`This text has more % codes than values ("${m}" has none).`, pos); return one(c.toLowerCase(), (z && !w ? '0' : ''), x, pos, w ? +w : null, !!left, p, !!z);
      });
    }
    return out;
  };
  const one = (c, zero, { t, v }, pos, w = null, left = false, prec, pad0 = false) => {
    let s, auto = 0; const min = zero === '0';
    if (c === 's') s = t.k === 'string' ? v : isInt(t) ? (t.enum ? enumName(t, v) ?? FS.bytes(v) : FS.bytes(v)) : show(t, v);
    else if (c === 'p') s = show(t, v); else if (c === 'c') s = String.fromCharCode(Number(big(v)) & 255);
    else if ('feg'.includes(c)) { const n = t.k === 'real' ? v : num(v, t.w, t.s); s = c === 'f' ? fixed(n, prec ?? 6) : c === 'e' ? n.toExponential(prec ?? 6) : String(n); }
    else if (c === 't') { s = t.k === 'real' ? String(Math.round(v)) : V.dec(v, t.w, t.s); if (!min && w === null) w = 20; }
    else if ('dhxbou'.includes(c)) {
      if (t.k === 'string') { let n = 0n; for (const ch of v) n = (n << 8n) | BigInt(ch.charCodeAt(0)); v = mk(Math.max(8, v.length * 8), n); t = INT(Math.max(8, 32)); }
      if (t.k === 'real') { v = mk(64, BigInt(Math.round(v))); t = INT(64, true); }
      if (!isInt(t)) throw new SimError(`%${c} needs a number, but got ${tname(t)}.`, pos, t.k === 'class' ? 'Print a field of the object, or its convert2string().' : 'Use %p to print whole arrays and structs.');
      if (c === 'd' || c === 'u') { s = V.dec(v, t.w, t.s); auto = decW(t); } else { s = V.digits(v, t.w, c === 'b' ? 1 : c === 'o' ? 3 : 4); if (min || w !== null) s = s.replace(/^0+(?=.)/, ''); if (w !== null) return s.padStart(w, '0'); }
    } else throw new SimError(`I don't know the text code %${c}.`, pos);
    const W = w ?? (min ? 0 : auto); return left ? s.padEnd(W) : s.padStart(W, pad0 && 'dhxbo'.includes(c) ? '0' : ' ');
  };

  // Associative array keys are stored as JS numbers, BigInts, strings or objects, and walked in order.
  C.keys = (m, kt) => { const l = [...m.keys()]; if (kt.k === 'string') l.sort((a, b) => a < b ? -1 : a > b ? 1 : 0); else if (isInt(kt)) l.sort((a, b) => a < b ? -1 : a > b ? 1 : 0); return l; };
  C.unkey = (k, kt) => isInt(kt) && kt.s && kt.w <= 32 ? mk(kt.w, BigInt(k)) : k;
  C.sev = function (kind, msg, pos) { this.note(kind, msg, pos); if (kind === 'fatal') this.K.halt('fatal'); };

  C.builtin = function (x, n, args, sc, pos, w, ast) {
    const t = x.t, e = x.e, K = this.K, arg = i => args[i]?.e, want = (i, ty) => { if (!arg(i)) bad(`${n}() needs ${i ? 'another' : 'an'} argument.`, pos); return this.conv(this.ex(arg(i), sc, ty), ty, arg(i).pos); };
    const none = like => bad(`${an(tname(t))} has no method called "${n}".`, pos, like); const V0 = (f, o) => new X(T.void, f, o), num32 = f => new X(I32, fr => f(fr) >>> 0);
    const touch = x.root ? fr => { const s = x.root(fr); if (s) K.touch(s); } : () => {}, own = x.own ?? e;
    if (t.k === 'queue' || t.k === 'dyn' || t.k === 'arr') {
      const el = t.e, q = t.k === 'queue', onlyQ = () => { if (!q) bad(`${n}() only works on a queue, and this is ${an(tname(t))}.`, pos, 'Declare it with [$] to make it a queue.'); };
      const trim = l => { if (t.max && l.length > t.max) l.length = t.max; };
      // "with (...)" sees each element as item
      let sel = null, st = null; if (w) { const s = new Scope(sc, 'block', sc.F ?? new FCtx(null)), i = s.F.slot(), j = s.F.slot(), name = arg(0)?.k === 'id' ? arg(0).n : 'item'; s.m.set(name, { k: 'iter', t: el, e: fr => fr.s[i], ix: fr => fr.s[j] }); const y = this.ex(w, s); st = y.t; const g = y.e; sel = (fr, v, k) => { fr.s[i] = v; fr.s[j] = k; return g(fr); }; }
      const vals = fr => { const l = e(fr); return sel ? l.map((v, k) => sel(fr, v, k)) : l; }, vt = st ?? el, cmpv = v => isInt(vt) ? (vt.s ? sgn(v, vt.w) : big(v)) : v, less = (a, b) => { a = cmpv(a); b = cmpv(b); return a < b ? -1 : a > b ? 1 : 0; };
      switch (n) {
        case 'size': case 'num': return num32(fr => e(fr).length);
        case 'push_back': { onlyQ(); const v = want(0, el); return V0(fr => { const l = own(fr); l.push(v(fr)); trim(l); touch(fr); }); }
        case 'push_front': { onlyQ(); const v = want(0, el); return V0(fr => { const l = own(fr); l.unshift(v(fr)); trim(l); touch(fr); }); }
        case 'pop_back': case 'pop_front': { onlyQ(); const m = maker(el), f = n === 'pop_front' ? 'shift' : 'pop'; return new X(el, fr => { const l = own(fr); if (!l.length) { this.warnRun(`${n}() was called on an empty queue. It gives back the default value.`, pos); return m(); } const v = l[f](); touch(fr); return v; }); }
        case 'insert': { onlyQ(); const i = this.index(arg(0), sc), v = want(1, el); return V0(fr => { own(fr).splice(i(fr), 0, v(fr)); touch(fr); }); }
        case 'delete': { if (t.k === 'arr') none(); const i = arg(0) ? this.index(arg(0), sc) : null; return V0(fr => { const l = own(fr); if (i) l.splice(i(fr), 1); else l.length = 0; touch(fr); }); }
        case 'reverse': return V0(fr => { own(fr).reverse(); touch(fr); }); case 'shuffle': return V0(fr => { this.rng.shuffle(own(fr)); touch(fr); });
        case 'sort': case 'rsort': return V0(fr => { const l = own(fr), k = l.map((v, i) => [sel ? sel(fr, v, i) : v, v]); k.sort((a, b) => n === 'sort' ? less(a[0], b[0]) : less(b[0], a[0])); k.forEach((p, i) => { l[i] = p[1]; }); touch(fr); });
        case 'sum': case 'product': case 'and': case 'or': case 'xor': { if (!isInt(vt) && vt.k !== 'real') bad(`${n}() needs numbers.`, pos, 'Use with (...) to pick a number from each element.'); if (vt.k === 'real') return new X(vt, fr => vals(fr).reduce((a, b) => n === 'sum' ? a + b : a * b, n === 'sum' ? 0 : 1)); const f = V.bin[{ sum: '+', product: '*', and: '&', or: '|', xor: '^' }[n]](vt.w); const z = mk(vt.w, n === 'product' ? 1n : n === 'and' ? V.ones(vt.w) : 0n); return new X(vt, fr => vals(fr).reduce(f, z)); }
        case 'min': case 'max': return new X({ k: 'queue', e: el }, fr => { const l = e(fr); if (!l.length) return []; const k = vals(fr); let b = 0; k.forEach((v, i) => { const c = less(v, k[b]); if (n === 'min' ? c < 0 : c > 0) b = i; }); return [l[b]]; }, { fresh: true });
        case 'unique': case 'unique_index': return new X({ k: 'queue', e: n === 'unique' ? el : I32 }, fr => { const l = e(fr), k = vals(fr), seen = [], r = []; k.forEach((v, i) => { if (!seen.some(z => sameValue(vt, z, v))) { seen.push(v); r.push(n === 'unique' ? l[i] : i); } }); return r; }, { fresh: true });
        case 'find': case 'find_index': case 'find_first': case 'find_last': case 'find_first_index': case 'find_last_index': {
          if (!sel) bad(`${n}() needs a "with (condition)".`, pos, `For example: list.${n} with (item > 5)`); const ix = n.endsWith('index'), last = n.includes('last'), first = n.includes('first');
          return new X({ k: 'queue', e: ix ? I32 : el }, fr => { const l = e(fr); let r = []; l.forEach((v, i) => { if ((!first || !r.length) && truthy(sel(fr, v, i))) r.push(ix ? i : v); }); if (last) r = r.slice(-1); return r; }, { fresh: true });
        }
      }
      none(n === 'length' ? 'Use size().' : undefined);
    }
    if (t.k === 'assoc') {
      const key = i => this.key(arg(i) ?? bad(`${n}() needs a key.`, pos), sc, t.key, pos);
      switch (n) {
        case 'size': case 'num': return num32(fr => e(fr).size); case 'exists': { const k = key(0); return num32(fr => e(fr).has(k(fr)) ? 1 : 0); }
        case 'delete': { const k = arg(0) ? key(0) : null; return V0(fr => { const l = own(fr); if (k) l.delete(k(fr)); else l.clear(); }); }
        case 'first': case 'last': case 'next': case 'prev': { const v = this.ex(arg(0) ?? bad(`${n}() needs a variable for the key.`, pos), sc); if (!v.L) bad(`${n}() needs a variable for the key.`, pos); const k = key(0); return num32(fr => { const l = this.keys(e(fr), t.key); let i = n === 'first' ? 0 : n === 'last' ? l.length - 1 : -1; if (n === 'next') { const c = k(fr); i = l.findIndex(z => z > c); } if (n === 'prev') { const c = k(fr); i = l.findLastIndex(z => z < c); } if (i < 0 || i >= l.length) return 0; v.L.set(fr, this.unkey(l[i], t.key)); return 1; }); }
      }
      none();
    }
    if (t.k === 'string') switch (n) {
      case 'len': return num32(fr => e(fr).length); case 'toupper': return new X(T.str, fr => e(fr).toUpperCase()); case 'tolower': return new X(T.str, fr => e(fr).toLowerCase());
      case 'substr': { const a = this.index(arg(0), sc), b = this.index(arg(1), sc); return new X(T.str, fr => e(fr).slice(a(fr), b(fr) + 1)); } case 'getc': { const a = this.index(arg(0), sc); return new X(INT(8, true), fr => { const s = e(fr), i = a(fr); return i >= 0 && i < s.length ? s.charCodeAt(i) & 255 : 0; }); }
      case 'putc': { const a = this.index(arg(0), sc), v = want(1, INT(8)); return V0(fr => { const s = e(fr), i = a(fr); if (i >= 0 && i < s.length) x.L.set(fr, s.slice(0, i) + String.fromCharCode(Number(big(v(fr))) & 255) + s.slice(i + 1)); }); }
      case 'compare': case 'icompare': { const o = want(0, T.str), f = n === 'icompare' ? s => s.toLowerCase() : s => s; return num32(fr => { const a = f(e(fr)), b = f(o(fr)); return a < b ? -1 : a > b ? 1 : 0; }); }
      case 'atoi': return num32(fr => parseInt(e(fr), 10) || 0); case 'atohex': return num32(fr => parseInt(e(fr), 16) || 0); case 'atobin': return num32(fr => parseInt(e(fr), 2) || 0); case 'atoreal': return new X(T.real, fr => parseFloat(e(fr)) || 0);
      case 'itoa': case 'hextoa': case 'bintoa': { const v = this.ex(arg(0), sc), g = v.e; return V0(fr => { x.L.set(fr, n === 'itoa' ? V.dec(g(fr), v.t.w, v.t.s) : big(g(fr)).toString(n === 'hextoa' ? 16 : 2)); }); }
      default: none(n === 'length' || n === 'size' ? 'Use len().' : undefined);
    }
    if (t.enum) { const en = t.enum, at = v => en.vals.findIndex(z => V.same(z, v)); switch (n) {
      case 'name': return new X(T.str, fr => enumName(t, e(fr)) ?? ''); case 'num': return num32(() => en.vals.length); case 'first': return new X(t, () => en.vals[0]); case 'last': return new X(t, () => en.vals.at(-1));
      case 'next': case 'prev': { const k = arg(0) ? this.index(arg(0), sc) : () => 1, L = en.vals.length; return new X(t, fr => { const i = at(e(fr)), d = k(fr); return en.vals[(((i + (n === 'next' ? d : -d)) % L) + L) % L]; }); }
      default: none(); } }
    if (t.k === 'event') { if (n === 'triggered') return new X(BIT, fr => e(fr).at === K.now ? 1 : 0); none(); }
    const line = function* (m, side, ready) { // first come, first served
      const l = (m[side] ??= []); if (!l.length && ready()) return; const me = { p: K.cur }; l.push(me); yield K.poll(() => { while (l[0] !== me && (l[0].p.killed || l[0].p.done)) l.shift(); return l[0] === me && ready(); }, pos); l.shift();
    };
    const live = fr => { const o = e(fr); if (o === null) throw new SimError(`Null handle: "${n}" was called on ${an(t.k)} that doesn't exist.`, pos, `Create it first with new().`); return o; };
    if (t.k === 'mailbox') {
      const el = t.e, put = () => { if (el) return want(0, el); const v = this.ex(arg(0), sc), g = v.e; return fr => ({ t: v.t, v: g(fr) }); };
      const out = () => { const d = this.ex(arg(0) ?? bad(`${n}() needs a variable to put the message in.`, pos), sc); if (!d.L) bad(`${n}() needs a variable to put the message in.`, pos); return (fr, v) => { if (!el) { d.L.set(fr, v.v); } else d.L.set(fr, v); }; };
      switch (n) {
        case 'num': return num32(fr => live(fr).q.length); case 'try_put': { const v = put(); return num32(fr => { const m = live(fr); if (m.max && m.q.length >= m.max) return 0; m.q.push(v(fr)); return 1; }); }
        case 'put': { const v = put(); return new X(T.void, null, { name: n, gen: function* (fr) { const m = live(fr), z = v(fr); if (m.max) yield* line(m, '$puts', () => m.q.length < m.max); m.q.push(z); } }); }
        case 'get': case 'peek': { const o = out(); return new X(T.void, null, { name: n, gen: function* (fr) { const m = live(fr); yield* line(m, '$gets', () => m.q.length > 0); o(fr, n === 'get' ? m.q.shift() : m.q[0]); } }); }
        case 'try_get': case 'try_peek': { const o = out(); return num32(fr => { const m = live(fr); if (!m.q.length) return 0; o(fr, n === 'try_get' ? m.q.shift() : m.q[0]); return 1; }); }
      } none();
    }
    if (t.k === 'semaphore') { const c = arg(0) ? this.index(arg(0), sc) : () => 1; switch (n) { case 'put': return V0(fr => { live(fr).n += c(fr); }); case 'try_get': return num32(fr => { const m = live(fr), k = c(fr); if (m.n < k) return 0; m.n -= k; return 1; }); case 'get': return new X(T.void, null, { name: n, gen: function* (fr) { const m = live(fr), k = c(fr); yield* line(m, '$gets', () => m.n >= k); m.n -= k; } }); } none(); }
    if (t.k === 'process') switch (n) { case 'kill': return V0(fr => { const p = live(fr); K.kill(p); }); case 'status': return num32(fr => { const p = live(fr); return p.killed ? 4 : p.done ? 0 : p === K.cur ? 1 : 2; }); case 'await': return new X(T.void, null, { name: n, gen: function* (fr) { const p = live(fr); if (!p.done) yield K.onDone([p], false); } }); default: none(); }
    if (t.k === 'cons' && n === 'constraint_mode') { const v = this.index(arg(0), sc), c = t.c; return V0(fr => { (e(fr).$off ??= new Set())[v(fr) ? 'delete' : 'add'](c.name); }); }
    if (n === 'rand_mode' && x.prop) { const v = this.index(arg(0), sc), i = x.prop.i, o = ast.k === 'mem' ? this.ex(ast.e, sc).e : fr => fr.self; return V0(fr => { (o(fr).$fix ??= new Set())[v(fr) ? 'delete' : 'add'](i); }); }
    if (t.k === 'void') bad('This function returns nothing, so there is nothing after the dot.', pos);
    bad(`${an(tname(t))} has nothing called "${n}".`, pos, isInt(t) ? 'Only structs, classes and interfaces have named parts.' : undefined);
  };
  const an = s => (/^[aeiou]/i.test(s) ? 'An ' : 'A ') + s;

  // ---------- constraints
  // The rand array a name stands for, if it is one. Its size is a hidden variable '#N', and while an element is being picked it is '@N'.
  C.crand = function (a, sc) { while (a?.k === 'par') a = a.e; if (a?.k === 'mem' && a.e.k === 'this') a = { k: 'id', n: a.n }; if (a?.k !== 'id') return null; const r = look(sc, a.n); if (!r || r.w || r.s.k !== 'prop' || !r.s.rand) return null; const t = this.pt(r.s); return t.e && t.k !== 'assoc' && isInt(t.e) ? r.s : null; };
  C.csize = function (a, sc) { // d.size() becomes the hidden size variable
    if (!a || typeof a !== 'object') return a; if (Array.isArray(a)) return a.map(x => this.csize(x, sc));
    const m = a.k === 'call' ? a.f : a; if (m?.k === 'mem' && m.n === 'size') { const p = this.crand(m.e, sc); if (p) { const n = '$size:' + p.i; if (!p.spec.sc.m.has(n)) p.spec.sc.m.set(n, { k: 'prop', i: '#' + p.i, t: T.int, d: {}, spec: p.spec }); return { k: 'id', n, pos: a.pos }; } }
    const o = {}; for (const k in a) o[k] = k === 'pos' ? a[k] : this.csize(a[k], sc); return o;
  };
  C.ceach = function (c, sc) {
    const p = this.crand({ k: 'id', n: c.n }, sc); if (!p) throw new Unsupported('foreach in a constraint works on a rand array of numbers here.', c.pos);
    const w = new Scope(sc, 'func', new FCtx(null, sc.F?.cls)), i = '$each' + (this.eachN = (this.eachN ?? 0) + 1); w.each = true; w.m.set(c.v, { k: 'prop', i, t: T.int, d: {}, spec: p.spec });
    const [list, vars] = this.watch(() => this.clist(c.body, w)); return [{ k: 'each', arr: p.i, loop: i, list, vars, pos: c.pos }];
  };
  C.cprop = function (a, sc) { while (a.k === 'par') a = a.e; if (a.k === 'idx' && a.i.k === 'id') { const p = this.crand(a.e, sc), r = look(sc, a.i.n); if (p && String(r?.s.i).startsWith('$each')) return p.elem ??= { k: 'prop', i: '@' + p.i, t: this.pt(p).e, d: {}, spec: p.spec }; return null; }
    if (a.k === 'mem' && a.e.k !== 'this') { const save = this.cvars; this.cvars = new Set(); try { const x = this.ex(a, sc); return x.rpath && isInt(x.t) ? { k: 'prop', i: x.rpath, t: x.t, d: {} } : null; } finally { this.cvars = save; } } if (a.k !== 'id' && !(a.k === 'mem' && a.e.k === 'this')) return null; const r = look(sc, a.n); return r && !r.w && r.s.k === 'prop' && isInt(this.pt(r.s)) ? r.s : null; };
  C.watch = function (f) { const save = this.cvars; this.cvars = new Set(); const r = f(), v = [...this.cvars]; this.cvars = save; if (save) for (const i of v) save.add(i); return [r, v]; };
  C.clist = function (l, sc) { return l.flatMap(c => this.citem(c, sc)); };
  C.ctop = function (l, sc) { // whole constraint blocks. Outside foreach, a rand array can only be used through its size.
    const r = this.clist(this.csize(l, sc), sc), arrs = new Set(); for (let q = sc; q; q = q.up) for (let b = q.spec; b; b = b.base) for (const p of b.props ?? []) if (p.rand) { const t = this.pt(p); if (t.e && t.k !== 'assoc') arrs.add(p.i); }
    for (const c of r) if (c.k !== 'each' && c.vars.some(i => arrs.has(i))) throw new Unsupported('Outside foreach, a constraint can only use the size() of a rand array here, not its elements.', c.pos, 'Write foreach (d[i]) d[i] ...'); return r;
  };
  C.citem = function (c, sc) {
    const pos = c.pos;
    if (c.k === 'ceach') { for (let q = sc; q; q = q.up) if (q.each) throw new Unsupported('foreach inside foreach is not supported in constraints here.', pos); return this.ceach(c, sc); }
    if (c.k === 'solve') return []; // only shifts probabilities, never which values are legal
    if (c.k === 'cif') { const [f, cv] = this.watch(() => this.test(c.c, sc)), a = this.clist(c.a, sc), b = c.b && this.clist(c.b, sc); if ([...a, ...(b ?? [])].some(x => x.k === 'each')) throw new Unsupported('Put the if inside the foreach here, not around it.', pos); return [{ k: 'if', c: f, cv, a, b, vars: [...new Set([...cv, ...a.flatMap(x => x.vars), ...(b ?? []).flatMap(x => x.vars)])], pos }]; }
    if (c.k === 'cuniq' && c.l.length === 1 && this.crand(c.l[0], sc)) { const p = this.crand(c.l[0], sc), i = '$each' + (this.eachN = (this.eachN ?? 0) + 1); return [{ k: 'each', arr: p.i, loop: i, list: [{ k: 'expr', f: fr => { const q = fr.self.p, n = Number(big(q[i])), a = q[p.i], v = big(a[n]); for (let k = 0; k < n; k++) if (big(a[k]) === v) return false; return true; }, vars: [], pos }], vars: [], pos }]; }
    if (c.k === 'cuniq') { const [xs, vars] = this.watch(() => c.l.map(e => this.ex(e, sc))); if (xs.some(x => !isInt(x.t))) throw new Unsupported('unique on arrays is not supported in constraints here yet.', pos); const es = xs.map(x => x.e); return [{ k: 'expr', f: fr => { const v = es.map(e => big(e(fr))); return new Set(v).size === v.length; }, vars, pos }]; }
    const val = (x, w, s) => { const e = x.int(w, s); return s ? fr => BigInt(sgn(e(fr), w)) : fr => big(e(fr)); };
    // The values a range list allows, as [low, high] pairs. null when signs are mixed in a way that needs a plain check.
    const ranges = (p, rs, eq) => { // eq: for ==, numbers of the same width match bit by bit, whatever their signs
      const pt = this.pt(p), max = pt.s ? (1n << BigInt(pt.w - 1)) - 1n : V.ones(pt.w), min = pt.s ? -(1n << BigInt(pt.w - 1)) : 0n; const g = e => { const x = this.ex(e, sc); if (!isInt(x.t)) return null; if (pt.s && !x.t.s) return String(p.i)[0] === '#' ? val(x, Math.max(pt.w, x.t.w), false) : eq && x.t.w === pt.w ? val(x, pt.w, true) : null; return val(x, Math.max(pt.w, x.t.w), pt.s); };
      const l = rs.map(r => { if (r.e) { const f = g(r.e); return f && [f, f]; } const a = r.a.k === 'dollar' ? () => min : g(r.a), b = r.b.k === 'dollar' ? () => max : g(r.b); return a && b && [a, b]; }); return l.every(Boolean) ? l : null;
    };
    if (c.k === 'dist') {
      const p = this.cprop(c.e, sc); if (!p) throw new Unsupported('dist needs a plain random variable on its left here.', pos); const l = ranges(p, c.l.map(x => x.r)); if (!l) bad('These dist values don\'t fit the variable.', pos); const ws = c.l.map(x => x.w ? this.index(x.w, sc) : () => 1), pt = this.pt(p), i = p.i;
      return [{ k: 'dist', i, vars: [i], soft: c.soft, v: fr => { const v = fr.self.p[i]; return pt.s ? BigInt(sgn(v, pt.w)) : big(v); }, items: fr => l.map(([a, b], k) => { const x = a(fr), y = b(fr), w = ws[k](fr); return [x, y, c.l[k].each ? w * Number(y - x + 1n) : w]; }), pos }];
    }
    let e = c.e; while (e.k === 'par') e = e.e;
    if (e.k === 'bin' && e.op === '&&') return [e.a, e.b].flatMap(x => this.citem({ ...c, e: x }, sc));
    const [f, vars] = this.watch(() => this.test(e, sc)), node = { k: 'expr', f, vars, soft: c.soft, pos };
    const take = (p, make) => { const [d, dv] = this.watch(make); if (d) { node.i = p.i; node.dv = dv.filter(i => i !== p.i); if (dv.includes(p.i)) return; node.dom = d; node.exact = true; } };
    if (e.k === 'inside') { const p = this.cprop(e.e, sc); if (p && !e.r.some(r => r.e && !isInt(this.ex(r.e, sc).t))) take(p, () => { const l = ranges(p, e.r); return l && (fr => l.map(([a, b]) => [a(fr), b(fr)])); }); }
    else if (e.k === 'bin' && ['==', '<', '<=', '>', '>='].includes(e.op)) {
      const flip = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '==': '==' }; let p = this.cprop(e.a, sc), o = e.b, op = e.op; const q = this.cprop(e.b, sc); if (!p && q) { p = q; o = e.a; op = flip[op]; }
      if (p) take(p, () => { const l = ranges(p, [{ e: o }], op === '=='); if (!l) return null; const g = l[0][0], pt = this.pt(p), lo = pt.s ? -(1n << BigInt(pt.w - 1)) : 0n, hi = pt.s ? (1n << BigInt(pt.w - 1)) - 1n : V.ones(pt.w); return fr => { const v = g(fr); return [op === '==' ? [v, v] : op === '<' ? [lo, v - 1n] : op === '<=' ? [lo, v] : op === '>' ? [v + 1n, hi] : [v, hi]]; }; }); node.eq = op === '==';
    }
    return [node];
  };
  C.consOf = function (s) { // all constraint blocks of a class; a block in a child replaces the parent's block of the same name
    if (s.allCons) return s.allCons; const m = new Map();
    for (const c of this.chain(s)) for (const k of c.cons) { k.list ??= this.ctop(k.d.body, new Scope(c.sc, 'func', new FCtx(null, c))); m.set(k.name, k); } return s.allCons = [...m.values()];
  };
  C.objBuiltin = function (x, n, args, sc, pos, body) {
    const e = x.e, spec = x.t.c, chk = fr => { const o = e(fr); if (o === null) throw new SimError(`Null handle: ${n}() was called on an object that doesn't exist.`, pos, 'Create it first with type_id::create() or new().'); return o; };
    if (n === 'randomize') {
      if (args.length) throw new Unsupported('randomize() with a list of variables is not supported here yet.', pos); let inline = null, F = null;
      if (body) { const w = new Scope(sc, 'with', F = new FCtx(sc.F, sc.F?.cls)); w.m = this.lay(spec).sc.m; w.spec = spec; inline = this.ctop(body, w); }
      return new X(I32, fr => this.rand(chk(fr), inline, fr, pos), { must: 'randomize() can fail. Check its result, for example: if (!req.randomize()) `uvm_error(...)' });
    }
    if (n === 'srandom') { const s = this.index(args[0].e, sc); return new X(T.void, fr => { this.rng = new FS.Rng(s(fr)); }); }
    if (n === 'rand_mode' || n === 'constraint_mode') { const v = this.index(args[0].e, sc); return new X(T.void, fr => { const o = chk(fr), on = v(fr); if (n === 'constraint_mode') o.$off = on ? null : new Set(this.consOf(o.c).map(c => c.name)); else o.$fix = on ? null : new Set(this.chain(o.c).flatMap(c => c.props).map(p => p.i)); }); }
    if (n === 'pre_randomize' || n === 'post_randomize') return new X(T.void, () => {}); bad(`${n}() is not supported here.`, pos);
  };
  // A constraint can use fields of rand objects inside the object. Then all of them are solved together: the inner object's
  // constraints are rewritten to run on the inner object, and its variables are named by their path, such as "3.1".
  C.lift = function (c, pre, sub) {
    const F = () => ({ s: [], up: null, self: sub, root: null }), w = g => g && (() => g(F())), n = i => `${pre}.${i}`; if (c.k === 'each' || c.vars.some(i => String(i)[0] === '#')) throw new Unsupported('An inner object with array constraints can\'t be used in its owner\'s constraints here.', c.pos);
    return { ...c, i: c.i === undefined ? undefined : n(c.i), vars: c.vars.map(n), cv: c.cv?.map(n), dv: c.dv?.map(n), f: w(c.f), c: w(c.c), v: w(c.v), dom: w(c.dom), items: w(c.items), a: Array.isArray(c.a) ? c.a.map(x => this.lift(x, pre, sub)) : c.a, b: Array.isArray(c.b) ? c.b.map(x => this.lift(x, pre, sub)) : c.b };
  };
  C.rinfo = function (s) { if (s.rnd) return s.rnd; const ps = this.chain(s).flatMap(s => s.props).filter(p => p.rand); return s.rnd = { ints: ps.filter(p => isInt(this.pt(p))).map(p => ({ i: p.i, t: this.pt(p), randc: p.rand === 'randc' })), objs: ps.filter(p => this.pt(p).k === 'class'), arrs: ps.filter(p => { const t = this.pt(p); return t.e && isInt(t.e) && t.k !== 'assoc'; }) }; };
  C.active = function (o) { return this.consOf(o.c).filter(k => !o.$off?.has(k.name)).flatMap(k => k.list); };
  // Inner objects are randomized first. top collects their post_randomize calls, which wait until every value is final, and their old values, in case it fails.
  C.rand = function (o, inline, up, pos, top = null) {
    const all0 = top ?? { post: [], undo: [] }, fail = () => { if (!top) all0.undo.reverse().forEach(f => f()); return 0; }, was = [...o.p]; all0.undo.push(() => { was.forEach((v, i) => { o.p[i] = v; }); });
    const hook = n => { const f = this.vfind(o.c, n); if (f) { this.sig(f); f.run(FS.newFrame(f.sig.F.n, null, o)); } }; hook('pre_randomize');
    const c = this.rinfo(o.c), cons = this.active(o), all = inline ? cons.concat(inline) : cons, joint = all.some(k => k.vars.some(i => typeof i === 'string' && /^\d+\./.test(i))), more = [], lifted = [];
    const inner = (q, pre) => { for (const p of this.rinfo(q.c).objs) { const s = q.p[p.i]; if (!s || q.$fix?.has(p.i)) continue; const at = pre === '' ? String(p.i) : `${pre}.${p.i}`; for (const v of this.rinfo(s.c).ints) if (!s.$fix?.has(v.i)) { const i = `${at}.${v.i}`; o.p[i] = s.p[v.i]; more.push({ ...v, i, set: x => { s.p[v.i] = x; } }); } for (const k of this.active(s)) lifted.push(this.lift(k, at, s)); inner(s, at); } }; const keep = [...o.p];
    for (const p of c.objs) if (o.p[p.i] && !o.$fix?.has(p.i) && !this.rand(o.p[p.i], null, up, pos, all0)) return fail(); if (joint) inner(o, '');
    for (const p of c.arrs) if (!o.$fix?.has(p.i)) { const t = this.pt(p).e; o.p[p.i] = o.p[p.i].map(() => t.enum ? t.enum.vals[this.rng.below(t.enum.vals.length)] : mk(t.w, this.rng.big(1n << BigInt(t.w)))); }
    const own = o.$fix?.size ? c.ints.filter(v => !o.$fix.has(v.i)) : c.ints, vars = joint ? [...own, ...more] : own, each = all.filter(k => k.k === 'each'), flat = [...(each.length ? all.filter(k => k.k !== 'each') : all), ...lifted], fr = { s: [], up, self: o, root: null }, sized = new Set(all.flatMap(k => k.vars).filter(i => String(i)[0] === '#')); let ok;
    if (!each.length && !sized.size) ok = FS.solve(o, vars, flat, fr, this.rng);
    else { // sizes and single variables first, then the arrays, one index at a time
      const arrs = c.arrs.filter(p => !o.$fix?.has(p.i)); for (const p of c.arrs) o.p['#' + p.i] = mk(32, BigInt(o.p[p.i].length));
      const grow = arrs.filter(p => sized.has('#' + p.i) && this.pt(p).k !== 'arr').map(p => ({ i: '#' + p.i, t: T.int, dom: [[0n, 4096n]] })), rnd = t => t.enum ? t.enum.vals[this.rng.below(t.enum.vals.length)] : mk(t.w, this.rng.big(1n << BigInt(t.w)));
      for (let tries = 0; tries < 25 && !ok; tries++) {
        if (!FS.solve(o, [...vars, ...grow], flat, fr, this.rng)) break; ok = true;
        for (const g of grow) { const i = +g.i.slice(1), t = c.arrs.find(p => p.i === i).t.e; o.p[i] = Array.from({ length: Number(big(o.p[g.i])) }, () => rnd(t)); }
        const n = Math.max(0, ...each.map(x => o.p[x.arr].length));
        let missed = 0; for (let k = 0; k < n && ok; k++) {
          const now = each.filter(x => k < o.p[x.arr].length), used = new Set(now.flatMap(x => [x.arr, ...x.vars])), vs = arrs.filter(p => used.has(p.i) && k < o.p[p.i].length).map(p => (o.p['@' + p.i] = o.p[p.i][k], { i: '@' + p.i, t: p.t.e, set: v => { o.p[p.i][k] = v; } }));
          for (const x of now) o.p[x.loop] = mk(32, BigInt(k)); const ids = vs.map(v => v.i); ok = FS.solve(o, vs, now.flatMap(x => x.list).map(x => ({ ...x, vars: [...x.vars, ...ids] })), fr, this.rng); if (!ok && k > 0 && ++missed < 200) { ok = true; k -= 2 + missed % k; if (k < -1) k = -1; } // stuck: go back a few and pick those again
        }
      }
      }
    if (!ok) { keep.forEach((v, i) => { o.p[i] = v; }); this.note('warning', `randomize() failed: no values satisfy all the constraints on ${o.c.name}.`, pos); return fail(); } all0.post.push(() => hook('post_randomize')); if (!top) all0.post.forEach(f => f()); return 1;
  };
  C.stdRand = function (args, body, sc, pos) { // std::randomize(a, b) with {...}
    const xs = args.map(a => { const x = this.ex(a.e, sc); if (!x.L || !isInt(x.t)) bad('std::randomize() needs number variables.', pos); return x; }), w = new Scope(sc, 'with', new FCtx(sc.F, sc.F?.cls)); w.spec = { base: null, sc: w, def: {} };
    args.forEach((a, i) => { if (a.e.k !== 'id') throw new Unsupported('std::randomize() only takes plain variables here.', pos); w.m.set(a.e.n, { k: 'prop', i, t: xs[i].t, d: {}, spec: w.spec }); });
    const save = this.cls; if (body) this.cls = (s, p, what) => { try { return save.call(this, s, p, what); } catch { return { spec: null, w: true }; } }; let cons; try { cons = body ? this.clist(body, w) : []; } finally { this.cls = save; }
    const vars = xs.map((x, i) => ({ i, t: x.t })); return new X(I32, fr => { const o = { p: xs.map(x => x.e(fr)) }; const ok = FS.solve(o, vars, cons, { s: [], up: fr, self: o, root: null }, this.rng); if (ok) xs.forEach((x, i) => x.L.set(fr, o.p[i])); return ok ? 1 : 0; });
  };

  // ---------- $functions
  C.where = function (sc) { const l = []; for (let q = sc; q; q = q.up) { if (q.kind === 'block' && q.label) l.unshift(q.label); else if (q.kind === 'func' && q.F?.fn) l.unshift(q.F.fn.name); else if (q.kind === 'class') l.unshift(q.spec.def.name); else if (q.kind === 'pkg') l.unshift(q.name + '::' + l.shift()); else if (q.path) { l.unshift(q.path); break; } } return l.join('.'); }; // for %m
  C.fmtArgs = function (args, sc) { const l = args.map(a => { if (!a) return null; const x = this.ex(a, sc); if (x.gen || x.t.k === 'void') bad('This has no value to print.', a.pos); const t = x.t, lit = !!x.lit; let e = x.e; if (lit && t.k === 'string' && /%\d*m/i.test(e(null))) { const v = e(null).replace(/%\d*m/gi, this.where(sc)); e = () => v; } return fr => ({ t, v: e(fr), lit }); }); return fr => l.map(f => f && f(fr)); };
  C.sys = function (a, sc) {
    const n = a.n, A = a.args, pos = a.pos, K = this.K, V0 = f => new X(T.void, f), one = (i = 0) => { if (!A[i]) bad(`${n} needs an argument.`, pos); return this.ex(A[i], sc); }, int = (i = 0) => { const x = one(i); if (!isInt(x.t)) bad(`${n} needs a number.`, A[i].pos); return x; };
    switch (n) {
      case '$display': case '$write': case '$strobe': case '$displayh': case '$displayb': case '$writeh': case '$monitor': { if (n === '$monitor') throw new Unsupported('$monitor is not supported here. Use $display.', pos); const f = this.fmtArgs(A, sc), nl = n[1] !== 'w', r = n.endsWith('h') ? 'h' : n.endsWith('b') ? 'b' : 'd'; const go = fr => this.out(format(f(fr), pos, r) + (nl ? '\n' : '')); return V0(n === '$strobe' ? fr => { K.post.push(() => go(fr)); } : go); }
      case '$info': case '$warning': case '$error': case '$fatal': { const k = n.slice(1), l = k === 'fatal' && A[0]?.k === 'num' ? A.slice(1) : A, f = this.fmtArgs(l, sc); return V0(fr => this.sev(k, format(f(fr), pos), pos)); }
      case '$sformatf': case '$psprintf': { if (!A.length) bad(`${n} needs a text.`, pos); const x = this.ex(A[0], sc), f = this.fmtArgs(A, sc); return new X(T.str, fr => { const l = f(fr); if (l[0].t.k === 'string') l[0].lit = true; return format(l, pos); }); }
      case '$sformat': case '$swrite': { const d = one(), f = this.fmtArgs(A.slice(1), sc); return V0(fr => { d.L.set(fr, format(f(fr), pos)); }); }
      case '$time': case '$stime': return new X(T.time, () => BigInt(Math.round(K.now))); case '$realtime': return new X(T.real, () => K.now);
      case '$finish': case '$stop': case '$exit': return V0(() => K.halt('finish'));
      case '$urandom': case '$random': return new X(INT(32, n === '$random'), () => this.rng.u32());
      case '$urandom_range': { const p = this.index(A[0] ?? bad('$urandom_range needs a maximum.', pos), sc), q = A[1] ? this.index(A[1], sc) : () => 0; return new X(INT(32), fr => { let h = p(fr) >>> 0, l = q(fr) >>> 0; if (l > h) [l, h] = [h, l]; return (l + this.rng.below(h - l + 1)) >>> 0; }); }
      case '$clog2': { const e = int().e; return new X(I32, fr => { const v = big(e(fr)); return v <= 1n ? 0 : (v - 1n).toString(2).length; }); }
      case '$bits': { const t = A[0]?.k === 'typeexpr' ? this.type(A[0].t, sc) : A[0] && this.maybeType(A[0], sc) || one().t; if (!isInt(t)) bad('$bits needs something with a fixed number of bits.', pos); return constX(I32, t.w); }
      case '$signed': case '$unsigned': { const x = int(); return new X(INT(x.t.w, n === '$signed', x.t.f), x.e); }
      case '$countones': { const e = int().e; return new X(I32, fr => { let c = 0, v = big(e(fr)); while (v) { c += Number(v & 1n); v >>= 1n; } return c; }); }
      case '$onehot': case '$onehot0': { const e = int().e; return new X(BIT, fr => { const v = big(e(fr)); return (v && !(v & (v - 1n))) || (n === '$onehot0' && !v) ? 1 : 0; }); }
      case '$isunknown': { const e = int().e; return new X(BIT, fr => known(e(fr)) ? 0 : 1); }
      case '$size': { const x = one(), e = x.e, t = x.t; return new X(I32, fr => isInt(t) ? (t.dim ? Math.abs(t.dim[0] - t.dim[1]) + 1 : t.w) : e(fr).length ?? e(fr).size); }
      case '$typename': return constX(T.str, tname(one().t));
      case '$cast': {
        const d = one(0), s = one(1), e = s.e; if (!d.L) bad('$cast needs a variable to write to first, then the value.', pos); let f;
        if (d.t.k === 'class') { if (s.t.k !== 'class' && s.t.k !== 'null') bad('$cast needs an object handle as its second argument.', pos); f = fr => { const o = e(fr); if (o !== null && !FS.isA(o.c, d.t.c)) return 0; d.L.set(fr, o); return 1; }; }
        else if (d.t.enum && isInt(s.t)) { s.loose = true; const c = this.conv(s, d.t, pos); f = fr => { const v = c(fr); if (enumName(d.t, v) === undefined) return 0; d.L.set(fr, v); return 1; }; } else { const c = this.conv(s, d.t, pos); f = fr => { d.L.set(fr, c(fr)); return 1; }; }
        return new X(I32, f, { castFail: true });
      }
      case '$test$plusargs': { const e = one().e; return new X(I32, fr => { const k = e(fr); return Object.keys(this.plus).some(p => p.startsWith(k)) ? 1 : 0; }); }
      case '$value$plusargs': { const e = one().e, d = one(1); return new X(I32, fr => { const m = /^(.*?)=?%(\w)$/.exec(e(fr)); const v = m && this.plus[m[1]]; if (v === undefined || v === null) return 0; d.L.set(fr, d.t.k === 'string' ? String(v) : mk(d.t.w, BigInt(m[2] === 'h' ? '0x' + v : v))); return 1; }); }
      case '$dumpfile': case '$dumpvars': case '$timeformat': case '$dumpon': case '$dumpoff': return V0(() => {});
      case '$xray': { const f = this.fmtArgs(A, sc); return V0(fr => { const l = f(fr); this.xray(l[0].v, l.slice(1).map(x => this.plain(x.t, x.v))); }); } // the recorder's hook, used by the UVM library
      case '$past': case '$rose': case '$fell': case '$stable': case '$changed': throw new Unsupported(`${n} belongs to assertions, which this simulator doesn't support yet.`, pos);
    }
    bad(`I don't know the function ${n}.`, pos, 'If it is real SystemVerilog, this simulator may just not have it.');
  };
  C.plain = function (t, v) { // for the recorder
    if (isInt(t)) return t.enum ? enumName(t, v) ?? V.dec(v, t.w, t.s) : known(v) ? (t.w <= 32 ? num(v, t.w, t.s) : String(big(v))) : V.digits(v, t.w, 4);
    if (t.k === 'class') return v === null ? null : { id: v.id, type: v.c.name, f: this.fields(v) }; if (t.k === 'string' || t.k === 'real') return v; return show(t, v);
  };
  C.fields = function (o) { const r = {}; for (const c of this.chain(o.c)) for (const p of c.props) { const t = this.pt(p); if (isInt(t) && !p.n.startsWith('m_')) r[p.n] = t.enum || t.struct ? show(t, o.p[p.i]) : V.dec(o.p[p.i], t.w, t.s); } return r; };
  FS.format = format;
}
