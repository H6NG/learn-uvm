// Each class comes after the ones it uses.
package hello_pkg;
  import uvm_pkg::*;
  `include "uvm_macros.svh"
  `include "hello_parts.sv"
  `include "hello_env.sv"
  `include "hello_test.sv"
endpackage
