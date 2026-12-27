// The whole testbench in one package, each class after the ones it uses.
package uart_pkg;
  import uvm_pkg::*;
  import uart_types::*;
  `include "uvm_macros.svh"
  `include "uart_item.sv"
  `include "uart_seq.sv"
  `include "uart_driver.sv"
  `include "uart_monitor.sv"
  `include "uart_scoreboard.sv"
  `include "uart_env.sv"
  `include "uart_test.sv"
endpackage
