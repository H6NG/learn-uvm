// Draws a beetle for a bug: chip pins for legs, circuit traces on its back. The same number always gives the same beetle.
FS.beetle = (seed, { ghost = false, size = 160, title = '' } = {}) => {
  let s = seed * 7919 + 13; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647), pick = l => l[Math.floor(r() * l.length)];
  const [a, b, c] = ghost ? ['none', 'none', 'none'] : pick([['#0f7c8a', '#0a4f5e', '#7fe0d8'], ['#b5532a', '#74301a', '#ffc79c'], ['#6a3fa0', '#40246b', '#d5b5ff'], ['#1f5fd0', '#143b86', '#a9cbff'], ['#a3264c', '#66142f', '#ffb0c4'], ['#3c4250', '#1f232d', '#f0b48a']]);
  const W = 30 + r() * 12, H = 44 + r() * 14, hd = 13 + r() * 6, y0 = 78, ink = ghost ? 'currentColor' : '#12162b', sw = ghost ? 1.5 : 2, dash = ghost ? 'stroke-dasharray="3 4"' : '';
  const wing = m => `M80 ${y0 - H * .55} C${80 + m * W * 1.15} ${y0 - H * .6} ${80 + m * W * 1.25} ${y0 + H * .55} 80 ${y0 + H}Z`;
  const legs = [-0.35, .12, .58].map((k, i) => [-1, 1].map(m => { const x = 80 + m * W * .82, y = y0 + H * k, d = (i - 1) * 9; return `<path d="M${x} ${y}h${m * 13}v${d + (i ? 6 : -8)}h${m * 11}" fill="none" stroke="${ink}" stroke-width="${sw + 1}" ${dash}/>${ghost ? '' : `<rect x="${x + m * 24 - 3}" y="${y + d + (i ? 6 : -8) - 3}" width="6" height="6" fill="#e0a07a" stroke="${ink}"/>`}`; }).join('')).join('');
  let marks = ''; if (!ghost) for (let i = 0; i < 3; i++) { const y = y0 - H * .25 + i * H * .34, dx = W * (.35 + r() * .3), up = (r() - .5) * 12; for (const m of [-1, 1]) marks += `<path d="M${80 + m * 3} ${y}h${m * dx * .5}l${m * 6} ${up}h${m * dx * .35}" fill="none" stroke="${c}" stroke-width="2"/><circle cx="${80 + m * (3 + dx * .85 + 6)}" cy="${y + up}" r="2.8" fill="${a}" stroke="${c}" stroke-width="1.8"/>`; }
  const ant = r() > .5 ? 1 : -1, hy = y0 - H * .55;
  return `<svg viewBox="0 0 160 150" width="${size}" height="${size * 150 / 160}" role="img" aria-label="${title}"><g stroke-linejoin="round" stroke-linecap="round">
${legs}<path d="M74 ${hy - hd}q-8 -16 ${-20 - 6 * ant} -18M86 ${hy - hd}q8 -16 ${20 + 6 * ant} -18" fill="none" stroke="${ink}" stroke-width="${sw}" ${dash}/>
<ellipse cx="80" cy="${hy - 2}" rx="${hd + 6}" ry="${hd}" fill="${b}" stroke="${ink}" stroke-width="${sw}" ${dash}/>${ghost ? '' : `<circle cx="73" cy="${hy - 7}" r="2.4" fill="${c}"/><circle cx="87" cy="${hy - 7}" r="2.4" fill="${c}"/>`}
<path d="${wing(-1)}" fill="${a}" stroke="${ink}" stroke-width="${sw}" ${dash}/><path d="${wing(1)}" fill="${ghost ? 'none' : b}" stroke="${ink}" stroke-width="${sw}" ${dash}/><path d="${wing(1)}" fill="${a}" opacity="${ghost ? 0 : .72}"/>
${marks}${ghost ? '' : `<path d="M${80 - W * .62} ${y0 - H * .2}q-3 ${H * .25} 3 ${H * .45}" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/><circle cx="80" cy="${y0 - H * .38}" r="4" fill="#e9ecf4" stroke="${ink}"/><circle cx="79" cy="${y0 - H * .38 - 1}" r="1.3" fill="#fff"/>`}</g></svg>`;
};
