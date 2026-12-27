// Three empty parts. Later they get real work. For now, each one only says that it's there.

// A real driver extends uvm_driver, and that one needs a connection. This is only a stand-in.
class hello_driver extends uvm_component;
  `uvm_component_utils(hello_driver)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task run_phase(uvm_phase phase);
    `uvm_info("HERE", "I drive the wires", UVM_LOW)
  endtask
endclass

class hello_monitor extends uvm_monitor;
  `uvm_component_utils(hello_monitor)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task run_phase(uvm_phase phase);
    `uvm_info("HERE", "I watch the wires", UVM_LOW)
  endtask
endclass

class hello_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(hello_scoreboard)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task run_phase(uvm_phase phase);
    `uvm_info("HERE", "I check the answers", UVM_LOW)
  endtask
endclass
