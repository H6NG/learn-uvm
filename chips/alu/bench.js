// What the page needs to know to run and draw the ALU testbench.
FS.BENCH ??= {};
FS.BENCH.alu = {
  files: ['chips/alu/alu_types.sv', 'chips/alu/alu_if.sv', 'chips/alu/alu.sv', 'chips/alu/alu_pkg.sv', 'chips/alu/top.sv'], uvm: true, top: 'top',
  includes: ['alu_item', 'alu_driver', 'alu_monitor', 'alu_scoreboard', 'alu_env', 'alu_test'].map(f => `chips/alu/${f}.sv`),
  clk: 'top.clk', chip: 'ALU',
  label: f => `${f.op} ${f.a}, ${f.b}${f.result !== '0' ? ` = ${f.result}` : ''}`,
  takes: [{ when: v => v('top.bus.valid') === '1' && v('top.bus.ready') === '1', label: v => `${v('top.bus.op')} ${parseInt(v('top.bus.a'), 16)}, ${parseInt(v('top.bus.b'), 16)}` }],
  waves: [['clk', 'top.clk'], ['rst', 'top.bus.rst'], ['valid', 'top.bus.valid'], ['ready', 'top.bus.ready'], ['op', 'top.bus.op'], ['a', 'top.bus.a', 'dec'], ['b', 'top.bus.b', 'dec'], ['done', 'top.bus.done'], ['result', 'top.bus.result', 'dec']],
};
FS.BENCH.fifo = {
  view: 'fifo',
  files: ['chips/fifo/fifo.sv'], top: 'tb', includes: [], chip: 'FIFO', clk: 'tb.clk',
  waves: [['clk', 'tb.clk'], ['rst', 'tb.rst'], ['push', 'tb.push'], ['din', 'tb.din', 'dec'], ['pop', 'tb.pop'], ['dout', 'tb.dout', 'dec'], ['full', 'tb.full'], ['empty', 'tb.empty'], ['count', 'tb.count', 'dec']],
};
