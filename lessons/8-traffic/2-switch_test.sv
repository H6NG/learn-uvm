// The usual test, plus the memory that listens to output 1.
class switch_test extends uvm_test;
  `uvm_component_utils(switch_test)

  switch_env   env;
  memory_model memory;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env    = switch_env::type_id::create("env", this);
    memory = memory_model::type_id::create("memory", this);
    uvm_top.set_timeout(`TIMEOUT);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    env.out1.monitor.ap.connect(memory.analysis_export);
  endfunction

  virtual task run_phase(uvm_phase phase);
    switch_vseq vseq = switch_vseq::type_id::create("vseq");
    vseq.in0 = env.in0.sequencer;
    vseq.in1 = env.in1.sequencer;
    phase.raise_objection(this);
    vseq.start(null);
    #200;                            // let the last packets come out
    phase.drop_objection(this);
  endtask
endclass
