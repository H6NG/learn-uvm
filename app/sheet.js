// The cheat sheet and the symptom finder. The entries live in lessons/sheet.js.
FS.SHEET ??= { code: [], symptoms: [] };
FS.sheet = (el, q) => {
  const esc = FS.esc, S = FS.SHEET, title = id => FS.LESSONS.find(l => l.id === id)?.title, link = id => title(id) ? `<p><a href="#/lesson/${id}">Lesson: ${esc(title(id))}</a></p>` : '';
  el.innerHTML = `<section class="board"><div class="wrap"><h1 style="font-size:44px">Cheat sheet</h1><p style="margin:8px 0 14px;font-size:18px">Type what you see, such as “ends at time 0”, or what you want to write, such as “analysis port”.</p><input id="find" type="search" aria-label="Search the cheat sheet" placeholder="Search" value="${esc(q)}"></div></section><section class="band"><div class="wrap"><h2>Something is wrong</h2><div id="sym"></div><h2 style="margin-top:32px">How to write it</h2><div id="how"></div></div></section>`;
  const draw = () => {
    const ws = el.querySelector('#find').value.toLowerCase().split(/\s+/).filter(Boolean), hit = o => { const t = Object.values(o).join(' ').toLowerCase(); return ws.every(w => t.includes(w)); }, none = '<p>Nothing matches. Try fewer or shorter words.</p>';
    el.querySelector('#sym').innerHTML = S.symptoms.filter(hit).map(s => `<details class="quiz" ${ws.length ? 'open' : ''}><summary>${esc(s.see)}</summary><p>${s.why}</p><p><b>Fix:</b> ${s.fix}</p>${link(s.lesson)}</details>`).join('') || none;
    el.querySelector('#how').innerHTML = `<div class="drawers">${S.code.filter(hit).map(c => `<div class="drawer"><h3>${esc(c.t)}</h3><div class="hint"><pre>${FS.paint(c.code)}</pre></div>${c.note ? `<p>${c.note}</p>` : ''}${link(c.lesson)}</div>`).join('')}</div>` + (S.code.some(hit) ? '' : none);
  };
  el.querySelector('#find').oninput = draw; draw();
};
