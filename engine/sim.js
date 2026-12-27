// Puts it together: files in, a recorded run out.
{
  const { SimError, Unsupported, V } = FS;
  // opt: {files: [{name, text}], includes: {name: text}, defines, top, seed, plus, maxTime, waves: [name filter]}
  class Sim {
    constructor(opt) {
      this.opt = opt; this.log = []; this.trace = []; this.waves = { sigs: [], ch: [] }; this.line = ''; this.error = null; this.end = null;
      this.K = new FS.Kernel({ maxTime: opt.maxTime ?? 1e6, maxSteps: opt.maxSteps, maxTotal: opt.maxTotal }); const K = this.K;
      this.C = new FS.Compiler(K, { seed: opt.seed ?? 1, plus: opt.plus, out: s => this.print(s), note: (k, m, p) => this.push({ sev: k, text: m, pos: p }), xray: (k, a) => this.trace.length < 200000 && this.trace.push({ t: K.now, k, a, n: this.log.length }) });
    }
    print(s) { this.line += s; let i; while ((i = this.line.indexOf('\n')) >= 0) { this.push({ sev: 'text', text: this.line.slice(0, i) }); this.line = this.line.slice(i + 1); } }
    push(e) { if (this.log.length >= 20000) { if (this.log.length === 20000) { this.log.push({ t: this.K.now, sev: 'warning', text: 'The log is full. Later lines are not shown.' }); } return; } this.log.push({ t: this.K.now, ...e }); }
    fail(e) {
      if (e instanceof RangeError && /call stack/i.test(e.message)) e = new SimError('Something keeps calling itself without end.', null, 'Look for a function or task that calls itself.');
      if (!(e instanceof SimError)) e = Object.assign(new SimError('The simulator itself hit a problem: ' + e.message, null, 'This is a bug in First Silicon, not in your code.'), { stack2: e.stack });
      this.error = { msg: e.message, pos: e.pos ?? null, hint: e.hint ?? null, kind: e instanceof Unsupported ? 'unsupported' : 'error', t: this.K.now, stack: e.stack2 };
    }
    build() {
      try {
        const L = new FS.Lexer(this.opt.includes ?? {}, this.opt.defines ?? {}); for (const f of this.opt.files) { this.C.load(new FS.Parser([...L.lex(f.text, f.name)]).file()); L.out = []; }
        const top = this.opt.top ?? [...this.C.mods.values()].filter(m => m.kind === 'module').at(-1)?.name; if (!top) throw new SimError('There is no module to run.', null);
        this.phase = 'build'; const K = this.K;
        K.onSignal = (s, v) => { if (s.tr >= 0 && this.waves.ch.length < 400000) this.waves.ch.push([K.now, s.tr, this.enc(s, v)]); };
        this.C.start([].concat(top)); this.warns = this.C.warns;
        for (const s of this.C.sigs) { if (s.t.k !== 'int' || !s.path || s.path.startsWith('.')) { s.tr = null; continue; } s.tr = this.waves.sigs.length; this.waves.sigs.push({ path: s.path, w: s.t.w, en: s.t.enum?.name ?? null }); this.waves.ch.push([0, s.tr, this.enc(s, s.v)]); }
        this.phase = 'run'; return true;
      } catch (e) { this.fail(e); this.error.build = true; return false; }
    }
    enc(s, v) { return s.t.enum ? FS.enumName(s.t, v) ?? V.dec(v, s.t.w, s.t.s) : s.t.w === 1 ? V.digits(v, 1, 1) : V.digits(v, s.t.w, 4); }
    run(until) {
      try { this.end = this.K.run(until); if (this.end !== 'until') { for (const f of this.C.finals ?? []) f(); if (this.line) this.print('\n'); } } catch (e) { this.fail(e); this.end = 'error'; }
      return this;
    }
    sig(path) { return this.C.sigs.find(s => s.path === path); }
    poke(path, v) { const s = this.sig(path); this.K.set(s, V.mk(s.t.w, BigInt(v))); }
    peek(path) { const s = this.sig(path); return V.known(s.v) ? Number(s.v) : null; }
    result() { return { log: this.log, trace: this.trace, waves: this.waves, error: this.error, end: this.end, time: this.K.now, warns: this.warns ?? [], steps: this.K.total, cover: this.C.coverage() }; }
  }
  FS.Sim = Sim;
  FS.simulate = opt => { const s = new Sim(opt); if (s.build()) s.run(); return s.result(); };
}
