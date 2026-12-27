// The test. top.sv starts it by this name.
class uart_test extends uvm_test;
  `uvm_component_utils(uart_test)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  // build_phase: create your environment.

  // run_phase: raise an objection, wait for the end of reset, run your sequences, let the last frames finish, drop the objection.

endclass
