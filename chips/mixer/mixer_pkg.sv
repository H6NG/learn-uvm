// The whole testbench in one package, each class after the ones it uses.
`ifndef TIMEOUT
  `define TIMEOUT 1ms
`endif
package mixer_pkg;
  import uvm_pkg::*;
  import mixer_types::*;
  `include "uvm_macros.svh"
  `include "mixer_item.sv"
  `include "mixer_seq.sv"
  `include "mixer_driver.sv"
  `include "mixer_monitor.sv"
  `include "mixer_scoreboard.sv"
  `include "mixer_coverage.sv"
  `include "mixer_env.sv"
  `include "mixer_test.sv"
endpackage
