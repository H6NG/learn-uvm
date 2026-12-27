// The whole testbench in one package, each class after the ones it uses.
`ifndef TIMEOUT
  `define TIMEOUT 1ms
`endif
package switch_pkg;
  import uvm_pkg::*;
  `include "uvm_macros.svh"
  `include "packet.sv"
  `include "port_seqs.sv"
  `include "switch_vseq.sv"
  `include "switch_driver.sv"
  `include "switch_monitor.sv"
  `include "switch_agent.sv"
  `include "switch_scoreboard.sv"
  `include "switch_env.sv"
  `include "memory_model.sv"
  `include "switch_test.sv"
endpackage
