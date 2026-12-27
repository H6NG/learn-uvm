// Constrained randomization for small problems.
// First it samples the allowed ranges and rejects misfits, which keeps every solution equally likely.
// If that keeps missing, it searches value by value.
{
  const { V } = FS;
  class Rng { // sfc32
    constructor(seed) { this.a = 0x9e3779b9; this.b = 0x243f6a88; this.c = seed >>> 0; this.d = 1; for (let i = 0; i < 15; i++) this.u32(); }
    u32() { const t = (((this.a + this.b) | 0) + this.d) | 0; this.d = (this.d + 1) | 0; this.a = this.b ^ (this.b >>> 9); this.b = (this.c + (this.c << 3)) | 0; this.c = (this.c << 21) | (this.c >>> 11); this.c = (this.c + t) | 0; return t >>> 0; }
    below(n) { return n <= 1 ? 0 : Math.floor((this.u32() / 4294967296) * n); }
    big(n) { let v = 0n, m = n; do { v = (v << 32n) | BigInt(this.u32()); m >>= 32n; } while (m > 0n); v = (v << 32n) | BigInt(this.u32()); return v % n; }
    shuffle(l) { for (let i = l.length - 1; i > 0; i--) { const j = this.below(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; }
  }
  const cut = (a, b) => { const r = []; for (const [l, h] of a) for (const [m, k] of b) { const x = l > m ? l : m, y = h < k ? h : k; if (x <= y) r.push([x, y]); } return r; };
  const merge = l => { l = l.filter(([a, b]) => a <= b).sort((a, b) => a[0] < b[0] ? -1 : 1); const r = []; for (const [a, b] of l) { const p = r.at(-1); if (p && a <= p[1] + 1n) { if (b > p[1]) p[1] = b; } else r.push([a, b]); } return r; };
  const size = d => d.reduce((n, [a, b]) => n + (b - a + 1n), 0n);
  const pick = (d, rng) => { let n = size(d); n = n <= 4294967296n ? BigInt(rng.below(Number(n))) : rng.big(n); for (const [a, b] of d) { const k = b - a + 1n; if (n < k) return a + n; n -= k; } };

  // vars: [{i: property index, t, randc, dom, set}]; cons: compiled constraints; fr: frame whose self is the object.
  FS.solve = (obj, vars, cons, fr, rng) => {
    const p = obj.p, old = vars.map(v => p[v.i]), at = new Map(vars.map((v, k) => [v.i, k]));
    const full = t => t.enum ? merge(t.enum.vals.map(v => { const n = t.s ? BigInt(V.sgn(v, t.w)) : V.big(v); return [n, n]; })) : t.s ? [[-(1n << BigInt(t.w - 1)), (1n << BigInt(t.w - 1)) - 1n]] : [[0n, (1n << BigInt(t.w)) - 1n]];
    const dom = vars.map(v => v.dom ?? full(v.t)), dist = new Map(), checks = [];
    const put = (k, n) => { const v = vars[k]; p[v.i] = V.mk(v.t.w, n); v.set?.(p[v.i]); };
    const restore = () => { vars.forEach((v, k) => { p[v.i] = old[k]; v.set?.(old[k]); }); return false; };
    const walk = l => { // ranges for single variables are taken out up front; the rest is checked after picking
      for (const c of l) {
        if (c.k === 'if' && !c.cv.some(i => at.has(i))) { walk(c.c(fr) ? c.a : c.b ?? []); continue; }
        if (c.k === 'dist' && at.has(c.i) && !c.soft) { dist.set(at.get(c.i), c.items(fr)); continue; }
        if (c.dom && at.has(c.i) && !c.dv.some(i => at.has(i))) { const k = at.get(c.i); dom[k] = cut(dom[k], merge(c.dom(fr))); if (c.exact) continue; }
        checks.push(c);
      }
    };
    walk(cons.filter(c => !c.soft)); const soft = cons.filter(c => c.soft);
    const ok = c => c.k === 'if' ? (c.c(fr) ? c.a : c.b ?? []).every(ok) : c.k === 'dist' ? c.items(fr).some(([a, b]) => { const v = c.v(fr); return v >= a && v <= b; }) : c.f(fr);
    for (const [k, items] of dist) { const l = items.map(([a, b, w]) => cut(dom[k], [[a, b]]).map(([x, y]) => [x, y, w])).flat().filter(x => x[2] > 0); if (!l.length) return restore(); dist.set(k, l); }
    if (dom.some(d => !d.length)) return restore();
    const draw = k => {
      const l = dist.get(k); if (l) { let n = rng.u32() / 4294967296 * l.reduce((s, x) => s + x[2], 0); for (const x of l) { n -= x[2]; if (n < 0) return pick([[x[0], x[1]]], rng); } return l.at(-1)[1]; }
      const v = vars[k];
      if (v.randc && v.t.w <= 16) { const key = '$rc' + v.i; let q = (obj[key] ??= []).filter(n => dom[k].some(([a, b]) => n >= a && n <= b)); if (!q.length) { q = []; for (const [a, b] of dom[k]) for (let n = a; n <= b; n++) q.push(n); rng.shuffle(q); } const n = q.pop(); obj[key] = q; return n; }
      return pick(dom[k], rng);
    };
    const attempt = (cs, tries) => { for (let t = 0; t < tries; t++) { for (let k = 0; k < vars.length; k++) put(k, draw(k)); if (cs.every(ok)) return true; } return false; };
    if (soft.length && attempt([...checks, ...soft], 60)) return true;
    if (attempt(checks, checks.length ? 250 : 1)) return true;

    // A variable that must equal something made of other variables goes after them.
    const tied = new Set(checks.filter(c => c.dom && c.eq && c.dv.some(i => at.has(i))).map(c => at.get(c.i))); let order = []; const need = checks.map(c => new Set(c.vars.filter(i => at.has(i)).map(i => at.get(i)))); let budget = 30000;
    const go = n => {
      if (n === order.length) return true;
      const k = order[n], done = new Set(order.slice(0, n + 1)), due = checks.filter((c, i) => need[i].has(k) && [...need[i]].every(x => done.has(x)));
      let list; const eq = checks.find(c => c.dom && c.eq && c.i === vars[k].i && c.dv.every(i => !at.has(i) || (at.get(i) !== k && done.has(at.get(i)))));
      if (eq) list = cut(dom[k], eq.dom(fr)).map(r => r[0]);
      else if (size(dom[k]) <= 4096n) { list = []; for (const [a, b] of dom[k]) for (let x = a; x <= b; x++) list.push(x); rng.shuffle(list); }
      else list = Array.from({ length: 64 }, () => pick(dom[k], rng)).concat(dom[k].flat());
      for (const x of list) { if (--budget < 0) return false; put(k, x); if (due.every(ok) && go(n + 1)) return true; }
      return false;
    };
    if (checks.some((c, i) => !need[i].size && !ok(c))) return restore(); // nothing left to pick could fix this one
    for (let t = 0; t < 8; t++) { order = rng.shuffle(vars.map((_, k) => k)); order = [...order.filter(k => !tied.has(k)), ...order.filter(k => tied.has(k))]; budget = 30000; if (go(0)) return true; if (budget > 0 && !tied.size && vars.every((_, k) => size(dom[k]) <= 4096n)) break; }
    return restore();
  };
  Object.assign(FS, { Rng });
}
