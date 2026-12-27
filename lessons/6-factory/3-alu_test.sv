// The base test: builds the environment, says which driver it got, and runs the sequence.
class alu_test extends uvm_test;
  `uvm_component_utils(alu_test)

  alu_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env = alu_env::type_id::create("env", this);
    uvm_top.set_timeout(`TIMEOUT);   // a safety net, in case something never ends
  endfunction

  virtual function void end_of_elaboration_phase(uvm_phase phase);
    `uvm_info("BUILT", {"The driver is a ", env.agent.driver.get_type_name()}, UVM_LOW)
  endfunction

  virtual task run_phase(uvm_phase phase);
    alu_seq seq = alu_seq::type_id::create("seq");
    phase.raise_objection(this);
    seq.start(env.agent.sequencer);
    #50;                             // let the last results come out
    phase.drop_objection(this);
  endtask
endclass

// The same test with a driver that takes breaks.
class slow_test extends alu_test;
  `uvm_component_utils(slow_test)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    alu_driver::type_id::set_type_override(slow_driver::get_type());
    super.build_phase(phase);        // the base test builds the environment
  endfunction
endclass
