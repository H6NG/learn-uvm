// What the page remembers. It needs no network: everything stays in this browser, in two places that can repair each other.
// localStorage is quick and tells other tabs. IndexedDB gets a copy that goes straight to the disk, so a crash can't lose it.
// Tabs never overwrite each other: before every save, a tab takes in what the others have saved.
{
  const KEY = 'first-silicon', OLD = KEY + '-before', PER = ['code', 'guess', 'spot'];
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}, num = x => typeof x === 'number' && Number.isFinite(x) ? x : 0;
  const map = (o, f) => Object.fromEntries(Object.entries(obj(o)).map(([k, v]) => [k, f(v)]).filter(x => x[1] !== undefined));
  // done {lesson: stars}, bugs {bug: when caught}. Per lesson: code, guess, spot (where you were) and at (its last change).
  // t: last save, last: the lesson you had open, era: when you last started over. A file may come from anywhere, so nothing but plain values gets in.
  const clean = o => !o || o.v !== 1 ? null : {
    v: 1, era: num(o.era), t: num(o.t), last: /^#\/lesson\/[\w-]+$/.test(o.last) ? o.last : '', done: map(o.done, v => Math.min(3, Math.max(0, Math.round(num(v)))) || undefined), bugs: map(o.bugs, v => num(v) || undefined),
    code: map(o.code, v => map(v, s => typeof s === 'string' ? s : undefined)), guess: map(o.guess, v => typeof v === 'number' ? v : undefined), spot: map(o.spot, obj), at: map(o.at, num),
  };
  const parse = s => { try { return clean(JSON.parse(s)); } catch { return null; } };
  // Lessons and bugs add up. For the rest, the newer version of each lesson counts. After a "start over", older progress stays away.
  const merge = (a, b) => {
    if (a.era !== b.era) return a.era > b.era ? a : b;
    const [n, o] = a.t >= b.t ? [a, b] : [b, a], r = { v: 1, era: a.era, t: n.t, last: n.last || o.last, done: { ...a.done }, bugs: { ...a.bugs }, code: {}, guess: {}, spot: {}, at: {} };
    for (const k in b.done) r.done[k] = Math.max(b.done[k], r.done[k] ?? 0); for (const k in b.bugs) r.bugs[k] = Math.min(b.bugs[k], r.bugs[k] ?? Infinity);
    for (const id of new Set([a, b].flatMap(x => [...Object.keys(x.at), ...PER.flatMap(p => Object.keys(x[p]))]))) {
      const x = a.at[id] ?? 0, y = b.at[id] ?? 0, [w, l] = x >= y ? [a, b] : [b, a]; if (x || y) r.at[id] = Math.max(x, y);
      for (const p of PER) { const v = w[p][id] ?? (x === y ? l[p][id] : undefined); if (v !== undefined) r[p][id] = v; }
    }
    return r;
  };

  const P = clean({ v: 1 }), S = FS.store = { P, merge, clean, onchange: () => { }, onstate: () => { }, onhide: () => { } };
  let raw = null, db = null, timer = 0, local = true, disk = null, spare = null;
  const some = () => ['done', 'bugs', 'code', 'guess', 'spot'].some(k => Object.keys(P[k]).length), take = o => { Object.assign(P, merge(P, o)); };
  const state = () => S.onstate(S.working()); S.working = () => local || disk !== false; S.some = some;

  const pull = () => { // take in what another tab has saved
    let s = null; try { s = localStorage.getItem(KEY); } catch { local = false; } if (s === null || s === raw) return; raw = s; const o = parse(s); if (o) take(o);
  };
  const flush = () => { // the second copy
    clearTimeout(timer); timer = 0; if (!db) return;
    try {
      const x = db.transaction('kv', 'readwrite', { durability: 'strict' }), kv = x.objectStore('kv'), g = kv.get(KEY);
      g.onsuccess = () => { const o = parse(g.result); if (o) take(o); kv.put(JSON.stringify(P), KEY); }; x.oncomplete = () => { disk = true; state(); }; x.onabort = x.onerror = () => { disk = false; state(); };
    } catch { disk = false; state(); }
  };
  const push = (now = Date.now()) => { P.t = now; const s = JSON.stringify(P); try { localStorage.setItem(KEY, s); local = localStorage.getItem(KEY) === s; raw = s; } catch { local = false; } timer ||= setTimeout(flush, 250); state(); };

  // Every change goes through here. id is the lesson it belongs to, if any.
  S.edit = (f, id) => { pull(); f(P); if (id) P.at[id] = Date.now(); push(); };
  S.last = () => P.t; S.text = () => { pull(); return JSON.stringify(P); };
  S.load = text => { const o = parse(text); if (!o) return false; pull(); o.era = P.era; o.t = 0; take(o); push(); return true; };
  // Start over keeps the old progress aside. bringBack adds it to whatever has been done since.
  S.restart = () => { pull(); if (some()) { spare = JSON.stringify(P); try { localStorage.setItem(OLD, spare); } catch { } } Object.assign(P, clean({ v: 1, era: Math.max(Date.now(), P.era + 1) })); push(); flush(); };
  const old = () => { try { return parse(localStorage.getItem(OLD) ?? spare); } catch { return parse(spare); } };
  S.hasOld = () => !!old(); S.bringBack = () => { const o = old(); if (!o) return; pull(); o.era = P.era; o.t = 0; take(o); spare = null; try { localStorage.removeItem(OLD); } catch { } push(); };

  pull(); try { localStorage.setItem(KEY + '-try', '1'); localStorage.removeItem(KEY + '-try'); } catch { local = false; }
  S.ready = new Promise(res => { // the second copy may know more, for example after a crash
    const no = () => { disk = false; state(); res(); };
    try {
      const q = indexedDB.open(KEY, 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onerror = no;
      q.onsuccess = () => { db = q.result; db.onversionchange = () => { db.close(); db = null; }; const g = db.transaction('kv').objectStore('kv').get(KEY); g.onerror = no; g.onsuccess = () => { disk = true; const o = parse(g.result); if (o) { S.onchange(() => { pull(); take(o); }); push(P.t); } else if (some()) flush(); state(); res(); }; };
    } catch { no(); }
  });
  const look = () => S.onchange(pull);
  addEventListener('storage', e => { if (e.key === KEY) look(); }); addEventListener('focus', look); addEventListener('pageshow', look); addEventListener('pagehide', () => { S.onhide(); flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); else { S.onhide(); flush(); } });
}
