// What the page needs to know to run and draw the switch testbench.
{
  const hex = x => parseInt(x, 16), take = p => ({ when: v => v(`top.${p}.valid`) === '1' && v(`top.${p}.ready`) === '1', label: v => `${hex(v(`top.${p}.data`))} to out${v(`top.${p}.dst`)}`, drv: new RegExp(`\\.${p}\\.`) });
  (FS.BENCH ??= {}).switch = {
    files: ['port_if', 'packet_switch', 'switch_pkg', 'top'].map(f => `chips/switch/${f}.sv`), uvm: true, top: 'top',
    includes: ['packet', 'burst_seq', 'switch_vseq', 'switch_driver', 'switch_monitor', 'switch_agent', 'switch_scoreboard', 'switch_env', 'switch_test'].map(f => `chips/switch/${f}.sv`),
    clk: 'top.clk', chip: 'Switch',
    label: f => f.src === '-1' ? `${f.data} to out${f.dst}` : `${f.data} (in${f.src} to out${f.dst})`,
    takes: [take('in0'), take('in1')],
    waves: [['clk', 'top.clk'], ...['in0', 'in1'].flatMap(p => [[`${p} valid`, `top.${p}.valid`], [`${p} ready`, `top.${p}.ready`], [`${p} dst`, `top.${p}.dst`], [`${p} data`, `top.${p}.data`, 'dec']]), ...['out0', 'out1'].flatMap(p => [[`${p} valid`, `top.${p}.valid`], [`${p} ready`, `top.${p}.ready`], [`${p} src`, `top.${p}.src`], [`${p} data`, `top.${p}.data`, 'dec']])],
  };
}
