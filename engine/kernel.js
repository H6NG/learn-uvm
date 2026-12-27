// The event scheduler. Each process is a generator; it yields a wait request and is resumed when that request is met.
{
  class SimError extends Error { constructor(msg, pos, hint) { super(msg); this.pos = pos; this.hint = hint; } }
  class Unsupported extends SimError {}

  class Signal {
    constructor(name, t, v) { this.name = name; this.t = t; this.v = v; this.lis = null; this.tr = null; }
  }
  class Ev { constructor() { this.lis = null; this.at = -1; } }
  class Halt extends Error {} // $finish: leave whatever is running, right now
  let pid = 0;
  class Proc {
    constructor(gen, parent) { this.id = ++pid; this.gen = gen; this.parent = parent; this.kids = null; this.done = false; this.killed = false; this.onEnd = null; this.tok = 0; }
  }

  class Kernel {
    constructor(opt = {}) {
      this.now = 0; this.active = []; this.head = 0; this.inactive = []; this.nba = []; this.heap = []; this.seq = 0;
      this.polls = []; this.cur = null; this.steps = 0; this.total = 0; this.stop = null; this.obs = []; this.post = [];
      this.maxSteps = opt.maxSteps ?? 4e6; this.maxTotal = opt.maxTotal ?? 6e7; this.maxTime = opt.maxTime ?? 1e9;
      this.onSignal = null;
    }
    // --- processes
    spawn(gen, parent = null) {
      const p = new Proc(gen, parent);
      if (parent) (parent.kids ??= new Set()).add(p);
      this.active.push(p, 0); return p;
    }
    kill(p) {
      if (p.done) return this.killKids(p);
      p.done = p.killed = true; p.tok++;
      this.killKids(p); this.finishProc(p);
    }
    killKids(p) { if (p.kids) for (const k of [...p.kids]) this.kill(k); }
    finishProc(p) {
      // Children left by join_none stay alive and are adopted by nobody, as in SystemVerilog.
      if (p.parent?.kids && !(p.kids && p.kids.size)) p.parent.kids.delete(p);
      let q = p.parent; while (q && q.done && q.kids && !q.kids.size) { q.parent?.kids?.delete(q); q = q.parent; }
      if (p.onEnd) { const l = p.onEnd; p.onEnd = null; for (const f of l) f(p); }
    }
    wake(p, tok) { if (p.tok === tok) { p.tok++; this.active.push(p, p.tok); } }
    step(p) {
      this.cur = p;
      const r = p.gen.next(p.res); p.res = undefined;
      if (r.done) { if (!p.done) { p.done = true; this.finishProc(p); } }
      else r.value(p, p.tok); // each wait request registers itself
      this.cur = null;
    }
    // Loops and calls count steps, so a loop that never lets time pass is caught instead of freezing.
    tick(pos) {
      if (++this.steps > this.maxSteps) throw new SimError(`This never lets time move on (stuck at ${this.now} ns).`, pos, 'A loop needs something that waits, such as @(posedge clk) or #10, on every trip through it.');
    }
    // --- wait requests
    delay(n) { return (p, tok) => { if (n > 0) this.at(this.now + n, p, tok); else this.inactive.push(p, tok); }; }
    at(t, p, tok) {
      const h = this.heap, e = { t, n: this.seq++, p, tok }; h.push(e); let i = h.length - 1;
      while (i) { const j = (i - 1) >> 1; if (h[j].t < e.t || (h[j].t === e.t && h[j].n < e.n)) break; h[i] = h[j]; i = j; } h[i] = e;
    }
    pop() {
      const h = this.heap, r = h[0], e = h.pop();
      if (h.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; const l = h[c], q = h[c + 1]; if (q && (q.t < l.t || (q.t === l.t && q.n < l.n))) c++; if (e.t < h[c].t || (e.t === h[c].t && e.n < h[c].n)) break; h[i] = h[c]; i = c; } h[i] = e; }
      return r;
    }
    // list: [{o: Signal|Ev, edge: 'pos'|'neg'|null, bit}]
    onAny(list) { return (p, tok) => { for (const w of list) (w.o.lis ??= []).push({ p, tok, edge: w.edge, bit: w.bit, iff: w.iff }); }; }
    poll(cond, pos) { return (p, tok) => { this.polls.push({ cond, p, tok, pos }); }; }
    onDone(procs, any) {
      return (p, tok) => {
        let left = 0;
        const f = () => { left--; if (any || !left) this.wake(p, tok); };
        for (const q of procs) if (!q.done) { left++; (q.onEnd ??= []).push(f); }
        if (!left || (any && procs.some(q => q.done))) this.wake(p, tok);
      };
    }
    trigger(ev) { ev.at = this.now; const l = ev.lis; if (l) { ev.lis = null; for (const w of l) if (w.fn) { w.fn(); (ev.lis ??= []).push(w); } else if (w.p.tok !== w.tok) continue; else if (w.iff && !w.iff()) (ev.lis ??= []).push(w); else this.wake(w.p, w.tok); } }
    // --- signals
    set(s, v) {
      const o = s.v; if (o === v) return;
      if (o instanceof FS.X4 && v instanceof FS.X4 && FS.V.same(o, v)) return;
      s.v = v; if (s.hist) { s.hist.push([this.now, v]); if (s.hist.length > 80) s.hist.splice(0, 40); }
      if (this.onSignal && s.tr !== null) this.onSignal(s, v);
      if (s.lis) this.notify(s, o, v);
    }
    touch(s) { if (this.onSignal && s.tr !== null) this.onSignal(s, s.v); if (s.lis) this.notify(s, null, null); } // an array element changed
    notify(s, o, v) {
      const l = s.lis; s.lis = null; let keep = null;
      for (const w of l) {
        if (w.p && w.p.tok !== w.tok) continue; // stale: woken by another event
        let hit = true;
        if (w.edge || w.bit !== undefined) {
          const b = w.bit ?? 0, a0 = o === null ? 0 : FS.V.slice(o, b, 1), a1 = v === null ? 0 : FS.V.slice(v, b, 1);
          if (w.edge === 'pos') hit = (a0 === 0 && a1 !== 0) || (a0 !== 1 && a1 === 1);
          else if (w.edge === 'neg') hit = (a0 === 1 && a1 !== 1) || (a0 !== 0 && a1 === 0);
          else hit = !FS.V.same(a0, a1);
          if (hit && w.edge && FS.V.known(a0) && a0 === a1) hit = false;
        }
        if (hit && w.iff && !w.iff()) hit = false;
        if (w.fn) { (keep ??= []).push(w); if (hit) w.fn(); }
        else if (hit) this.wake(w.p, w.tok);
        else (keep ??= []).push(w);
      }
      if (keep) s.lis = s.lis ? keep.concat(s.lis) : keep;
    }
    // A combinational block or continuous assign: rerun f whenever something it reads changes.
    comb(f, sigs) {
      let queued = false, busy = false; const run = { fn: true }; // a block never wakes itself with its own writes
      const go = () => { if (!queued && !busy) { queued = true; this.active.push(run, 0); } };
      run.call = () => { queued = false; busy = true; f(); busy = false; };
      for (const s of sigs) (s.lis ??= []).push({ fn: go });
      go();
    }
    // --- main loop
    drain() {
      while (this.head < this.active.length) {
        const p = this.active[this.head++], tok = this.active[this.head++];
        if (this.head > 4096) { this.active.splice(0, this.head); this.head = 0; }
        if (++this.steps > this.maxSteps) throw new SimError(`Time is stuck at ${this.now} ns: something keeps running without waiting.`, null);
        if (p.fn) p.call(); else if (!p.done && p.tok === tok) this.step(p);
        if (this.stop) return;
      }
      this.active.length = this.head = 0;
    }
    slot() { // everything that happens at the current time
      this.total += this.steps; this.steps = 0;
      if (this.total > this.maxTotal) throw new SimError('This run is too long for the practice simulator.', null, 'Check that something ends the simulation.');
      for (;;) {
        this.drain(); if (this.stop) return;
        if (this.polls.length) {
          const l = this.polls; this.polls = [];
          for (const w of l) if (w.p.tok === w.tok) { if (w.cond()) this.wake(w.p, w.tok); else this.polls.push(w); }
          if (this.active.length) continue;
        }
        if (this.inactive.length) { const l = this.inactive; this.inactive = []; for (let i = 0; i < l.length; i += 2) if (!l[i].done && l[i].tok === l[i + 1]) this.active.push(l[i], l[i + 1]); continue; }
        if (this.nba.length) { const l = this.nba; this.nba = []; for (const f of l) f(); if (this.active.length || this.polls.length) continue; }
        if (this.obs.length) { const l = this.obs; this.obs = []; for (const f of l) f(); if (this.active.length || this.polls.length) continue; }
        if (this.post.length) { const l = this.post; this.post = []; for (const f of l) f(); }
        return;
      }
    }
    halt(why) { this.stop = why; throw new Halt(); }
    run(until = Infinity) { // returns why it stopped: 'finish', 'fatal', 'idle', 'limit' or 'until'
      try { return this.loop(until); } catch (e) { if (e instanceof Halt) return this.stop; throw e; }
    }
    loop(until) {
      this.slot();
      while (!this.stop) {
        while (this.heap.length && (this.heap[0].p.done || this.heap[0].p.tok !== this.heap[0].tok)) this.pop();
        if (!this.heap.length) return 'idle';
        const t = this.heap[0].t;
        if (t > until) { this.now = until; return 'until'; }
        if (t > this.maxTime) return 'limit';
        this.now = t;
        while (this.heap.length && this.heap[0].t === t) { const e = this.pop(); if (!e.p.done && e.p.tok === e.tok) this.active.push(e.p, e.tok); }
        this.slot();
      }
      return 'finish';
    }
  }
  Object.assign(FS, { SimError, Unsupported, Signal, Ev, Proc, Kernel });
}
