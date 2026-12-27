// The smallest UVM test there is. It says hello and stops.
class hello_test extends uvm_test;
  //[[
  //| // one line is missing here
  `uvm_component_utils(hello_test)
  //]]

  // Every test starts like this. The next lesson explains what a parent is.
  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  // UVM calls run_phase by itself, once the test exists.
  virtual task run_phase(uvm_phase phase);
    `uvm_info("HELLO", "My first UVM test is running", UVM_LOW)
    //[[
    `uvm_info("DETAIL", "Only people who ask for more see this line", UVM_HIGH)
    //]]
  endtask
endclass
