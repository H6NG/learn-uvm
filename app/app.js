// The screens: path, lessons, tape-out, cabinet.
{
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], esc = FS.esc, main = $('#main');
  const mark = ok => `<span class="mark ${ok === true ? 'ok' : ok === false ? 'no' : ''}" aria-hidden="true">${ok === true ? '✓' : ok === false ? '✕' : '?'}</span>`, bug = id => FS.BUGS.find(b => b.id === id);

  // ---- progress
  const M = FS.store, P = M.P, edit = M.edit;
  M.onstate = ok => { const t = ok ? '' : 'This browser isn’t saving your progress. That can happen in a private window, or when the disk is full. Go to the Path page and save your progress to a file before you close this.'; if ($('#keep').textContent !== t) $('#keep').textContent = t; };
  M.onstate(M.working());
  let tt; const toast = s => { $('#toast').textContent = s; clearTimeout(tt); tt = setTimeout(() => { $('#toast').textContent = ''; }, 6000); };
  const int = (x, max) => Number.isInteger(x) && x >= 0 && x <= max ? x : 0;
  const pin = id => { const fresh = !P.bugs[id]; if (fresh) edit(p => { p.bugs[id] = Date.now(); }); return fresh; };
  const finish = (l, stars = 1) => { if (!(P.done[l.id] >= stars)) edit(p => { p.done[l.id] = stars; }); bar(); };

  // ---- running code in the background
  let W = null, wid = 0;
  const stopSim = () => { W?.end('stopped'); };
  const simulate = (jobs, each = () => { }) => new Promise(res => {
    stopSim(); const out = [], id = ++wid; let w, timer, url;
    const end = why => { clearTimeout(timer); w?.terminate(); if (url) URL.revokeObjectURL(url); if (W?.id === id) W = null; if (why === 'stopped') return res(null); while (out.length < jobs.length) out.push({ log: [], trace: [], waves: { sigs: [], ch: [] }, time: 0, warns: [], end: 'error', error: { late: true, msg: 'This took too long, so I stopped it.', hint: 'Is there a loop that never ends, or far too many items?', pos: null, t: 0 } }); res(out); };
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => end('late'), 20000); };
    W = { id, end }; arm();
    const got = r => { out.push(r); each(r, out.length - 1); if (out.length === jobs.length) end('done'); else arm(); };
    // Without a background worker, run right here. The engine still stops endless loops by itself.
    const inline = () => { w?.terminate(); w = null; clearTimeout(timer); (async () => { for (const j of jobs) { await new Promise(r => setTimeout(r)); if (W?.id !== id) return; got(FS.simulate(j)); } })(); };
    try {
      url = URL.createObjectURL(new Blob([$('#engine').textContent, '\nonmessage=e=>{for(const j of e.data)postMessage(FS.simulate(j))}'], { type: 'text/javascript' }));
      w = new Worker(url); w.onmessage = e => got(e.data); w.onerror = e => { e.preventDefault(); if (out.length) end('late'); else inline(); }; w.postMessage(jobs);
    } catch { inline(); }
  });

  // ---- header, path, cabinet
  const bar = (here = '') => { if (here) bar.here = here; const n = Object.keys(P.bugs).filter(bug).length; $('#bar').innerHTML = `<a class="logo" href="#/">First Silicon</a><span class="here">${esc(bar.here ?? '')}</span><a href="#/">Path</a><a href="#/sheet">Cheat sheet</a><a href="#/bench">Free bench</a><a href="#/cabinet">Bug cabinet: ${n} of ${FS.BUGS.length}</a>`; };
  const board = (el, next) => {
    const w = el.clientWidth, cols = w > 900 ? 4 : w > 560 ? 3 : 2, cw = 1200 / cols, k = cols === 4 ? 1 : cols === 3 ? 1.15 : 1.7, rh = 168 * k, rows = Math.ceil(FS.CHAPTERS.length / cols);
    const at = i => { const r = Math.floor(i / cols), c = i % cols; return [(r % 2 ? cols - 1 - c : c) * cw + cw / 2, r * rh + rh / 2 + 6]; };
    let trace = '', chips = '';
    FS.CHAPTERS.forEach((c, i) => {
      const [x, y] = at(i), built = FS.LESSONS.filter(l => l.ch === c.n), done = built.filter(l => P.done[l.id]).length, bw = cw - 70 * Math.min(k, 1.2), bh = 92 * k;
      if (i) { const [px, py] = at(i - 1); trace += `<path d="${py === y ? `M${px} ${py}H${x}` : `M${px} ${py}V${y}`}" fill="none" stroke="${built.length ? '#f2b48c' : '#6f9ae6'}" stroke-width="${built.length ? 7 : 4}"/>`; }
      const legs = Array.from({ length: c.lessons }, (_, j) => { const lx = x - bw / 2 + (j + 1) * bw / (c.lessons + 1) - 7; return `<path d="M${lx} ${y - bh / 2 - 11}h14v${bh + 22}h-14z" fill="${j < done ? '#f2b48c' : '#a9b6d1'}"/>`; }).join('');
      const lines = c.title.split(' ').reduce((a, s) => { const l = a.at(-1); if ((l + ' ' + s).length * 10.5 * k > bw - 24) a.push(s); else a[a.length - 1] = (l + ' ' + s).trim(); return a; }, ['']);
      const body = `${legs}<rect class="body" x="${x - bw / 2}" y="${y - bh / 2}" width="${bw}" height="${bh}" rx="4" fill="#141a2b"/><circle cx="${x - bw / 2 + 13}" cy="${y - bh / 2 + 13}" r="4.5" fill="#56617d"/>${lines.map((l, j) => `<text x="${x}" y="${y - bh / 2 + 36 * k + j * 23 * k - (lines.length - 1) * 5 * k}" font-size="${22 * k}" text-anchor="middle">${esc(l)}</text>`).join('')}<text x="${x}" y="${y + bh / 2 - 11 * k}" font-size="${16 * k}" text-anchor="middle" style="fill:${built.length ? '#f2b48c' : '#b9c4db'}">${c.n}: ${built.length ? `${done} of ${built.length} done` : `later, ${c.lessons} lesson${c.lessons > 1 ? 's' : ''}`}</text>`;
      const first = built.find(l => !P.done[l.id]) ?? built[0]; chips += first ? `<a href="#/lesson/${first.id}" aria-label="Chapter ${c.n}, ${esc(c.title)}">${body}</a>` : `<g>${body}</g>`;
      if (next && next.ch === c.n) { const s = 74 * k; chips += `<g transform="translate(${x + bw / 2 - s * .6} ${y - bh / 2 - s * .62}) rotate(24 ${s / 2} ${s / 2})" pointer-events="none">${FS.beetle(37, { size: s })}</g>`; }
    });
    el.innerHTML = `<svg class="path" viewBox="0 0 1200 ${rows * rh + 12}" role="group" aria-label="The path, as a circuit board">${trace}${chips}</svg>`;
  };
  const when = t => { const d = new Date(t), h = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `today at ${h}` : `on ${d.toLocaleDateString([], { day: 'numeric', month: 'long' })} at ${h}`; };
  const home = () => {
    bar('Learn UVM by catching bugs'); const open = FS.LESSONS.find(l => '#/lesson/' + l.id === P.last && !P.done[l.id]), next = open ?? FS.LESSONS.find(l => !P.done[l.id]), n = FS.LESSONS.filter(l => P.done[l.id]).length, got = FS.BUGS.filter(b => P.bugs[b.id]).length, begun = M.some();
    main.innerHTML = `<section class="board"><div class="wrap"><div class="hero"><div><h1>Learn UVM by catching bugs</h1><p>${begun ? `Welcome back. ${n || got ? `You’ve finished ${n} of ${FS.LESSONS.length} lessons and caught ${got} of ${FS.BUGS.length} bugs. ` : ''}Everything is where you left it.` : 'These chips have bugs hidden inside. You build the testbench that finds them, in real SystemVerilog, right on this page.'}</p></div><div class="acts"><button id="to">Your progress</button>${next ? `<a class="btn main" href="#/lesson/${next.id}">${begun ? 'Continue' : 'Start'}: ${esc(next.title)}</a>` : '<a class="btn main" href="#/cabinet">Look at your bugs</a>'}</div></div><div id="map"></div></div></section>
<section class="band"><div class="wrap"><h2>All lessons</h2><p>Nothing is locked. Start at the top, or jump to what you need.</p>${FS.CHAPTERS.map(c => { const ls = FS.LESSONS.filter(l => l.ch === c.n); return ls.length ? `<h3 class="chap" id="ch${c.n}">${c.n}. ${esc(c.title)}</h3><ul class="rows">${ls.map(l => `<li><a href="#/lesson/${l.id}">${mark(P.done[l.id] ? true : null)}<span><b>${esc(l.title)}</b>${l.sub ? `<small>${l.sub}</small>` : ''}</span><span>${P.done[l.id] ? l.kind === 'tapeout' ? `${P.done[l.id]} of 3 stars` : 'Done' : l.kind === 'tapeout' ? 'Tape-out' : l.broken ? 'Broken bench' : 'Open'}</span></a></li>`).join('')}</ul>` : ''; }).join('')}
<h2 style="margin-top:32px" id="mine">Your progress</h2>${begun ? `<p>Saved on this computer as you go, also without internet. Last saved ${when(M.last())}.</p>` : '<p>Nothing is saved yet. From your first click on, the page remembers where you are, also without internet.</p><p>Did you expect to see your progress here? Each browser keeps its own. Open this page in the browser you used before, or load your file.</p>'}<p>It’s kept in this browser. Clearing the browser’s data erases it, and a private window forgets it when you close it. A file is a safe copy, and it also takes your progress to another computer.</p><div class="acts"><button id="save">Save progress to a file</button><button id="load">Load progress from a file</button>${begun ? '<button id="wipe">Start over</button>' : ''}${M.hasOld() ? '<button id="back">Bring back my old progress</button>' : ''}<input id="file" type="file" accept=".json,application/json" hidden></div><div id="sure"></div></div></section>`;
    const draw = () => $('#map') && board($('#map'), next); draw(); onsize = draw;
    $('#to').onclick = () => { $('#mine').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); $('#save').focus({ preventScroll: true }); };
    $('#save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([M.text()], { type: 'application/json' })); a.download = 'first-silicon-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $('#load').onclick = () => $('#file').click();
    $('#file').onchange = async e => { try { if (!M.load(await e.target.files[0].text())) throw 0; home(); toast('Progress loaded and added to what was here.'); } catch { toast('That file isn’t First Silicon progress. Nothing was changed.'); } };
    if ($('#wipe')) $('#wipe').onclick = () => {
      $('#sure').innerHTML = `<div class="ask"><p>Start the whole course over? This clears ${n} finished lesson${n === 1 ? '' : 's'}, ${got} bug${got === 1 ? '' : 's'} and all your code. You can bring them back later with one button.</p><div class="acts"><button class="main" id="yes">Yes, start over</button><button id="no">Keep my progress</button></div></div>`; $('#no').focus();
      $('#no').onclick = () => { $('#sure').innerHTML = ''; $('#wipe').focus(); }; $('#yes').onclick = () => { M.restart(); route(true); toast('Everything is back to the start.'); };
    };
    if ($('#back')) $('#back').onclick = () => { M.bringBack(); route(true); toast('Your old progress is back.'); };
  };
  const cabinet = () => {
    bar('Bug cabinet'); const n = FS.BUGS.filter(b => P.bugs[b.id]).length;
    main.innerHTML = `<section class="board"><div class="wrap"><h1 style="font-size:44px">Bug cabinet</h1><p style="margin:8px 0 0;font-size:18px">${n ? `${n} caught, ${FS.BUGS.length - n} still out there in this version.` : 'Empty drawers. Each bug you catch gets pinned here.'}</p></div></section><section class="band"><div class="wrap"><ul class="drawers">${FS.BUGS.map(b => P.bugs[b.id] ? `<li class="drawer"><div class="pin">${FS.beetle(b.look, { title: b.name })}</div><h3>${b.name}</h3><p>Found in the ${b.chip}. ${b.what}</p><p>${b.how}</p></li>` : `<li class="drawer"><div class="pin">${FS.beetle(b.look, { ghost: true, title: 'Not caught yet' })}</div><h3>Not caught yet</h3><p>Lives in the ${b.chip}.</p></li>`).join('')}</ul></div></section>`;
  };

  const caught = (id, fresh) => { const b = bug(id); return `<div class="catch ${fresh ? 'fresh' : ''}">${FS.beetle(b.look, { size: 110, title: b.name })}<div><h3>${b.name}</h3><p>${b.what}</p><p>${b.how}</p></div></div>`; };
  const onward = l => { const n = FS.LESSONS[FS.LESSONS.indexOf(l) + 1]; return `<div class="acts">${n ? `<a class="btn main" href="#/lesson/${n.id}">Next: ${esc(n.title)}</a>` : ''}<a class="btn" href="#/cabinet">Bug cabinet</a></div>`; };
  const spec = l => l.spec ? `<h2>What the chip should do</h2><ul class="spec">${l.spec.map(s => `<li>${s}</li>`).join('')}</ul>` : '';

  const quiz = l => l.quiz ? `<details class="quiz"><summary>Know this already? Answer one question to skip it.</summary><p>${l.quiz.q}</p><div class="choices">${l.quiz.a.map((a, i) => `<button data-q="${i}">${a}</button>`).join('')}</div><p id="qz" role="status"></p></details>` : '';
  const quizOn = l => $$('[data-q]').forEach(b => { b.onclick = () => { const ok = +b.dataset.q === l.quiz.ok; b.classList.add(ok ? 'right' : 'miss'); if (ok) finish(l); $('#qz').innerHTML = ok ? `Right. This lesson is marked as done. ${onward(l)}` : 'Not that one. The lesson below explains it.'; $$('[data-q]').forEach(x => { x.disabled = true; }); }; });

  // ---- lesson: by hand
  const hand = l => {
    let good, bad, t, din, hist, over = false, nudges = 0, alarms = 0; const PINS = ['dout', 'count', 'full', 'empty'];
    const make = d => { const m = new FS.Sim({ files: [{ name: 'fifo.sv', text: FS.FILES['chips/fifo/fifo.sv'] }], top: 'fifo', defines: d }); if (!m.build()) throw new Error(m.error.msg); m.poke('fifo.clk', 0); m.poke('fifo.rst', 1); return m; };
    const clock = (m, push, pop, v) => { m.poke('fifo.push', push); m.poke('fifo.pop', pop); m.poke('fifo.din', v); m.run(t + 5); m.poke('fifo.clk', 1); m.run(t + 10); m.poke('fifo.clk', 0); m.run(t + 11); const o = Object.fromEntries(PINS.map(p => [p, m.peek('fifo.' + p)])); if (o.empty) o.dout = '–'; return o; };
    const reset = () => { good = make({}); bad = make({ ['BUG_' + l.bug]: true }); t = 0; din = 10; clock(good, 0, 0, 0); const now = clock(bad, 0, 0, 0); t += 20; good.poke('fifo.rst', 0); bad.poke('fifo.rst', 0); hist = [{ did: 'Reset', now, bad: false }]; };
    main.innerHTML = `<div class="lesson"><section class="text"><h1>${l.title}</h1>${l.intro}${spec(l)}<h2>Your job</h2><p>${l.task}</p><div id="say" role="status"></div><div class="acts"><button class="quiet" id="nudge">Give me a nudge</button></div><div id="win"></div></section><section class="work free"><div class="stage"><h2>FIFO chip</h2><div class="pins" id="pins"></div></div><div class="drive"><p><label>din <input id="din" type="number" min="0" max="255" inputmode="numeric"></label></p><div class="acts"><button data-d="10">Push</button><button data-d="01">Pop</button><button data-d="11">Push and pop</button><button data-d="00">Only tick</button><button class="main" id="claim">That’s a bug!</button><button class="quiet" id="again">Start over</button></div></div><div class="scroll" style="overflow-x:auto;padding-top:12px"><table class="hist"><thead><tr><th>Tick</th><th>You did</th><th>dout</th><th>count</th><th>full</th><th>empty</th></tr></thead><tbody></tbody></table></div></section></div>`;
    const say = (s, c = 'hint') => { $('#say').innerHTML = `<div class="${c}"><p>${s}</p></div>`; };
    const draw = () => { const h = hist.at(-1); $('#pins').innerHTML = PINS.map(p => `<div class="pinv"><span>${p}</span><b>${h.now[p]}</b></div>`).join(''); $('#din').value = din; $('.hist tbody').innerHTML = hist.map((x, i) => `<tr class="${over && x.bad ? 'bad' : ''}"><td>${i}</td><td>${x.did}</td>${PINS.map(p => `<td>${x.now[p]}</td>`).join('')}</tr>`).reverse().join(''); };
    let acts = []; const keep = () => edit(p => { p.spot[l.id] = { acts, over }; }, l.id);
    $$('[data-d]').forEach(b => b.onclick = () => { const v = Math.round(+$('#din').value), a = [...b.dataset.d.split('').map(Number), Number.isFinite(v) ? Math.min(255, Math.max(0, v)) : 0]; tick(a); draw(); if (acts.length < 2000) { acts.push(a); keep(); } });
    const tick = ([p, o, v]) => {
      din = v;
      const g = clock(good, p, o, din), n = clock(bad, p, o, din); t += 20; hist.push({ did: p && o ? `Push ${din} and pop` : p ? `Push ${din}` : o ? 'Pop' : 'Nothing', now: n, want: g, bad: PINS.some(x => g[x] !== n[x]) }); if (p) din = din + 10 > 255 ? 10 : din + 10;
    };
    $('#again').onclick = () => { reset(); acts = []; over = false; keep(); draw(); $('#say').innerHTML = $('#win').innerHTML = ''; };
    $('#nudge').onclick = () => { say(l.nudge[Math.min(nudges++, l.nudge.length - 1)]); };
    const claim = back => {
      const i = hist.findIndex(h => h.bad); if (i < 0) { alarms++; return say(alarms > 1 ? 'Still a false alarm. Read the table from the bottom up and check each row against the rules.' : 'False alarm: so far, every pin has followed the rules. In a real team, someone would now spend an afternoon on your report.'); }
      over = true; const fresh = pin(l.bug), h = hist[i], p = PINS.find(x => h.now[x] !== h.want[x]); finish(l); if (!back) keep(); draw(); say(`Yes! At tick ${i}, ${p} shows ${h.now[p]}. By the rules it should be ${h.want[p]}.`, 'win');
      $('#win').innerHTML = `<div class="win"><h2>First bug caught</h2>${caught(l.bug, fresh)}${l.done}${onward(l)}</div>`; if (!back) $('#say').scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
    $('#claim').onclick = () => claim();
    reset(); const was = P.spot[l.id]; if (Array.isArray(was?.acts)) for (const a of was.acts.slice(0, 2000)) if (Array.isArray(a) && a.length === 3 && a.every(x => Number.isInteger(x) && x >= 0 && x <= 255)) { tick(a); acts.push(a); } draw(); if (was?.over && hist.some(h => h.bad)) claim(true);
  };

  // ---- lesson: with code, and tape-out
  const code = l => {
    const B = FS.BENCH[l.bench], tape = l.kind === 'tapeout', free = l.kind === 'free', view = l.view ?? B.view ?? (B.uvm ? 'uvm' : 'lines'), lend = !!l.lend, mine = () => P.code[l.id] ?? {}, now = () => Object.fromEntries(l.files.map(f => [f.name, f.edit ? mine()[f.name] ?? FS.startOf(f) : FS.startOf(f)]));
    const others = (l.given ?? []).map(p => ({ name: p.split('/').at(-1), src: p })), S = { file: l.files[0].name, tab: 'code', res: [], pick: 0, steps: [], at: 0, play: null, err: null, hints: 0, busy: false, seed: 1, tray: null, shipped: false, back: false, gone: false };
    const spot = f => edit(p => f(p.spot[l.id] ??= {}), l.id), type = f => edit(p => { f(p.code[l.id] ??= {}); if (p.spot[l.id]) delete p.spot[l.id].ran; }, l.id), look = (e, o) => { if (!S.back) e.scrollIntoView(o); };
    // Where you are in this lesson. ran: the code hasn't changed since the last run, so opening the lesson runs it again and shows the same results.
    const keep = () => { const v = { hints: S.hints, tab: S.tab, file: S.file, pick: S.pick, step: S.at }, o = P.spot[l.id]; if (!S.busy && (o || S.hints) && Object.keys(v).some(k => v[k] !== o?.[k])) spot(o => Object.assign(o, v)); };
    const solved = Object.fromEntries(l.files.filter(f => f.edit).map(f => [f.name, f]));
    main.innerHTML = `<div class="lesson ${tape ? 'tape' : ''}"><section class="text"><h1>${l.title}</h1>${quiz(l)}${l.intro}${spec(l)}<div id="ask"></div><div id="job"></div><div id="verdict" role="status"></div><div id="hints"></div><div id="win"></div></section><section class="work"><div class="stage"><div id="tray"></div><div id="pic"></div><div id="ctl"></div></div><div class="tabs" role="tablist" id="tabs"></div><div id="err" role="alert"></div><div class="pane" id="pane"></div></section></div>`;
    const res = () => S.res[S.pick], step = () => S.steps[S.at];

    const pane = () => {
      const el = $('#pane'); el._r = null; el.onclick = null; $('#err').innerHTML = S.err ? `<p class="err"><b>${S.err.pos ? `${esc(S.err.pos.f)}, line ${S.err.pos.l}:` : 'Stopped:'}</b> ${esc(S.err.msg)} ${esc(S.err.hint ?? '')}</p>` : '';
      if (S.tab === 'code') { const f = solved[S.file], own = l.files.find(x => x.name === S.file), txt = f ? now()[S.file] : own ? FS.startOf(own) : FS.split(FS.FILES[others.find(x => x.name === S.file).src]).sol; FS.editor(el, { name: S.file, edit: !!f, text: txt, err: S.err?.pos?.f === S.file ? S.err.pos.l : 0, onInput: v => { type(c => { c[S.file] = v; }); if (S.err) { S.err = null; $('#err').innerHTML = ''; } }, onRun: () => run() }); }
      else if (!res()) el.innerHTML = '<p style="padding:16px">Run the code first.</p>';
      else follow();
    };
    const tabs = () => {
      $('#tabs').innerHTML = `${l.files.map(f => `<button role="tab" data-f="${f.name}" aria-selected="${S.tab === 'code' && S.file === f.name}">${f.name}${f.edit ? '' : ' (read only)'}</button>`).join('')}${others.length ? `<select id="more" aria-label="Look at the other files"><option value="">Other files</option>${others.map(o => `<option ${S.tab === 'code' && S.file === o.name ? 'selected' : ''}>${o.name}</option>`).join('')}</select>` : ''}${[['log', 'Log', true], ['wave', 'Waves', B.waves?.length], ['cover', 'Coverage', l.cover || res()?.trace.some(e => e.k === 'covergroup')], ['reg', 'Registers', res()?.trace.some(e => e.k === 'reg')]].filter(x => x[2]).map(([k, n]) => `<button role="tab" data-t="${k}" aria-selected="${S.tab === k}">${n}</button>`).join('')}<button class="run" id="run" ${S.busy || (l.predict && P.guess[l.id] === undefined) ? 'disabled' : ''}>${S.busy ? 'Running' : tape ? 'Test the tray' : 'Run'}</button>`;
      $$('[data-f]', $('#tabs')).forEach(b => b.onclick = () => { S.file = b.dataset.f; S.tab = 'code'; tabs(); pane(); }); $$('[data-t]', $('#tabs')).forEach(b => b.onclick = () => { S.tab = b.dataset.t; tabs(); pane(); });
      if ($('#more')) $('#more').onchange = e => { if (e.target.value) { S.file = e.target.value; S.tab = 'code'; tabs(); pane(); } }; $('#run').onclick = () => run();
    };
    // Everything that follows the replay position.
    const follow = () => {
      const s = step(), el = $('#pane'); if (S.tab === 'log') FS.logView(el, res(), s ? s.n : res().log.length, i => { const k = S.steps.findIndex(x => x.n > i); go(k < 0 ? S.steps.length - 1 : k); });
      else if (S.tab === 'cover') FS.coverView(el, res(), s ? s.e : Infinity); else if (S.tab === 'reg') FS.regView(el, res(), s ? s.e : Infinity);
      else if (S.tab === 'wave') FS.waveView(el, res(), B, s?.t ?? 0, u => { let k = S.steps.findIndex(x => x.t > u); go(k < 0 ? S.steps.length - 1 : Math.max(0, k - 1)); });
    };
    const draw = () => {
      const s = step(); if (!s) return; if (view === 'uvm') FS.xray($('#pic'), s, B, res()); else if (view === 'fifo') FS.fifoView($('#pic'), s, FS.runErrors(res()).length > 0); else FS.screenView($('#pic'), s, res());
      $('#cap').className = 'cap ' + s.kind; $('#cap b').textContent = s.t + ' ns'; $('#cap span').textContent = s.cap; $('#pos').value = S.at; $('#num').textContent = `${S.at + 1} / ${S.steps.length}`; $('#play').textContent = S.play ? 'Pause' : 'Play'; $('#play').setAttribute('aria-pressed', !!S.play); follow();
    };
    const halt = () => { clearInterval(S.play); S.play = null; }, go = i => { halt(); S.at = Math.max(0, Math.min(S.steps.length - 1, i)); draw(); };
    const play = () => { if (S.play) { halt(); return draw(); } if (S.at >= S.steps.length - 1) S.at = 0; S.play = setInterval(() => { if (!$('#pos')) return halt(); if (S.at >= S.steps.length - 1) { halt(); return draw(); } S.at++; draw(); }, view === 'fifo' ? 450 : 1100); draw(); };
    const show = (start = 0) => { // the picked run, from the beginning or from a step
      halt(); const r = res(), pic = $('#pic'); pic.innerHTML = ''; pic._run = null; S.steps = r ? view === 'uvm' ? FS.uvmSteps(r, B, l.detail) : view === 'fifo' ? FS.fifoSteps(r, B) : FS.lineSteps(r) : [];
      if (!S.steps.length) { pic.innerHTML = `<p class="empty">${r?.error?.build ? 'The code didn’t compile, so there is nothing to replay yet.' : r ? 'Nothing happened in this run.' : tape ? 'Test the tray, then pick a chip to see what happened inside.' : 'Your testbench shows up here when it runs.'}</p>`; $('#ctl').innerHTML = ''; return; }
      $('#ctl').innerHTML = `${!tape && l.runs ? `<div class="deck" style="margin-top:4px">${l.runs.map((x, i) => `<button data-r="${i}" aria-pressed="${S.pick === i}" style="${S.pick === i ? 'background:#fff;color:#0f3c8c' : ''}">${x.name}</button>`).join('')}</div>` : ''}<p class="cap" id="cap" aria-live="polite"><b></b><span></span></p><div class="deck"><button id="play">Play</button><button id="prev" aria-label="Previous step">←</button><button id="next" aria-label="Next step">→</button><input id="pos" type="range" min="0" max="${S.steps.length - 1}" aria-label="Step"><output id="num"></output>${S.steps.some(s => s.kind) ? '<button id="odd">Next problem</button>' : ''}</div>`;
      $$('[data-r]').forEach(b => b.onclick = () => { S.pick = +b.dataset.r; show(); pane(); }); $('#play').onclick = play; $('#prev').onclick = () => go(S.at - 1); $('#next').onclick = () => go(S.at + 1); $('#pos').oninput = e => go(+e.target.value);
      if ($('#odd')) $('#odd').onclick = () => { const f = i => S.steps.findIndex((s, k) => k > i && s.kind === 'bad'), k = f(S.at); go(k < 0 ? Math.max(0, f(-1)) : k); };
      S.at = start === 'problem' ? Math.max(0, S.steps.findIndex(s => s.kind === 'bad')) : Math.min(start, S.steps.length - 1); draw();
    };

    const sent = r => FS.sent(r).length;
    const run = async (back = null) => { // back: the lesson was opened again, so this repeats the last run
      if (S.busy || (l.predict && P.guess[l.id] === undefined)) return; S.busy = true; S.back = !!back; S.err = null; halt(); tabs(); $('#err').innerHTML = ''; const src = now();
      const jobs = tape ? S.tray.map(b => FS.job(l, src, { defines: { TIMEOUT: l.timeout ?? '50us', ...(b && { ['BUG_' + b]: true }) }, seed: S.seed })) : free ? [FS.job(l, src, freeOpt())] : (l.runs ?? [{}]).map(r => FS.job(l, src, r));
      if (tape) { S.res = []; S.shipped = false; $('#win').innerHTML = ''; tray(true); }
      const out = await simulate(jobs, (r, i) => { if (tape && !S.gone) { S.res[i] = r; tray(true); } }); if (S.gone) return; S.busy = false; if (!out) { tabs(); return; }
      if (!back && !out.some(r => r.error?.late) && JSON.stringify(now()) === JSON.stringify(src)) spot(o => { o.ran = true; delete o.shipped; if (tape) { o.tray = S.tray; o.seed = S.seed; o.ships = S.ships ?? 0; } });
      S.res = out; S.err = out.find(r => r.error)?.error ?? null; if (S.err?.build) { S.tab = 'code'; if (S.err.pos && solved[S.err.pos.f]) S.file = S.err.pos.f; }
      if (tape) { S.seed++; const f = out.findIndex(r => fails(r)); S.pick = f < 0 ? 0 : f; }
      if (back) { S.pick = int(back.pick, out.length - 1); if (!S.err?.build && ['log', 'wave', 'cover', 'reg'].includes(back.tab)) S.tab = back.tab; } const from = back && Number.isInteger(back.step) && back.step >= 0 ? back.step : null; tabs(); pane();
      if (tape) { tray(); judge(); show(from ?? 'problem'); if (back?.shipped && $('#ship')) ship(); } else { show(from ?? 0); if (free) $('#verdict').innerHTML = `<ul class="checks"><li>${mark(!S.err && !FS.runErrors(out[0]).length)}<span>${S.err ? 'The run stopped with an error.' : `Ran for ${out[0].time} ns, with ${FS.runErrors(out[0]).length} errors.`}</span></li></ul>`; else verdict(src); }
      if (!tape && S.steps.length && !S.err && !matchMedia('(prefers-reduced-motion:reduce)').matches && view !== 'fifo' && !free && !back) play();
      S.back = false; keep();
    };
    const verdict = src => {
      const rs = S.res, touched = l.files.some(f => f.edit && src[f.name] !== FS.startOf(f)); if (S.err?.build) { $('#verdict').innerHTML = '<ul class="checks"><li>' + mark(false) + '<span>The code didn’t compile, so nothing ran. The message above the editor says where.</span></li></ul>'; return; }
      if (!touched) { $('#verdict').innerHTML = ''; return; }
      let cs; try { cs = l.checks(rs, src); } catch (e) { cs = [['The run got far enough to be checked', false, 'It stopped too early. The log and the message above the editor say more.']]; } const ok = cs.every(c => c[1]); $('#verdict').innerHTML = `<ul class="checks">${cs.map(([n, p, why]) => `<li>${mark(!!p)}<span>${n}${p ? '' : `<small>${esc(why)}</small>`}</span></li>`).join('')}</ul>`;
      if (ok) { finish(l); $('#win').innerHTML = `<div class="win"><h2>It works</h2>${l.done}${onward(l)}</div>`; } else $('#win').innerHTML = ''; look($('#verdict'), { block: 'nearest' });
    };
    const ask = () => {
      const q = l.predict, g = P.guess[l.id]; if (!q) return; $('#ask').innerHTML = `<h2>${q.q}</h2><div class="choices">${q.a.map((a, i) => `<button data-a="${i}" ${g !== undefined ? 'disabled' : ''} class="${g === undefined ? '' : i === q.ok ? 'right' : i === g ? 'miss' : ''}">${g === undefined ? '' : i === q.ok ? mark(true) : i === g ? mark(false) : ''}${a}</button>`).join('')}</div>${g === undefined ? '<p>Pick one and it runs. A wrong guess costs nothing.</p>' : `<p>${g === q.ok ? '<b>Right.</b>' : '<b>Not quite.</b>'} ${q.why}</p>`}`;
      $$('[data-a]').forEach(b => b.onclick = () => { edit(p => { p.guess[l.id] = +b.dataset.a; }, l.id); ask(); job(); run(); });
    };
    const job = () => { if (free) return hints(); if (l.predict && P.guess[l.id] === undefined) return; $('#job').innerHTML = `<h2>Your job</h2>${l.task}`; hints(); };
    const hints = () => {
      const n = l.hints.length, es = l.files.filter(f => f.edit), part = f => { const had = new Set(FS.startOf(f).split('\n')), sol = FS.solOf(f); return tape || l.whole ? sol : sol.split('\n').filter(x => x.trim() && !had.has(x)).join('\n'); };
      $('#hints').innerHTML = l.hints.slice(0, S.hints).map(h => `<div class="hint"><p>${h}</p></div>`).join('') + (S.hints > n ? `<div class="hint"><p>${tape ? 'One answer. Yours can be different.' : 'The part to add or change:'}</p>${es.map(f => part(f) ? `${es.length > 1 ? `<p><b>${f.name}</b></p>` : ''}<pre>${FS.paint(part(f))}</pre>` : '').join('')}<button id="put">Put it in the editor</button></div>` : '') + `<div class="acts">${S.hints > n || free ? '' : `<button id="hint">${S.hints === n ? 'Show the answer' : S.hints ? 'Another hint' : 'Hint'}</button>`}<button class="quiet" id="fresh">${free ? 'Reset the code' : 'Start this lesson over'}</button><button class="quiet" id="kit">Download the files</button></div>`;
      $('#kit').onclick = () => FS.download(`${l.id}.zip`, FS.zip(FS.kit(l, now())));
      if ($('#hint')) $('#hint').onclick = () => { S.hints++; keep(); hints(); };
      const undo = f => { $('#toast').insertAdjacentHTML('beforeend', ' <button id="undo">Undo</button>'); $('#undo').onclick = () => { $('#toast').textContent = ''; f(); }; };
      const swap = (text, msg) => { const old = { ...mine() }, set = f => { type(f); S.err = null; if (!S.gone) { tabs(); pane(); } }; S.file = es[0].name; S.tab = 'code'; set(c => { for (const f of es) if (text) c[f.name] = text(f); else delete c[f.name]; }); toast(msg); undo(() => set(c => { for (const f of es) delete c[f.name]; Object.assign(c, old); })); };
      if ($('#put')) $('#put').onclick = () => swap(FS.solOf, 'The answer is in the editor.');
      $('#fresh').onclick = () => {
        if (free) return swap(null, 'Back to the starting code.');
        const all = ['code', 'guess', 'spot'], old = all.map(k => P[k][l.id]); edit(p => { for (const k of all) delete p[k][l.id]; }, l.id); route(true); toast('This lesson is back to the start. Finished lessons and bugs you caught still count.');
        undo(() => { edit(p => all.forEach((k, i) => { if (old[i] !== undefined) p[k][l.id] = old[i]; }), l.id); route(true); });
      };
    };

    // ---- tape-out only
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    // lend: the app's own checker decides, so any other error is the testbench's fault. Otherwise every UVM error is the learner's verdict on the chip.
    const wrongs = r => FS.runErrors(r).filter(e => !lend || /\[WRONG\]/.test(e.text)), fails = r => !!r && wrongs(r).length > 0, mess = r => !!r && (!!r.error || FS.runErrors(r).length > wrongs(r).length);
    const deal = first => { S.tray = shuffle(first ? [null, ...l.bugs] : (() => { const m = l.bugs.length + 1, k = Math.max(2, m - 1 - Math.floor(Math.random() * 3)), b = shuffle([...l.bugs]).slice(0, k); return [...b, ...Array(m - k).fill(null)]; })()); S.res = []; S.shipped = false; S.pick = 0; };
    const tray = busy => {
      $('#tray').innerHTML = `<div class="tray${S.tray.length > 6 ? ' many' : ''}" style="--n:${S.tray.length}">${S.tray.map((b, i) => { const r = S.res[i], f = fails(r); return `<button data-c="${i}" class="${f ? 'f' : ''}" aria-pressed="${!!r && S.pick === i}" ${r ? '' : 'disabled'}>Chip ${'ABCDEFGHIJ'[i]}<small>${!r ? busy ? 'testing' : 'not tested' : mess(r) ? '! no verdict' : f ? S.shipped && !b ? '! was good' : '✕ bug found' : S.shipped && b ? '✕ shipped broken' : S.shipped ? '✓ good' : '? no bug found'}</small></button>`; }).join('')}</div>`;
      $$('[data-c]').forEach(b => b.onclick = () => { if (S.busy) return; S.pick = +b.dataset.c; tray(); show('problem'); pane(); $(`[data-c="${S.pick}"]`)?.focus(); });
    };
    const judge = () => {
      const r = S.res[0], n = sent(r), bad = S.res.filter(fails).length; if (S.res.some(mess)) { $('#verdict').innerHTML = `<ul class="checks"><li>${mark(false)}<span>${S.err?.build ? 'The code didn’t compile. The message above the editor says where.' : 'The testbench itself had a problem, so there’s no verdict on the chips. Open the log to see it.'}</span></li></ul>`; return; }
      const N = S.tray.length, left = N - bad;
      $('#verdict').innerHTML = `<h2>${bad ? `${bad} of ${N} chips failed` : 'No chip failed'}</h2><p>${n ? `You sent ${n} item${n === 1 ? '' : 's'} to each chip. ` : ''}${left ? `${left} showed no bug. That can mean they’re good, or that your testbench never noticed.` : 'At least one chip on the tray is good, so something in your testbench raises false alarms.'}</p><div class="acts"><button class="main" id="ship" ${left ? '' : 'disabled'}>Ship ${left === 1 ? 'the 1 chip' : `the ${left} chips`} that passed</button></div><p>Or change your code and test again. Every test uses new random numbers.</p>`;
      $('#ship').onclick = ship; look($('#verdict'), { block: 'nearest' });
    };
    const ship = () => {
      S.shipped = true; if (!S.back) { S.ships = (S.ships ?? 0) + 1; spot(o => { o.shipped = true; o.ships = S.ships; }); } const n = sent(S.res[0]), hit = S.tray.filter((b, i) => b && fails(S.res[i])), miss = S.tray.filter((b, i) => b && !fails(S.res[i])), waste = S.tray.filter((b, i) => !b && fails(S.res[i])).length;
      const stars = miss.length || waste ? 0 : l.budget ? 1 + (n <= l.budget[0]) + (n <= l.budget[1]) : 1 + (S.ships === 1) + (S.hints <= l.hints.length), fresh = hit.filter(pin); if (stars) finish(l, stars); bar(); tray();
      const got = hit.map(b => caught(b, fresh.includes(b))).join(''), more = l.budget ? stars < 3 ? `${l.budget[stars - 1]} items or fewer earns ${stars === 1 ? 'a second' : 'the third'} star.` : 'That’s the top score.' : stars < 3 ? 'Shipping right the first time earns a star, and so does not looking at the answer.' : 'That’s the top score.';
      $('#verdict').innerHTML = miss.length || waste ? `<h2>${miss.length ? 'Reports from the field' : 'False alarm'}</h2>${miss.length ? `<p>${miss.length} of the chips you shipped ${miss.length > 1 ? 'were' : 'was'} broken.</p>${miss.map(b => `<div class="report">${bug(b).field}</div>`).join('')}` : ''}${waste ? `<p>${waste} chip${waste > 1 ? 's' : ''} you rejected ${waste > 1 ? 'were' : 'was'} fine. A team would now spend days looking for a bug that isn’t there.</p>` : ''}<div class="acts"><button class="main" id="recall">${miss.length ? 'Recall them and test again' : 'Fix the testbench'}</button></div>` : `<h2>Clean tape-out</h2><p>Every broken chip stayed home, and no good chip was thrown away. ${stars} of 3 stars${n ? ` with ${n} items per chip` : ''}. ${more}</p><div class="acts"><button id="new">Deal a new tray</button></div>`;
      $('#win').innerHTML = stars ? `<div class="win"><h2>Bugs you stopped</h2>${got}${l.done}${onward(l)}</div>` : got ? `<h2>Bugs you stopped</h2>${got}` : '';
      if ($('#recall')) $('#recall').onclick = () => { spot(o => { delete o.ran; delete o.shipped; }); S.res = []; S.shipped = false; tray(); show(); $('#verdict').innerHTML = $('#win').innerHTML = ''; S.tab = 'code'; S.file = l.files[0].name; tabs(); pane(); };
      if ($('#new')) $('#new').onclick = () => { deal(false); S.ships = 0; spot(o => { delete o.ran; delete o.shipped; o.tray = S.tray; o.ships = 0; }); tray(); show(); $('#verdict').innerHTML = $('#win').innerHTML = ''; toast('A new tray. The number of broken chips may have changed.'); }; look($('#verdict'), { block: 'start', behavior: 'smooth' });
    };

    const was = P.spot[l.id] ?? {}; S.hints = int(was.hints, l.hints.length + 1); if ([...l.files, ...others].some(f => f.name === was.file)) S.file = was.file;
    if (tape) { deal(!P.done[l.id]); S.ships = int(was.ships, 1e6); if (Array.isArray(was.tray) && was.tray.length === S.tray.length && was.tray.every(b => b === null || l.bugs.includes(b))) S.tray = was.tray; if (was.ran) S.seed = int(was.seed, 1e9) || 1; tray(); }
    if (free) freeOn(() => { if (P.spot[l.id]?.ran) spot(o => { delete o.ran; }); }); ask(); job(); quizOn(l); tabs(); pane(); show(); if (was.ran) run({ ...was });
    leave = fresh => { if (!fresh) keep(); S.gone = true; halt(); stopSim(); }; stay = keep; onsize = () => { if ($('#pic') && step()) draw(); };
    onkey = e => { if (!S.steps.length || /^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'ArrowRight') { go(S.at + 1); e.preventDefault(); } if (e.key === 'ArrowLeft') { go(S.at - 1); e.preventDefault(); } };
  };

  // ---- free bench: any chip, any code
  const FREE = { seed: 1, bug: '', plus: '' }, keepFree = () => edit(p => { p.spot.free = { ...FREE }; }, 'free'), freeOpt = () => ({ seed: FREE.seed, defines: FREE.bug ? { ['BUG_' + FREE.bug]: true } : {}, plus: Object.fromEntries(FREE.plus.split(/\s+/).filter(Boolean).map(p => { const [k, ...v] = p.replace(/^\+/, '').split('='); return [k, v.join('=') || true]; })) });
  const bench = id => {
    const o = P.spot.free; if (o) Object.assign(FREE, { id: String(o.id), seed: Math.max(1, Math.round(+o.seed) || 1), bug: String(o.bug ?? ''), plus: String(o.plus ?? '') });
    const all = FS.FREE, f = all.find(x => x.id === (id ?? FREE.id)) ?? all[0]; if (FREE.id !== f.id) { Object.assign(FREE, { id: f.id, bug: '' }); if (id) keepFree(); } bar('Free bench'); const B = FS.BENCH[f.bench], paths = [...B.files, ...(B.includes ?? [])], names = new Set(paths.map(p => p.split('/').at(-1)));
    const files = [...f.files, ...paths.filter(p => !f.files.some(x => x.name === p.split('/').at(-1))).map(p => ({ name: p.split('/').at(-1), src: p, edit: true }))].map(x => ({ ...x, edit: true }));
    code({ id: 'free-' + f.id, title: 'Free bench', kind: 'free', bench: f.bench, hints: [], given: [], files: files.map(x => ({ ...x })), includes: f.includes, defines: f.defines, task: '', intro: `<p>Any chip, any testbench, no instructions. Every file can be changed, and your version is kept.</p><p><label>Chip <select id="fchip">${all.map(x => `<option value="${x.id}" ${x === f ? 'selected' : ''}>${x.title}</option>`).join('')}</select></label></p><p><label>Bug <select id="fbug"><option value="">none, a good chip</option>${FS.BUGS.filter(b => b.chip === f.chip).map(b => `<option value="${b.id}" ${FREE.bug === b.id ? 'selected' : ''}>${P.bugs[b.id] ? b.name : `one you haven’t caught (${FS.BUGS.filter(q => q.chip === f.chip).indexOf(b) + 1})`}</option>`).join('')}</select></label></p><p><label>Seed <input id="fseed" type="number" value="${FREE.seed}" min="1"></label></p><p><label>Plus arguments <input id="fplus" value="${esc(FREE.plus)}" placeholder="+UVM_VERBOSITY=UVM_HIGH"></label></p>` });
  };
  const freeOn = changed => { const set = (e, f) => { $(e).onchange = x => { f(x.target.value); keepFree(); changed(); }; }; $('#fchip').onchange = e => { location.hash = '#/bench/' + e.target.value; }; set('#fbug', v => { FREE.bug = v; }); set('#fseed', v => { FREE.seed = Math.max(1, Math.round(+v) || 1); }); set('#fplus', v => { FREE.plus = v; }); };

  // ---- moving between screens
  let leave = () => { }, stay = () => { }, onsize = () => { }, onkey = () => { };
  const route = fresh => { // fresh: something else changed the progress, so what's on the screen is out of date
    leave(fresh === true); leave = stay = onsize = onkey = () => { }; $('#toast').textContent = ''; const [, a, b] = location.hash.split('/'), l = a === 'lesson' && FS.LESSONS.find(x => x.id === b);
    if (l && P.last !== '#/lesson/' + l.id) edit(p => { p.last = '#/lesson/' + l.id; });
    if (l) { bar(`Chapter ${l.ch}: ${FS.CHAPTERS[l.ch].title}`); (l.kind === 'hand' ? hand : code)(l); } else if (a === 'cabinet') cabinet(); else if (a === 'sheet') { bar('Cheat sheet'); FS.sheet(main, decodeURIComponent(b ?? '')); } else if (a === 'bench') bench(b); else home();
    document.title = l ? `${l.title} | First Silicon` : 'First Silicon'; main.scrollTop = 0; scrollTo(0, 0);
  };
  addEventListener('hashchange', () => { route(); main.focus({ preventScroll: true }); }); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => onsize(), 120); }); addEventListener('keydown', e => onkey(e));
  // Another tab, or the second copy, may have news. A lesson is only drawn again when it's this lesson that changed, and not while you look at the other tab.
  const shown = () => { const [, a, b] = location.hash.split('/'); return JSON.stringify(a === 'lesson' ? [P.era, P.code[b], P.guess[b], P.spot[b]?.ran, P.spot[b]?.seed, P.spot[b]?.acts] : a === 'bench' || a === 'sheet' ? [P.era] : [P.era, P.done, P.bugs, P.last]); }; let stale = false;
  M.onchange = news => { const a = shown(); news(); if (shown() !== a) stale = true; else if (!stale) return; bar(); const lesson = /^#\/(lesson|bench)/.test(location.hash); if (document.visibilityState !== 'visible' || (lesson && !document.hasFocus())) return; stale = false; route(true); };
  M.onhide = () => stay(); route();
}
