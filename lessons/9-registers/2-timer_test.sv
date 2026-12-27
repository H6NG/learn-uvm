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

  // Prints what the model knows about CTRL.
  virtual function void end_of_elaboration_phase(uvm_phase phase);
    uvm_reg_field fields[$];
    env.regs.ctrl.get_fields(fields);
    foreach (fields[i]) begin
      uvm_reg_field f = fields[i];
      string where = $sformatf("%0d bit at bit %0d", f.get_n_bits(), f.get_lsb_pos());
      `uvm_info("FIELD", $sformatf("ctrl.%s: %s, %s, reset value %0d", f.get_name(), where, f.get_access(), f.get_reset()), UVM_LOW)
    end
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
