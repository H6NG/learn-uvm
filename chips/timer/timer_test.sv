class timer_test extends uvm_test;
  `uvm_component_utils(timer_test)

  timer_env        env;
  virtual timer_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env = timer_env::type_id::create("env", this);
    if (!uvm_config_db #(virtual timer_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The test has no virtual interface")
    uvm_top.set_timeout(`TIMEOUT);   // a safety net, in case something never ends
  endfunction

  virtual task run_phase(uvm_phase phase);
    timer_seq seq = timer_seq::type_id::create("seq");
    seq.regs = env.regs;
    seq.vif  = vif;
    phase.raise_objection(this);
    seq.start(env.agent.sequencer);
    #50;
    phase.drop_objection(this);
  endtask
endclass
