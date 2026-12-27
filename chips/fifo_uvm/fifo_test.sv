// Picks the sequence to run, and keeps the simulation alive while it runs.
class fifo_test extends uvm_test;
  `uvm_component_utils(fifo_test)

  fifo_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env = fifo_env::type_id::create("env", this);
    uvm_top.set_timeout(`TIMEOUT);   // a safety net, in case something never ends
  endfunction

  virtual task run_phase(uvm_phase phase);
    fifo_seq seq = fifo_seq::type_id::create("seq");
    phase.raise_objection(this);
    seq.start(env.agent.sequencer);
    #20;                             // let the monitor see the last cycle
    phase.drop_objection(this);
  endtask
endclass
