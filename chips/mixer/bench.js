// What the page needs to know to run and draw the sound mixer's testbench.
{
  const s8 = h => { const n = parseInt(h, 16); return n > 127 ? n - 256 : n; };
  (FS.BENCH ??= {}).mixer = {
    files: ['mixer_types', 'mixer_if', 'mixer', 'mixer_pkg', 'top'].map(f => `chips/mixer/${f}.sv`), uvm: true, top: 'top',
    includes: ['mixer_item', 'mixer_driver', 'mixer_monitor', 'mixer_scoreboard', 'mixer_coverage', 'mixer_env', 'mixer_test'].map(f => `chips/mixer/${f}.sv`),
    clk: 'top.clk', chip: 'Mixer',
    label: f => `${f.mode} ${f.a}, ${f.b} ×${f.gain}${f.result !== '0' ? ` = ${f.result}` : ''}`,
    takes: [{ when: v => v('top.bus.valid') === '1' && v('top.bus.rst') === '0', label: v => `${v('top.bus.mode')} ${s8(v('top.bus.a'))}, ${s8(v('top.bus.b'))} ×${v('top.bus.gain')}` }],
    waves: [['clk', 'top.clk'], ['rst', 'top.bus.rst'], ['valid', 'top.bus.valid'], ['mode', 'top.bus.mode'], ['a', 'top.bus.a', 'signed'], ['b', 'top.bus.b', 'signed'], ['gain', 'top.bus.gain', 'dec'], ['done', 'top.bus.done'], ['result', 'top.bus.result', 'signed']],
  };
}
