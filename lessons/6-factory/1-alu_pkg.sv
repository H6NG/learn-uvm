// The whole testbench in one package, each class after the ones it uses.
`ifndef TIMEOUT
  `define TIMEOUT 1ms
`endif
package alu_pkg;
  import uvm_pkg::*;
  import alu_types::*;
  `include "uvm_macros.svh"
  `include "alu_item.sv"
  `include "corner_item.sv"
  `include "alu_seq.sv"
  `include "alu_driver.sv"
  `include "alu_monitor.sv"
  `include "alu_scoreboard.sv"
  `include "alu_env.sv"
  `include "alu_test.sv"
endpackage
