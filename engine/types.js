// Types, scopes and declarations.
{
  const { SimError, Unsupported, V } = FS;
  const bad = (msg, pos, hint) => { throw new SimError(msg, pos, hint); };
  const INT = (w, s, f, x) => ({ k: 'int', w, s: !!s, f: !!f, ...x });
  const T = { int: INT(32, true), bit: INT(1), logic: INT(1, false, true), time: INT(64, false, true), str: { k: 'string' }, real: { k: 'real' }, void: { k: 'void' }, null: { k: 'null' }, event: { k: 'event' } };

  class Obj { constructor(c, id) { this.c = c; this.id = id; this.p = null; } }
  class FCtx { constructor(up, cls, fn) { this.up = up; this.n = 0; this.cls = cls ?? null; this.fn = fn ?? null; } slot() { return this.n++; } }
  class Scope {
    constructor(up, kind, F) { this.up = up; this.kind = kind; this.m = new Map(); this.F = F ?? up?.F ?? null; this.imports = null; this.spec = up?.spec ?? null; }
    put(n, s, pos) { if (this.m.has(n) && !s.over && !this.m.get(n).fwd) bad(`"${n}" is declared twice.`, pos, 'Rename one of them, or delete the extra one.'); this.m.set(n, s); return s; }
  }
  // Finds a name. Returns {s: symbol, w: true when found outside an inline "with" constraint}.
  const look = (sc, n) => {
    let w = false;
    for (let c = sc; c; c = c.up) {
      let s = c.m.get(n); if (s) return { s, w };
      if (c.kind === 'class' || c.kind === 'with') { for (let b = c.spec?.base; b; b = b.base) { s = b.sc.m.get(n); if (s && !s.noinherit) return { s, w }; } }
      if (c.imports) for (const [pkg, one] of c.imports) if (one === '*' || one === n) { s = pkg.m.get(n); if (s) return { s, w }; }
      if (c.kind === 'with') w = true;
    }
    return null;
  };
  // The closest existing name, for "did you mean" hints.
  const near = (sc, n) => {
    let best = null, bd = 3; const seen = new Set();
    const dist = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; };
    const see = m => { for (const k of m.keys()) { if (seen.has(k) || k[0] === '$') continue; seen.add(k); const d = k.toLowerCase() === n.toLowerCase() ? 0.5 : dist(k, n); if (d < bd && d < Math.max(1.5, n.length / 2)) { bd = d; best = k; } } };
    for (let c = sc; c; c = c.up) { see(c.m); for (let b = c.spec?.base; b; b = b.base) see(b.sc.m); for (const [p] of c.imports ?? []) see(p.m); }
    return best;
  };
  const didYouMean = (sc, n, other) => { const m = near(sc, n); return m ? `Did you mean "${m}"?` : other; };

  const tkey = t => {
    switch (t.k) {
      case 'int': return t.enum ? 'e' + t.enum.id : t.struct ? 's' + t.struct.id : `i${t.w}${t.s ? 's' : ''}${t.f ? 'f' : ''}`;
      case 'class': return 'c' + t.c.id; case 'vif': return 'v' + t.i.name; case 'ustruct': return 'u' + t.id;
      case 'queue': case 'dyn': case 'mailbox': return t.k + '<' + (t.e ? tkey(t.e) : '') + '>'; case 'arr': return `a${t.n}<${tkey(t.e)}>`; case 'assoc': return `m<${tkey(t.key)},${tkey(t.e)}>`;
      default: return t.k;
    }
  };
  const cname = c => { const p = c.def?.params ?? []; return p.length ? `${c.name} #(${p.map(q => { const s = c.sc.m.get(q.name); return s?.k === 'type' ? tname(s.t) : s ? typeof s.v === 'string' ? `"${s.v}"` : String(typeof s.v === 'object' ? 'x' : s.v) : '?'; }).join(', ')})` : c.name; };
  const tname = t => { // for messages and $typename
    switch (t.k) {
      case 'int': if (t.enum) return t.enum.name ?? 'enum'; if (t.struct) return t.struct.name ?? 'struct'; if (t.w === 32 && t.s) return t.f ? 'integer' : 'int'; if (t.w === 8 && t.s && !t.f) return 'byte'; return (t.f ? 'logic' : 'bit') + (t.s ? ' signed' : '') + (t.w > 1 ? `[${t.w - 1}:0]` : '');
      case 'class': return cname(t.c); case 'vif': return 'virtual ' + t.i.name; case 'queue': return tname(t.e) + '[$]'; case 'dyn': return tname(t.e) + '[]'; case 'arr': return `${tname(t.e)}[${t.n}]`; case 'assoc': return `${tname(t.e)}[${tname(t.key)}]`; case 'ustruct': return t.name ?? 'struct';
      default: return t.k;
    }
  };
  const isA = (c, b) => { for (; c; c = c.base) if (c === b) return true; return false; };
  // Builds a function that makes a fresh default value.
  const maker = t => {
    switch (t.k) {
      case 'int': { const v = t.f ? V.allX(t.w) : V.mk(t.w, 0n); return () => v; }
      case 'real': return () => 0; case 'string': return () => ''; case 'event': return () => new FS.Ev();
      case 'queue': case 'dyn': return () => []; case 'assoc': return () => new Map();
      case 'arr': { const m = maker(t.e); return () => Array.from({ length: t.n }, m); }
      case 'ustruct': { const m = t.f.map(f => maker(f.t)); return () => m.map(x => x()); }
      default: return () => null;
    }
  };
  // Arrays and unpacked structs are copied on assignment; everything else is shared or immutable.
  const cloner = t => {
    const inner = t.e && cloner(t.e);
    switch (t.k) {
      case 'queue': case 'dyn': case 'arr': return inner ? v => v.map(inner) : v => v.slice();
      case 'assoc': return inner ? v => new Map([...v].map(([k, x]) => [k, inner(x)])) : v => new Map(v);
      case 'ustruct': { const c = t.f.map(f => cloner(f.t)); return v => v.map((x, i) => c[i] ? c[i](x) : x); }
      default: return null;
    }
  };
  const same = (t, a, b) => { // == on whole arrays and structs
    if (t.k === 'int') return V.same(a, b); if (t.k === 'assoc') return a.size === b.size && [...a].every(([k, v]) => b.has(k) && same(t.e, v, b.get(k)));
    if (t.k === 'ustruct') return t.f.every((f, i) => same(f.t, a[i], b[i])); if (t.e) return a.length === b.length && a.every((x, i) => same(t.e, x, b[i])); return a === b;
  };

  Object.assign(FS, { bad, INT, T, Obj, FCtx, Scope, look, near, didYouMean, tkey, tname, isA, maker, cloner, sameValue: same });
}
