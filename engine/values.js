// Values and arithmetic.
// A known vector up to 32 bits is a JS number (always unsigned), a wider one is a BigInt.
// A vector with any unknown bit is an X4: bit i is unknown when x has bit i set, and then v says X (0) or Z (1).
const FS = globalThis.FS ??= {};
{
  class X4 { constructor(v, x) { this.v = v; this.x = x; } }
  const big = a => typeof a === 'bigint' ? a : typeof a === 'number' ? BigInt(a) : a.v;
  const unk = a => a instanceof X4 ? a.x : 0n;
  const ones = w => (1n << BigInt(w)) - 1n;
  const mk = (w, v, x = 0n) => {
    const m = ones(w); v &= m; x &= m;
    return x ? new X4(v, x) : w <= 32 ? Number(v) : v;
  };
  const allX = w => new X4(0n, ones(w));
  const known = a => !(a instanceof X4);
  const mask32 = w => w >= 32 ? 0xffffffff : (2 ** w) - 1;
  // Signed reading of a w-bit value.
  const sgn = (a, w) => typeof a === 'number' ? (w >= 32 ? a | 0 : (a << (32 - w)) >> (32 - w)) : BigInt.asIntN(w, big(a));
  const num = (a, w, s) => { // JS number, for indexes, delays and counts
    if (a instanceof X4) return NaN;
    return Number(s ? sgn(a, w) : a);
  };
  const truthy = a => typeof a === 'number' ? a !== 0 : a instanceof X4 ? (a.v & ~a.x) !== 0n : a !== 0n;
  // Resize from w1 to w2, sign-extending when s.
  const resize = (w1, w2, s) => {
    if (w1 === w2) return null;
    if (w2 < w1) {
      if (w1 <= 32) { const m = mask32(w2); return a => typeof a === 'number' ? (a & m) >>> 0 : mk(w2, a.v, a.x); }
      return a => mk(w2, big(a), unk(a));
    }
    if (!s) return w2 <= 32 ? a => a : a => a instanceof X4 ? a : BigInt(a);
    return a => {
      if (typeof a === 'number' && w2 <= 32) return (sgn(a, w1) & mask32(w2)) >>> 0;
      return mk(w2, BigInt.asIntN(w1, big(a)), a instanceof X4 ? BigInt.asIntN(w1, a.x) : 0n);
    };
  };
  const two = w => a => a instanceof X4 ? mk(w, a.v & ~a.x) : a; // 4-state to 2-state: unknown becomes 0

  const cmp = f => (a, b) => (a instanceof X4 || b instanceof X4) ? allX(1) : f(a, b) ? 1 : 0;
  const bin = {
    '+': w => { const m = mask32(w); return w <= 32 ? (a, b) => typeof a === 'number' && typeof b === 'number' ? ((a + b) & m) >>> 0 : allX(w) : (a, b) => known(a) && known(b) ? BigInt.asUintN(w, a + b) : allX(w); },
    '-': w => { const m = mask32(w); return w <= 32 ? (a, b) => typeof a === 'number' && typeof b === 'number' ? ((a - b) & m) >>> 0 : allX(w) : (a, b) => known(a) && known(b) ? BigInt.asUintN(w, a - b) : allX(w); },
    '*': w => { const m = mask32(w); return w <= 32 ? (a, b) => typeof a === 'number' && typeof b === 'number' ? (Math.imul(a, b) & m) >>> 0 : allX(w) : (a, b) => known(a) && known(b) ? BigInt.asUintN(w, a * b) : allX(w); },
    '/': (w, s) => (a, b) => { if (!known(a) || !known(b) || !truthy(b)) return allX(w); return s ? mk(w, BigInt(sgn(a, w)) / BigInt(sgn(b, w))) : w <= 32 ? Math.floor(a / b) : a / b; },
    '%': (w, s) => (a, b) => { if (!known(a) || !known(b) || !truthy(b)) return allX(w); return s ? mk(w, BigInt(sgn(a, w)) % BigInt(sgn(b, w))) : a % b; },
    '**': (w, s) => (a, b) => { if (!known(a) || !known(b)) return allX(w); let r = 1n, x = big(a), n = big(b); while (n > 0n) { if (n & 1n) r = BigInt.asUintN(w, r * x); x = BigInt.asUintN(w, x * x); n >>= 1n; } return mk(w, r); },
    '&': w => (a, b) => { if (typeof a === 'number' && typeof b === 'number') return (a & b) >>> 0; if (known(a) && known(b)) return a & b; const z = (~big(a) & ~unk(a)) | (~big(b) & ~unk(b)); return mk(w, big(a) & big(b) & ~unk(a) & ~unk(b), (unk(a) | unk(b)) & ~z); },
    '|': w => (a, b) => { if (typeof a === 'number' && typeof b === 'number') return (a | b) >>> 0; if (known(a) && known(b)) return a | b; const o = (big(a) & ~unk(a)) | (big(b) & ~unk(b)); return mk(w, o, (unk(a) | unk(b)) & ~o); },
    '^': w => (a, b) => { if (typeof a === 'number' && typeof b === 'number') return (a ^ b) >>> 0; if (known(a) && known(b)) return a ^ b; const x = unk(a) | unk(b); return mk(w, (big(a) ^ big(b)) & ~x, x); },
  };
  const not = w => a => typeof a === 'number' ? (~a & mask32(w)) >>> 0 : mk(w, ~big(a) & ~unk(a), unk(a));
  const eq = (a, b) => {
    if (known(a) && known(b)) return a === b ? 1 : 0;
    const x = unk(a) | unk(b);
    return ((big(a) ^ big(b)) & ~x) ? 0 : allX(1);
  };
  const same = (a, b) => known(a) && known(b) ? a === b : unk(a) === unk(b) && big(a) === big(b); // ===
  const wild = (a, b) => { // ==? : unknown bits on the right match anything
    const care = ~unk(b);
    if (unk(a) & care) return allX(1);
    return ((big(a) ^ big(b)) & care) ? 0 : 1;
  };
  const rel = (op, w, s) => {
    const f = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b }[op];
    return cmp(s ? (a, b) => f(sgn(a, w), sgn(b, w)) : f);
  };
  const shl = w => (a, n) => { if (!known(n)) return allX(w); n = Number(n); if (n >= w) return mk(w, 0n); return typeof a === 'number' ? (n > 31 ? 0 : ((a << n) & mask32(w)) >>> 0) : mk(w, big(a) << BigInt(n), unk(a) << BigInt(n)); };
  const shr = (w, s) => (a, n) => {
    if (!known(n)) return allX(w); n = Number(n);
    if (s) { n = Math.min(n, w); return known(a) ? mk(w, BigInt(sgn(a, w)) >> BigInt(n)) : mk(w, BigInt.asIntN(w, a.v) >> BigInt(n), BigInt.asIntN(w, a.x) >> BigInt(n)); }
    if (n >= w) return mk(w, 0n);
    return typeof a === 'number' ? (a >>> n) : mk(w, big(a) >> BigInt(n), unk(a) >> BigInt(n));
  };
  const reduce = {
    '&': w => a => known(a) ? (big(a) === ones(w) ? 1 : 0) : ((~a.v & ~a.x & ones(w)) ? 0 : allX(1)),
    '|': () => a => known(a) ? (truthy(a) ? 1 : 0) : (truthy(a) ? 1 : allX(1)),
    '^': () => a => { if (!known(a)) return allX(1); let n = 0, v = big(a); while (v) { n ^= Number(v & 1n); v >>= 1n; } return n; },
  };
  const slice = (a, lo, w) => { // w bits starting at lo; may be X4
    if (typeof a === 'number' && w <= 32) return lo > 31 ? 0 : ((a >>> lo) & mask32(w)) >>> 0;
    return mk(w, big(a) >> BigInt(lo), unk(a) >> BigInt(lo));
  };
  const patch = (a, W, lo, w, b) => { // a (W bits) with w bits at lo replaced by b
    if (typeof a === 'number' && typeof b === 'number' && W <= 32) { const m = (mask32(w) << lo) >>> 0; return ((a & ~m) | ((b << lo) & m)) >>> 0; }
    const L = BigInt(lo), m = ones(w) << L;
    return mk(W, (big(a) & ~m) | ((big(b) << L) & m), (unk(a) & ~m) | ((unk(b) << L) & m));
  };
  const concat = ws => vs => {
    let v = 0n, x = 0n, W = 0;
    for (let i = 0; i < vs.length; i++) { const s = BigInt(ws[i]); v = (v << s) | big(vs[i]); x = (x << s) | unk(vs[i]); W += ws[i]; }
    return mk(W, v, x);
  };
  const digits = (a, w, bits) => { // binary, octal and hex text with x and z
    const n = Math.ceil(w / bits); let s = '';
    for (let i = n - 1; i >= 0; i--) {
      const m = ones(bits), sh = BigInt(i * bits), x = (unk(a) >> sh) & m, v = (big(a) >> sh) & m;
      const full = ones(Math.min(bits, w - i * bits));
      s += !x ? v.toString(1 << bits) : x === full ? (v === 0n ? 'x' : v === full ? 'z' : 'X') : (v & x) === x ? 'Z' : 'X';
    }
    return s;
  };
  const dec = (a, w, s) => known(a) ? String(s ? sgn(a, w) : a) : a.x === ones(w) ? (a.v === 0n ? 'x' : a.v === ones(w) ? 'z' : 'X') : 'X';
  Object.assign(FS, { X4, V: { big, unk, ones, mk, allX, known, sgn, num, truthy, resize, two, bin, not, eq, same, wild, rel, shl, shr, reduce, slice, patch, concat, digits, dec } });
}
