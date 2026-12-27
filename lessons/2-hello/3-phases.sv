// Sends 5 greetings, one every 10 ns.
class hello_test extends uvm_test;
  `uvm_component_utils(hello_test)

  int sent;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    uvm_top.set_timeout(1us);   // a safety net: UVM stops the test if it's still running then
  endfunction

  virtual task run_phase(uvm_phase phase);
    //[[
    phase.raise_objection(this);
    //]]
    for (int i = 1; i <= 5; i++) begin
      #10;
      sent++;
      `uvm_info("GREET", $sformatf("Greeting %0d of 5", i), UVM_LOW)
    end
    //[[
    phase.drop_objection(this);
    //]]
  endtask

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SUM", $sformatf("%0d of 5 greetings sent", sent), UVM_LOW)
  endfunction
endclass
