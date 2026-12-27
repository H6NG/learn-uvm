// Reads 5 values, one every 10 ns, after the chip is out of reset.
class hello_reader extends uvm_component;
  `uvm_component_utils(hello_reader)

  int done;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task run_phase(uvm_phase phase);
    //[[
    //| #20;   // the chip is in reset for the first 20 ns
    //| phase.raise_objection(this);
    phase.raise_objection(this);
    #20;   // the chip is in reset for the first 20 ns
    //]]
    repeat (5) begin
      #10;
      done++;
      `uvm_info("READ", $sformatf("Read %0d of 5", done), UVM_LOW)
    end
    phase.drop_objection(this);
  endtask

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SUM", $sformatf("%0d of 5 reads done", done), UVM_LOW)
  endfunction
endclass
