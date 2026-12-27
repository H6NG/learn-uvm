// Pictures of a run: the testbench X-ray, the FIFO model, the log and the waves.
{
  const esc = FS.esc, cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  const LW = 178, LH = 50;
  // Places every part of a testbench. Boxes inside boxes: test, environment, agent. Returns positions, wires and the total size.
  const layout = (T, seqMax, chip, W) => {
    const pos = new Map(), zones = [], order = { sequencer: 0, driver: 1, monitor: 2 };
    const size = (c, room) => { // {w, h, put(x, y)}
      if (!c.box) return { w: LW, h: LH, put: (x, y) => pos.set(c.path, [x, y, LW, LH]) };
      const kids = [...c.kids].sort((a, b) => (order[a.kind] ?? 3) - (order[b.kind] ?? 3)), small = kids.filter(k => !k.box), big = kids.filter(k => k.box), rows = [], gap = c.kind === 'agent' ? 46 : 24;
      const flow = l => { let row = null; for (const k of l) { const s = size(k, room - 20); if (!row || row.w + gap + s.w > room - 20) rows.push(row = { w: -gap, h: 0, it: [] }); row.it.push([row.w + gap, s]); row.w += gap + s.w; row.h = Math.max(row.h, s.h); } };
      if (big.length) { flow(small); for (const r of rows) r.right = true; } else flow(small); flow(big);
      const w = Math.max(LW, ...rows.map(r => r.w)) + 20, h = 22 + rows.reduce((n, r) => n + r.h + 26, -26) + 10;
      return { w, h: Math.max(h, 40), put: (x, y) => { pos.set(c.path, [x, y, w, Math.max(h, 40)]); zones.push([c, x, y, w, Math.max(h, 40)]); let q = y + 22; for (const r of rows) { const off = r.right ? w - 20 - r.w : 0; for (const [dx, s] of r.it) s.put(x + 10 + off + dx, q); q += r.h + 26; } } };
    };
    const hasSeq = seqMax.size > 0, top = hasSeq ? LH + 26 : 4, tops = T.roots.map(c => size(c, W - 8)), w = Math.max(...tops.map(s => s.w), LW), full = Math.max(W, w + 8); let y = top; for (const s of tops) { s.put((full - s.w) / 2, y); y += s.h + 20; }
    // The sequences, above their sequencers, side by side where two sequencers sit in one column.
    const bubbles = []; let end = 4; const many = [...seqMax.values()].reduce((a, b) => a + b, 0), bw = Math.min(LW, Math.max(96, Math.floor((full - 8) / Math.max(1, many)) - 6));
    for (const [sqr, n] of [...seqMax].sort((a, b) => (pos.get(a[0])?.[0] ?? 0) - (pos.get(b[0])?.[0] ?? 0))) for (let i = 0; i < n; i++) { const x = Math.max(end, i ? 0 : pos.get(sqr)?.[0] ?? 4); bubbles.push({ sqr, i, x, y: 4, w: bw }); end = x + bw + 6; }
    const far = end - 6 - (full - 4); if (far > 0) for (const b of bubbles) b.x = Math.max(4, b.x - far);
    let chipBox = null; if (chip) { const l = [...T.pins].map(p => pos.get(p)).filter(Boolean), x0 = l.length ? Math.min(...l.map(p => p[0])) : full / 2 - 160, x1 = l.length ? Math.max(...l.map(p => p[0] + p[2])) : full / 2 + 160; chipBox = [x0, y + 12, Math.max(x1 - x0, 250), LH]; y += LH + 24; }
    return { pos, zones, bubbles, chip: chipBox, w: full, h: y + 4 };
  };
  const mid = p => [p[0] + p[2] / 2, p[1] + p[3] / 2];
  // Draws the testbench once per run and size, then only moves and relabels things, so tokens glide.
  FS.xray = (el, step, B, r) => {
    const W = el.clientWidth < 620 ? 400 : 800, st = step.st;
    if (el._run !== r || el._w !== W || !el.querySelector('svg')) {
      const T = r.$tree ??= FS.tree(r), on = new Map(), seqMax = new Map(); for (const e of r.trace) if (e.k === 'sequence') { const q = e.a[3], c = on.get(q) ?? new Set(); on.set(q, c); if (e.a[0] === 'start') c.add(e.a[4]); else c.delete(e.a[4]); if (T.all.has(q) || q === '') seqMax.set(q, Math.min(4, Math.max(seqMax.get(q) ?? 1, c.size))); }
      // On a wide screen, try a few widths and keep the one that can be drawn largest.
      const high = Math.max(140, innerHeight * .66 - (el.closest('.tape') ? 270 : 190)), sizeOf = q => Math.min(1.15, el.clientWidth / q.w, W === 400 ? 9 : high / q.h), L = (W === 400 ? [400] : [800, 1000, 1200, 1400, 1700]).map(w => layout(T, seqMax, B.chip, w)).reduce((a, b) => sizeOf(b) > sizeOf(a) * 1.04 ? b : a); Object.assign(el, { _run: r, _w: W, _L: L, _T: T, _order: [...T.all.keys()] }); const ln = (a, b, c = '') => `<path class="wire ${c}" d="${a}${b}"/>`;
      // A wire that ran behind some other part would look like a connection to it, so take the first route that touches nobody.
      const leaves = [...T.all.values()].filter(c => !c.box).map(c => L.pos.get(c.path)).filter(Boolean); let lane = 0;
      const clear = (pts, own) => pts.every((a, i) => { if (!i) return true; const b = pts[i - 1], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); return leaves.every(r => own.includes(r) || x1 <= r[0] || x0 >= r[0] + r[2] || y1 <= r[1] || y0 >= r[1] + r[3]); });
      const route = (p, q) => {
        const [x, y] = mid(p), [u, v] = mid(q), k = 4 + (lane++ % 3) * 2.5, R = p[0] + p[2] + k, l = p[0] - k, near = v > y ? q[1] - 13 : q[1] + q[3] + 13, over = Math.abs(x - u) < p[2] / 2 || (x > q[0] && x < q[0] + q[2]), all = [];
        if (Math.abs(y - v) < 8) all.push([[x, y], [u, y]]); if (over) all.push([[q === L.chip ? x : u, y], [q === L.chip ? x : u, v]]); all.push([[x, y], [x, near], [u, near], [u, v]]);
        for (const g of [R, l]) { if (q === L.chip) all.push([[x, y], [g, y], [g, v]]); else all.push([[x, y], [g, y], [g, v], [u, v]], [[x, y], [g, y], [g, near], [u, near], [u, v]]); }
        const best = all.find(s => clear(s, [p, q])) ?? all[0]; return ln('M' + best.map(s => s.join(' ')).join('L'), '');
      };
      const link = ([a, b]) => { const p = L.pos.get(a), q = L.pos.get(b); return p && q ? route(p, q) : ''; };
      const box = c => { const [x, y, w, h] = L.pos.get(c.path), t = c.title.length > 21 ? cut(c.title, 21) : c.title; return `<g data-p="${esc(c.path)}"><rect class="part" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/><text class="t" x="${x + 12}" y="${y + 21}">${esc(t)}</text><text class="s" x="${x + 12}" y="${y + 39}"></text></g>`; };
      const [cx, cy, cw, chh] = L.chip ?? [0, 0, 0, 0], legs = L.chip ? Array.from({ length: Math.round(cw / 38) }, (_, i, n = Math.round(cw / 38)) => `<rect class="leg" x="${cx + 16 + i * (cw - 42) / Math.max(1, n - 1)}" y="${cy - 8}" width="10" height="${chh + 16}"/>`).join('') : '';
      el.innerHTML = `<svg class="x" viewBox="0 0 ${L.w} ${L.h}" role="img" aria-label="The testbench. The caption below describes this step.">${L.zones.map(([c, x, y, w, h]) => `<g data-p="${esc(c.path)}"><rect class="zone" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><text class="zt" x="${x + 10}" y="${y + 15}">${esc(c.name === 'uvm_test_top' ? 'test' : c.name)}${c.name === c.type || c.type === '<unknown>' ? '' : `: ${esc(cut(c.type, 24))}`}</text></g>`).join('')}
${L.bubbles.map(b => { const q = L.pos.get(b.sqr); return q ? route([b.x, b.y + LH - 2, b.w, 2], q) : ''; }).join('')}${T.wires.map(link).join('')}${L.chip ? [...T.pins].map(p => { const q = L.pos.get(p); return q ? route(q, L.chip) : ''; }).join('') : ''}
${[...T.all.values()].filter(c => !c.box).map(box).join('')}${L.bubbles.map((b, i) => `<g data-b="${i}"><rect class="part obj" x="${b.x}" y="${b.y}" width="${b.w}" height="${LH}" rx="16"/><text class="t" x="${b.x + 13}" y="${b.y + 21}"></text><text class="s" x="${b.x + 13}" y="${b.y + 39}"></text></g>`).join('')}
${L.chip ? `<g data-p="chip">${legs}<rect class="part ic" x="${cx}" y="${cy}" width="${cw}" height="${chh}" rx="3"/><text class="t" x="${cx + 12}" y="${cy + 21}">${esc(B.chip.length * 7.4 + 175 < cw ? B.chip + ', the chip under test' : B.chip)}</text><text class="s" x="${cx + 12}" y="${cy + 39}"></text></g>` : ''}<g class="toks"></g></svg>`;
      el.querySelector('svg').style.minWidth = W === 400 && L.w > 420 ? L.w * .8 + 'px' : '';
    }
    const L = el._L, made = new Set(el._order.slice(0, st.made)); L.chip && L.pos.set('chip', L.chip);
    for (const g of el.querySelectorAll('[data-p]')) { const p = g.dataset.p; if (p !== 'chip') g.style.opacity = made.has(p) || st.made === 0 && !el._order.length ? 1 : .15; const s = g.querySelector('.s'); if (s) s.textContent = cut(p === 'chip' ? st.chip : st.stat[p] ?? '', p === 'chip' ? 44 : 25); g.querySelector('.part')?.classList.toggle('on', st.hot === p || st.toks.some(t => t.at === p)); }
    L.bubbles.forEach((b, i) => { const q = st.seqs.filter(s => s.sqr === b.sqr)[b.i], g = el.querySelector(`[data-b="${i}"]`); g.style.opacity = q ? 1 : .25; const c = Math.floor(b.w / 8.4); g.querySelector('.t').textContent = q ? cut(b.w < LW ? q.name : `Sequence ${q.name}`, c) : 'Sequence'; g.querySelector('.s').textContent = q ? cut(q.s, Math.floor(b.w / 7)) : 'not running'; });
    const box = el.querySelector('.toks'); for (const g of [...box.children]) if (!st.toks.some(t => t.key === g.dataset.t)) g.remove();
    const near = new Map(); for (const t of st.toks) {
      const p = L.pos.get(t.at); if (!p) continue; let g = [...box.children].find(x => x.dataset.t === t.key); const label = cut(t.label, 26), w = Math.max(60, label.length * 7.9 + 18), k = near.get(t.at) ?? 0; near.set(t.at, k + 1); const f = t.at === 'chip' && t.from && L.pos.get(t.from), x = Math.min(L.w - w / 2 - 2, Math.max(w / 2 + 2, (f ? f[0] + f[2] / 2 : p[0] + p[2] / 2) + k * 14)), y = (t.at === 'chip' ? p[1] - 8 : p[1] + p[3] + 8) + k * 9;
      if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.dataset.t = t.key; g.innerHTML = '<rect y="-12" height="24" rx="12"/><text y="4.5"></text>'; box.append(g); }
      g.setAttribute('class', 'tok' + (t.bad ? ' bad' : '')); const q = g.firstChild; q.setAttribute('width', w); q.setAttribute('x', -w / 2); g.lastChild.textContent = label; g.style.transform = `translate(${x}px,${y}px)`;
    }
  };

  // Plain SystemVerilog: the printed lines so far, and a time line when time passes.

  FS.screenView = (el, step, r) => {
    const l = r.log.slice(0, step.n), far = r.log.at(-1)?.t ?? 0; el.innerHTML = `<div class="screen">${l.slice(-7).map((e, i, q) => `<div class="${i === q.length - 1 ? 'now' : ''}">${far ? `<i>${e.t} ns</i>` : ''}${esc(FS.untimed(e)) || '&nbsp;'}</div>`).join('')}</div>${far ? `<div class="line" aria-hidden="true">${[...new Set(r.log.slice(0, 400).map(e => e.t))].map(t => `<b style="left:${t / far * 100}%" class="${t === step.t ? 'on' : t < step.t ? 'was' : ''}"></b>`).join('')}</div>` : ''}`;
  };

  // The coverage map: bins you haven't hit are under fog. i: how much of the recording has been played.
  FS.coverView = (el, r, i) => {
    const gs = r.trace.filter(e => e.k === 'covergroup'), hit = new Map(gs.map(g => [g.a[0], g.a[3].map(() => new Set())])), pct = new Map(); r.trace.forEach((e, k) => { if (e.k !== 'cover' || k > i) return; for (const [p, b] of e.a[1]) hit.get(e.a[0])[p].add(b); pct.set(e.a[0], e.a[3]); });
    const cell = (n, on) => `<td class="${on ? 'hit' : 'fog'}" title="${esc(n)}">${on ? '✓' : ''}</td>`, short = b => esc(b.replace(/^auto\[(.*)\]$/, '$1'));
    el.innerHTML = gs.length ? `<div class="cov">${gs.map(g => { const [id, name, , pts] = g.a, h = hit.get(id); return `<h3>${esc(name)}: ${(pct.get(id) ?? 0).toFixed(1)}%</h3>${pts.map((p, k) => { const got = h[k].size, head = `<h4>${esc(p.n)}${p.x ? ` (${p.x.map(esc).join(' × ')})` : ''}: ${got} of ${p.bins.length}</h4>`;
      if (p.x?.length === 2 && p.at.every(a => a) && p.dims[1].length <= 40) { const m = new Map(p.at.map((a, j) => [a.join(), j])); return `${head}<div class="scroll"><table><thead><tr><th></th>${p.dims[1].map(b => `<th>${short(b)}</th>`).join('')}</tr></thead><tbody>${p.dims[0].map((b, y) => `<tr><th>${short(b)}</th>${p.dims[1].map((c, x) => { const j = m.get(`${y},${x}`); return j === undefined ? '<td class="no" title="ignored"></td>' : cell(`${b}, ${c}`, h[k].has(j)); }).join('')}</tr>`).join('')}</tbody></table></div>`; }
      return `${head}<div class="bins">${p.bins.slice(0, 260).map((b, j) => `<span class="${h[k].has(j) ? 'hit' : 'fog'}">${h[k].has(j) ? '✓ ' : ''}${short(b)}</span>`).join('')}${p.bins.length > 260 ? `<span>and ${p.bins.length - 260} more</span>` : ''}</div>`; }).join('')}`; }).join('')}</div>` : '<p style="padding:16px">This run has no covergroups.</p>';
  };

  // The register model next to what was last written or read.
  FS.regView = (el, r, i) => {
    const m = new Map(), hex = v => v === undefined || v === '' ? '–' : /^\d+$/.test(String(v)) ? '0x' + BigInt(v).toString(16) : esc(v); r.trace.forEach((e, k) => { if (e.k !== 'reg') return; const [w, n, a, b] = e.a; if (w === 'model') m.set(n, { a, d: b, m: b, log: '' }); if (k > i) return; const x = m.get(n); if (!x) return; if (w === 'mirror') { x.d = a; x.m = b; } else if (w === 'write' || w === 'read') { x.log = `${w} ${hex(a)}`; } else if (w === 'mirror_error') x.bad = true; });
    el.innerHTML = m.size ? `<div class="cov"><h3>Register model</h3><div class="scroll"><table class="regs"><thead><tr><th>Register</th><th>Address</th><th>Desired</th><th>Mirrored</th><th>Last access</th></tr></thead><tbody>${[...m].map(([n, x]) => `<tr class="${x.bad ? 'bad' : ''}"><td>${esc(n)}</td><td>${hex(x.a)}</td><td>${hex(x.d)}</td><td>${hex(x.m)}</td><td>${esc(x.log)}</td></tr>`).join('')}</tbody></table></div></div>` : '<p style="padding:16px">This run has no register model.</p>';
  };

  FS.fifoView = (el, step, caught) => {
    const s = step.st, slots = [0, 1, 2, 3].map(i => `<div class="slot${i < s.q.length ? '' : ' none'}">${i < s.q.length ? s.q[i] : ''}</div>`).join('');
    el.innerHTML = `<ul class="jobs" aria-label="The five jobs">${['Create', 'Drive', 'Watch', 'Check', 'Measure'].map(j => `<li class="${j === 'Check' && !caught ? 'gap' : ''}">${j}${j === 'Check' && !caught ? ': no error reported' : ''}</li>`).join('')}</ul>
<div class="fifo"><div style="flex:1 1 280px"><h3>What should be inside, oldest first</h3><div class="slots">${slots}</div></div><div><h3>What dout shows</h3><div class="out${s.bad ? ' bad' : ''}">${s.q.length ? s.dout : '–'}</div></div><div><h3>dout wrong so far</h3><div class="out">${s.wrong}</div></div></div>`;
  };

  const LIMIT = 1500;
  FS.logView = (el, r, n, pick) => {
    const bad = l => l.sev !== 'text' && l.sev !== 'info' && l.sev !== 'warning' || /^UVM_(ERROR|FATAL) (?!:)/.test(l.text);
    if (el._r !== r) { el._r = r; const l = r.log.slice(0, LIMIT); el.innerHTML = `<ol class="log">${l.map((e, i) => `<li data-i="${i}" class="${bad(e) ? 'bad' : ''}">${esc(e.sev === 'error' && !/^UVM/.test(e.text) ? `${e.t} ns, $error: ${e.text}` : e.text) || ' '}</li>`).join('')}${r.log.length > LIMIT ? `<li>${r.log.length - LIMIT} more lines are not shown.</li>` : ''}${l.length ? '' : '<li>This run printed nothing.</li>'}</ol>`; el.onclick = e => { const i = e.target.closest('li')?.dataset.i; if (i !== undefined) pick(+i); }; }
    const li = el.querySelectorAll('li[data-i]'); li.forEach((x, i) => { x.classList.toggle('later', i >= n); x.classList.toggle('now', i === n - 1); }); li[Math.min(n, li.length) - 1]?.scrollIntoView({ block: 'nearest' });
  };

  FS.waveView = (el, r, B, t, pick) => {
    const W = Math.max(320, el.clientWidth - 4), X = 78, RH = 27, span = Math.max(80, Math.round((W - X) / 5.2 / 10) * 10), end = Math.max(r.time, span), t0 = Math.max(0, Math.min(t - span / 2, end - span)), x = u => X + (u - t0) / span * (W - X), H = B.waves.length * RH + 30;
    let s = ''; for (let u = Math.ceil(t0 / 20) * 20; u < t0 + span; u += 20) s += `<path d="M${x(u)} 20V${H}" stroke="#dde4f0"/><text x="${x(u) + 3}" y="14">${u}</text>`;
    B.waves.forEach(([name, path, fmt], row) => {
      const id = r.waves.sigs.findIndex(g => g.path === path), y = 26 + row * RH, one = r.waves.sigs[id]?.w === 1, segs = []; let last = null;
      for (const c of r.waves.ch) { if (c[1] !== id || c[0] > t0 + span) continue; if (last && last.t === c[0]) last.v = c[2]; else segs.push(last = { t: c[0], v: c[2] }); }
      const m = segs.filter((g, i) => !i || g.v !== segs[i - 1].v); s += `<text x="4" y="${y + 16}">${esc(name)}</text>`;
      let d = ''; m.forEach((g, i) => {
        const a = Math.max(x(g.t), X), b = Math.min(i + 1 < m.length ? x(m[i + 1].t) : x(Math.min(r.time, t0 + span)), W); if (b < X || b <= a) return;
        if (one && g.v !== 'x' && g.v !== 'z') { const h = g.v === '1' ? y + 3 : y + 20; d += (d ? 'V' : `M${a} `) + (d ? `${h}H${b}` : `${h}H${b}`); }
        else { const unk = /x/i.test(g.v) && !/[^xX]/.test(g.v), txt = unk ? 'x' : (fmt === 'dec' || fmt === 'signed') && /^[\da-f]+$/.test(g.v) ? String(parseInt(g.v, 16) - (fmt === 'signed' && parseInt(g.v, 16) >= 2 ** (r.waves.sigs[id].w - 1) ? 2 ** r.waves.sigs[id].w : 0)) : g.v; s += `<path d="M${a} ${y + 11}l3 -8H${Math.max(b - 3, a + 3)}l3 8l-3 8H${a + 3}Z" fill="${unk ? '#fdeaed' : '#dbe7fb'}" stroke="${unk ? '#b8203c' : '#1650b4'}"/>${b - a > txt.length * 8 + 8 ? `<text x="${(a + b) / 2}" y="${y + 16}" text-anchor="middle">${esc(txt)}</text>` : ''}`; }
      }); if (d) s += `<path d="${d}" fill="none" stroke="#0b6b52" stroke-width="2"/>`;
    });
    el.innerHTML = `<svg class="wave" width="${W}" height="${H}" role="img" aria-label="Signal waves around ${t} ns">${s}<path d="M${x(t)} 0V${H}" stroke="#b4561f" stroke-width="2"/></svg>`;
    el.firstChild.onclick = e => { const u = t0 + (e.offsetX - X) / (W - X) * span; if (u >= 0) pick(u); };
  };
}
