// Picks the sequence to run, and keeps the simulation alive while it runs.
class alu_test extends uvm_test;
  `uvm_component_utils(alu_test)

  alu_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    //[[
    //| // one line is missing here
    alu_item::type_id::set_type_override(corner_item::get_type());
    //]]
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
