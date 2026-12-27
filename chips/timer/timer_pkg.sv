// The whole testbench in one package, each class after the ones it uses.
`ifndef TIMEOUT
  `define TIMEOUT 1ms
`endif
package timer_pkg;
  import uvm_pkg::*;
  `include "uvm_macros.svh"
  `include "timer_item.sv"
  `include "timer_driver.sv"
  `include "timer_monitor.sv"
  `include "timer_adapter.sv"
  `include "timer_regs.sv"
  `include "timer_env.sv"
  `include "timer_base_seq.sv"
  `include "timer_seq.sv"
  `include "timer_test.sv"
endpackage
