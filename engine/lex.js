// Preprocessor and tokenizer. Output: tokens {t, v, pos}, t in id, kw, num, real, time, str, sys, op, eof.
{
  const KW = new Set(`alias always always_comb always_ff always_latch and assert assign assume automatic before begin bind bins binsof bit break byte case casex casez cell chandle checker class clocking config const constraint context continue cover covergroup coverpoint cross deassign default defparam design disable dist do edge else end endcase endclass endclocking endconfig endfunction endgenerate endgroup endinterface endmodule endpackage endprogram endproperty endsequence endtask enum event expect export extends extern final first_match for force foreach forever fork forkjoin function generate genvar if iff ifnone ignore_bins illegal_bins implements implies import initial inout input inside instance int integer interconnect interface intersect join join_any join_none let liblist local localparam logic longint matches modport module negedge new nexttime null or output package packed parameter posedge primitive priority program property protected pure rand randc randcase randsequence real realtime ref reg reject_on release repeat restrict return s_always sequence shortint shortreal signed soft solve static strong string struct super supply0 supply1 sync_accept_on table tagged task this throughout time timeprecision timeunit tri tri0 tri1 type typedef union unique unique0 unsigned until use uwire var vectored virtual void wait wait_order wand weak while wildcard wire with within wor xnor xor nand nor not buf`.split(/\s+/));
  const OPS = ['<<<=', '>>>=', '===', '!==', '==?', '!=?', '<<<', '>>>', '<<=', '>>=', '|->', '|=>', '<->', '->>', '&&&', "'{", '::', '&&', '||', '==', '!=', '<=', '>=', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '++', '--', '**', '->', '=>', ':=', ':/', '+:', '-:', '~&', '~|', '~^', '^~', '##', '.*', '@*'];
  const isId = c => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$' || (c >= '0' && c <= '9');
  const isStart = c => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';
  const isDig = c => c >= '0' && c <= '9';
  const IGNORED = new Set(['timescale', 'default_nettype', 'celldefine', 'endcelldefine', 'resetall', 'line', 'pragma']);

  class Lexer {
    // files: {name: text} for `include. defs: starting macros {name: text or true}.
    constructor(files = {}, defs = {}) {
      this.files = files; this.defs = new Map(); this.out = [];
      for (const k in defs) this.defs.set(k, { args: null, body: defs[k] === true ? '' : String(defs[k]) });
    }
    err(msg, pos, hint) { throw new FS.SimError(msg, pos, hint); }
    // at: when set, every token reports this position (text that came out of a macro).
    lex(s, file, at = null, depth = 0) {
      const out = this.out, n = s.length; let i = 0, line = 1, ls = 0;
      if (depth > 60) this.err('Macros expand into each other without end.', at);
      const conds = []; let skip = 0;
      const pos = () => at ?? { f: file, l: line, c: i - ls + 1 };
      const nl = () => { line++; ls = i + 1; };
      const ident = () => { const b = i; while (i < n && isId(s[i])) i++; return s.slice(b, i); };
      while (i < n) {
        const c = s[i];
        if (c === '\n') { nl(); i++; continue; }
        if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
        if (c === '/' && s[i + 1] === '/') { while (i < n && s[i] !== '\n') i++; continue; }
        if (c === '/' && s[i + 1] === '*') { const p = pos(); i += 2; while (i < n && !(s[i] === '*' && s[i + 1] === '/')) { if (s[i] === '\n') nl(); i++; } if (i >= n) this.err('This comment never ends.', p, 'Close it with */'); i += 2; continue; }
        if (c === '\\' && s[i + 1] === '\n') { i++; continue; }
        if (c === '`') {
          const p = pos(); i++; const name = ident();
          if (['ifdef', 'ifndef', 'elsif', 'else', 'endif'].includes(name)) {
            while (s[i] === ' ' || s[i] === '\t') i++;
            if (name === 'ifdef' || name === 'ifndef') { const m = ident(), on = this.defs.has(m) === (name === 'ifdef'); conds.push({ parent: skip, taken: on, p }); skip = skip || !on ? 1 : 0; }
            else {
              const k = conds.at(-1); if (!k) this.err(`\`${name} without a matching \`ifdef.`, p);
              if (name === 'endif') { conds.pop(); skip = k.parent; }
              else { const on = !k.taken && (name === 'else' || this.defs.has(ident())); skip = k.parent || !on ? 1 : 0; k.taken ||= on; }
            }
            continue;
          }
          if (skip) continue;
          if (name === 'define') {
            while (s[i] === ' ' || s[i] === '\t') i++;
            const m = ident(); let args = null;
            if (s[i] === '(') { const e = this.close(s, i, p); args = this.split(s.slice(i + 1, e)).map(a => { const q = a.indexOf('='); return q < 0 ? { n: a.trim() } : { n: a.slice(0, q).trim(), d: a.slice(q + 1).trim() }; }); i = e + 1; }
            let b = '';
            while (i < n && s[i] !== '\n') {
              if (s[i] === '\\' && s[i + 1] === '\n') { b += '\n'; i++; nl(); i++; continue; }
              if (s[i] === '/' && s[i + 1] === '/') { while (i < n && s[i] !== '\n' && !(s[i] === '\\' && s[i + 1] === '\n')) i++; continue; }
              b += s[i++];
            }
            this.defs.set(m, { args, body: b.trim() }); continue;
          }
          if (name === 'undef') { while (s[i] === ' ') i++; this.defs.delete(ident()); continue; }
          if (name === 'include') {
            while (s[i] === ' ') i++; const e = s.indexOf(s[i] === '<' ? '>' : '"', i + 1), f = s.slice(i + 1, e); i = e + 1;
            if (!(f in this.files)) this.err(`Can't find the file "${f}".`, p);
            this.lex(this.files[f], f, null, depth + 1); continue;
          }
          if (IGNORED.has(name)) { while (i < n && s[i] !== '\n') i++; continue; }
          if (name === '__FILE__') { out.push({ t: 'str', v: (at ?? { f: file }).f, pos: p }); continue; }
          if (name === '__LINE__') { out.push({ t: 'num', v: { w: 32, s: true, v: (at ?? { l: line }).l }, pos: p }); continue; }
          const d = this.defs.get(name);
          if (!d) this.err(`The macro \`${name} doesn't exist.`, p, name.startsWith('uvm') ? 'Check the spelling. UVM macros need `include "uvm_macros.svh" at the top, and this simulator only has the common ones.' : 'Check the spelling, or define it first.');
          let text = d.body;
          if (d.args) {
            let j = i; while (j < n && /\s/.test(s[j])) j++;
            if (s[j] !== '(') this.err(`\`${name} needs its arguments in parentheses.`, p);
            const e = this.close(s, j, p), given = this.split(s.slice(j + 1, e)).map(x => x.trim());
            for (let k = i; k <= e; k++) if (s[k] === '\n') { i = k; nl(); } i = e + 1;
            const map = new Map();
            if (given.length > d.args.length && !(given.length === 1 && given[0] === '')) this.err(`\`${name} takes ${d.args.length} argument${d.args.length === 1 ? '' : 's'}, but got ${given.length}.`, p);
            d.args.forEach((a, k) => { const g = given[k]; if (g === undefined || (g === '' && a.d !== undefined)) { if (a.d === undefined && g === undefined) this.err(`\`${name} needs ${d.args.length} arguments. "${a.n}" is missing.`, p); map.set(a.n, a.d ?? ''); } else map.set(a.n, g); });
            text = this.subst(text, map);
          }
          text = text.replace(/`\\`"/g, '\\"').replace(/`"/g, '"').replace(/``/g, '');
          this.lex(text, file, p, depth + 1); continue;
        }
        if (skip) { if (c === '"') { i++; while (i < n && s[i] !== '"') { if (s[i] === '\\') i++; if (s[i] === '\n') nl(); i++; } } i++; continue; }
        const p = pos();
        if (c === '"') {
          let v = ''; i++;
          while (s[i] !== '"') {
            if (i >= n || s[i] === '\n') this.err('This text never ends.', p, 'Close it with "');
            if (s[i] === '\\') { const e = s[++i]; if (e === '\n') nl(); else if (e >= '0' && e <= '7') { let o = e; while (o.length < 3 && s[i + 1] >= '0' && s[i + 1] <= '7') o += s[++i]; v += String.fromCharCode(parseInt(o, 8)); } else v += ({ n: '\n', t: '\t', r: '\r' })[e] ?? e; i++; }
            else v += s[i++];
          }
          i++; out.push({ t: 'str', v, pos: p }); continue;
        }
        if (c === '$' && isStart(s[i + 1] ?? '')) { i++; out.push({ t: 'sys', v: '$' + ident(), pos: p }); continue; }
        if (isStart(c)) { const v = ident(); out.push({ t: KW.has(v) ? 'kw' : 'id', v, pos: p }); continue; }
        if (isDig(c) || (c === "'" && /[0-9a-zA-Z]/.test(s[i + 1] ?? '') && /^'(s?[bodhBODH]\s*[0-9a-fA-FxXzZ?_]+|[01xXzZ](?![0-9a-zA-Z_]))/.test(s.slice(i, i + 40)))) { i = this.number(s, i, p); continue; }
        const op = OPS.find(o => s.startsWith(o, i));
        if (op) { i += op.length; out.push({ t: 'op', v: op, pos: p }); continue; }
        if ('()[]{}.,;:?=+-*/%&|^~!<>@#\'$'.includes(c)) { i++; out.push({ t: 'op', v: c, pos: p }); continue; }
        this.err(`I don't understand the character "${c}" here.`, p);
      }
      if (conds.length) this.err('This `ifdef has no matching `endif.', conds.at(-1).p);
      return out;
    }
    number(s, i, p) {
      const rest = s.slice(i, i + 200); let m;
      if ((m = /^(\d[\d_]*)?\s*'(s?)([bodhBODH])\s*([0-9a-fA-FxXzZ?_]+)/.exec(rest))) {
        const base = { b: 1, o: 3, d: 0, h: 4 }[m[3].toLowerCase()], txt = m[4].replace(/_/g, '').toLowerCase().replace(/\?/g, 'z');
        const sized = !!m[1]; let w = sized ? parseInt(m[1].replace(/_/g, ''), 10) : 32, v = 0n, x = 0n;
        if (!base) { if (/^[xz]$/.test(txt)) { x = FS.V.ones(w); v = txt === 'z' ? x : 0n; } else if (/^\d+$/.test(txt)) v = BigInt(txt); else this.err(`"${m[4]}" isn't a decimal number.`, p); }
        else for (const ch of txt) { const b = BigInt(base), f = FS.V.ones(base); v <<= b; x <<= b; if (ch === 'x') x |= f; else if (ch === 'z') { x |= f; v |= f; } else { const d = parseInt(ch, 16); if (d >= 1 << base) this.err(`The digit "${ch}" doesn't belong in this kind of number.`, p); v |= BigInt(d); } }
        if (base && /^[xz]/.test(txt)) { const have = txt.length * base; if (have < w) { const hi = FS.V.ones(w) & ~FS.V.ones(have); x |= hi; if (txt[0] === 'z') v |= hi; } }
        this.out.push({ t: 'num', v: { w, s: !!m[2], v: FS.V.mk(w, v, x), sized }, pos: p }); return i + m[0].length;
      }
      if ((m = /^'([01xXzZ])/.exec(rest))) { this.out.push({ t: 'num', v: { fill: m[1].toLowerCase() }, pos: p }); return i + 2; }
      if ((m = /^\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?/.exec(rest))) {
        const u = /^(fs|ps|ns|us|ms|s)(?![A-Za-z0-9_])/.exec(rest.slice(m[0].length)), val = Number(m[0].replace(/_/g, ''));
        if (u) { this.out.push({ t: 'time', v: val * { fs: 1e-6, ps: 1e-3, ns: 1, us: 1e3, ms: 1e6, s: 1e9 }[u[1]], pos: p }); return i + m[0].length + u[0].length; }
        if (m[1] || m[2]) this.out.push({ t: 'real', v: val, pos: p });
        else this.out.push({ t: 'num', v: { w: 32, s: true, v: val >>> 0 }, pos: p });
        return i + m[0].length;
      }
      this.err('This number is not written correctly.', p);
    }
    close(s, i, p) { // index of the ) matching s[i]
      let d = 0; const n = s.length;
      for (let j = i; j < n; j++) {
        const c = s[j];
        if (c === '"') { j++; while (j < n && s[j] !== '"') { if (s[j] === '\\') j++; j++; } }
        else if (c === '(' || c === '[' || c === '{') d++;
        else if (c === ')' || c === ']' || c === '}') { if (!--d) return j; }
      }
      this.err('This opening parenthesis is never closed.', p);
    }
    split(t) { // on top-level commas
      const r = []; let d = 0, b = 0;
      for (let j = 0; j < t.length; j++) {
        const c = t[j];
        if (c === '"') { j++; while (j < t.length && t[j] !== '"') { if (t[j] === '\\') j++; j++; } }
        else if (c === '(' || c === '[' || c === '{') d++; else if (c === ')' || c === ']' || c === '}') d--;
        else if (c === ',' && !d) { r.push(t.slice(b, j)); b = j + 1; }
      }
      r.push(t.slice(b)); return r;
    }
    subst(t, map) { // replace argument names, but not inside ordinary "text"
      return t.replace(/"(?:[^"\\`]|\\.)*"|[A-Za-z_][A-Za-z0-9_$]*/g, m => m[0] !== '"' && map.has(m) ? map.get(m) : m);
    }
  }
  FS.Lexer = Lexer; FS.KEYWORDS = KW;
}
