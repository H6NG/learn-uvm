// The whole testbench in one package, each class after the ones it uses.
`ifndef TIMEOUT
  `define TIMEOUT 1ms
`endif
package fifo_pkg;
  import uvm_pkg::*;
  `include "uvm_macros.svh"
  `include "fifo_item.sv"
  `include "fifo_seq.sv"
  `include "fifo_driver.sv"
  `include "fifo_monitor.sv"
  `include "fifo_scoreboard.sv"
  `include "fifo_agent.sv"
  `include "fifo_env.sv"
  `include "fifo_test.sv"
endpackage
