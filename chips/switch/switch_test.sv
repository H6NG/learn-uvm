// Starts the virtual sequence and keeps the simulation alive until the last packet is out.
class switch_test extends uvm_test;
  `uvm_component_utils(switch_test)

  switch_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env = switch_env::type_id::create("env", this);
    uvm_top.set_timeout(`TIMEOUT);   // a safety net, in case something never ends
  endfunction

  virtual task run_phase(uvm_phase phase);
    int seen;
    switch_vseq vseq = switch_vseq::type_id::create("vseq");
    vseq.in0 = env.in0.sequencer;
    vseq.in1 = env.in1.sequencer;
    phase.raise_objection(this);
    vseq.start(null);                // no sequencer of its own
    do begin                         // wait until nothing has moved for 200 ns
      seen = env.scoreboard.moves;
      #200;
    end while (env.scoreboard.moves != seen);
    phase.drop_objection(this);
  endtask
endclass
