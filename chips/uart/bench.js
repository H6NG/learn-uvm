// What the page needs to know to run and draw the UART testbench.
(FS.BENCH ??= {}).uart = {
  files: ['chips/uart/uart_types.sv', 'chips/uart/uart_if.sv', 'chips/uart/uart.sv', 'chips/uart/uart_pkg.sv', 'chips/uart/top.sv'], uvm: true, top: 'top',
  includes: ['uart_item', 'uart_seq', 'uart_driver', 'uart_monitor', 'uart_scoreboard', 'uart_env', 'uart_test'].map(f => `chips/uart/${f}.sv`),
  clk: 'top.clk', chip: 'UART',
  // People name the fields of their own items, so this only helps when there is one called data.
  label: f => /^\d+$/.test(f.data ?? '') ? (+f.data).toString(16).toUpperCase().padStart(2, '0') + (f.bad_parity === '1' ? ', bad parity' : '') + (f.bad_stop === '1' ? ', bad stop' : '') : null,
  takes: [{ when: v => v('top.bus.tx_valid') === '1' && v('top.bus.tx_ready') === '1', label: v => (v('top.bus.tx_data') ?? '').toUpperCase(), drv: /byte|send|host|(^|[._])tx/i }],
  waves: [['clk', 'top.clk'], ['rst', 'top.bus.rst'], ['parity', 'top.bus.parity'], ['tx_valid', 'top.bus.tx_valid'], ['tx_ready', 'top.bus.tx_ready'], ['tx_data', 'top.bus.tx_data'], ['tx', 'top.bus.tx'], ['rx', 'top.bus.rx'], ['rx_valid', 'top.bus.rx_valid'], ['rx_data', 'top.bus.rx_data'], ['parity_error', 'top.bus.parity_error'], ['frame_error', 'top.bus.frame_error']],
};
