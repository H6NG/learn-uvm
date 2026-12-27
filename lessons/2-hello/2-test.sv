// The test holds the environment. UVM creates the test itself and names it uvm_test_top.
class hello_test extends uvm_test;
  `uvm_component_utils(hello_test)

  hello_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env = hello_env::type_id::create("env", this);
  endfunction
endclass
