// What the page needs to know to run and draw the timer testbench.
FS.BENCH ??= {};
{
  const hex = (v, n = 1) => '0x' + v.toString(16).padStart(n, '0'), say = (write, addr, data) => `${write ? 'write' : 'read'} ${hex(addr, 2)}${write || data ? ` = ${hex(data)}` : ''}`, wire = (v, n) => parseInt(v(`top.bus.${n}`), 16);
  FS.BENCH.timer = {
    files: ['timer_if', 'timer', 'timer_pkg', 'top'].map(f => `chips/timer/${f}.sv`), uvm: true, top: 'top',
    includes: ['timer_item', 'timer_driver', 'timer_monitor', 'timer_adapter', 'timer_regs', 'timer_env', 'timer_base_seq', 'timer_seq', 'timer_test'].map(f => `chips/timer/${f}.sv`),
    clk: 'top.clk', chip: 'Timer',
    label: f => 'addr' in f ? say(f.write === '1', +f.addr, +f.data) : null,
    takes: [{ when: v => v('top.bus.rst') === '0' && v('top.bus.valid') === '1', label: v => v('top.bus.write') === '1' ? say(true, wire(v, 'addr'), wire(v, 'wdata')) : say(false, wire(v, 'addr'), 0) }],
    waves: [['clk', 'top.clk'], ['rst', 'top.bus.rst'], ['valid', 'top.bus.valid'], ['write', 'top.bus.write'], ['addr', 'top.bus.addr'], ['wdata', 'top.bus.wdata'], ['rdata', 'top.bus.rdata'], ['irq', 'top.bus.irq'], ['count', 'top.dut.count', 'dec']],
  };
}
