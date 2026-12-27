// Writes 3 values, one every 5 ns.
class hello_writer extends uvm_component;
  `uvm_component_utils(hello_writer)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    for (int i = 1; i <= 3; i++) begin
      #5;
      `uvm_info("WRITE", $sformatf("Write %0d of 3", i), UVM_LOW)
    end
    phase.drop_objection(this);
  endtask
endclass
