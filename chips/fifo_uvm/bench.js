// What the page needs to know to run and draw the FIFO testbench, and the bench with two FIFOs in a row (chapter 5).
FS.BENCH ??= {};
{
  const own = f => `chips/fifo_uvm/${f}.sv`, pair = f => `chips/fifo_uvm/pair/${f}.sv`;
  const label = f => f.rst === '1' ? 'reset' : [f.push === '1' && `push ${f.din}`, f.pop === '1' && (/^\d+$/.test(f.dout) ? `pop ${f.dout}` : 'pop')].filter(Boolean).join(', ') || 'idle';
  const takes = (bus, drv) => ({ when: v => ['rst', 'push', 'pop'].some(s => v(`top.${bus}.${s}`) === '1'), drv, label: v => { const on = s => v(`top.${bus}.${s}`) === '1'; return on('rst') ? 'reset' : [on('push') && `push ${parseInt(v(`top.${bus}.din`), 16)}`, on('pop') && 'pop'].filter(Boolean).join(' and '); } });
  const waves = (bus, tag = '') => ['rst', 'push', 'din', 'pop', 'dout', 'full', 'empty', 'count'].map(s => [tag + s, `top.${bus}.${s}`, ...(['din', 'dout', 'count'].includes(s) ? ['dec'] : [])]);
  FS.BENCH.fifo_uvm = {
    files: ['fifo_if', 'fifo', 'fifo_pkg', 'top'].map(own), uvm: true, top: 'top',
    includes: ['fifo_item', 'fifo_seq', 'fifo_driver', 'fifo_monitor', 'fifo_scoreboard', 'fifo_agent', 'fifo_env', 'fifo_test'].map(own),
    clk: 'top.clk', chip: 'FIFO', label, takes: [takes('bus')], waves: [['clk', 'top.clk'], ...waves('bus')],
  };
  FS.BENCH.fifo_pair = {
    files: [own('fifo_if'), own('fifo'), own('fifo_pkg'), pair('top')], uvm: true, top: 'top',
    includes: [...['fifo_item', 'fifo_driver', 'fifo_monitor', 'fifo_agent'].map(own), ...['fifo_seq', 'fifo_scoreboard', 'fifo_env', 'fifo_test'].map(pair)],
    clk: 'top.clk', chip: 'Two FIFOs in a row', label, takes: [takes('a', /in_agent/)], waves: [['clk', 'top.clk'], ...waves('a', 'a.'), ...waves('b', 'b.')],
  };
}
