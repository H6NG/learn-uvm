// The base test: builds the environment and runs the sequence. Every other test starts from this one.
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

  virtual task run_phase(uvm_phase phase);
    alu_seq seq = alu_seq::type_id::create("seq");
    phase.raise_objection(this);
    seq.start(env.agent.sequencer);
    #50;                             // let the last results come out
    phase.drop_objection(this);
  endtask
endclass

// The same commands in the same environment, but a longer sequence.
class long_test extends alu_test;
  `uvm_component_utils(long_test)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    alu_seq::type_id::set_type_override(long_seq::get_type());
    super.build_phase(phase);        // the base test builds the environment
  endfunction
endclass

//[[
//| // rude_test goes here
// The same commands again, from a driver that doesn't wait. The monitor has to complain.
class rude_test extends alu_test;
  `uvm_component_utils(rude_test)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    alu_driver::type_id::set_type_override(rude_driver::get_type());
    super.build_phase(phase);
  endfunction
endclass
//]]
