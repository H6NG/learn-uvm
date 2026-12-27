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
    there_and_back(UVM_WRITE, 'h10, 'hbeef);
    there_and_back(UVM_READ,  'h04, 'h77);
    #50;
    phase.drop_objection(this);
  endtask

  // Tries the adapter without the chip: into a bus item, and out again.
  virtual function void there_and_back(uvm_access_e kind, uvm_reg_addr_t addr, uvm_reg_data_t data);
    uvm_reg_bus_op    in, out;
    uvm_sequence_item item;
    in.kind = kind;   in.addr = addr;   in.data = data;   in.status = UVM_IS_OK;
    // Start with everything wrong, so that a forgotten field shows.
    out.kind = (kind == UVM_READ) ? UVM_WRITE : UVM_READ;
    out.status = UVM_NOT_OK;
    item = env.adapter.reg2bus(in);
    env.adapter.bus2reg(item, out);
    `uvm_info("BACK", $sformatf("in: %s, out: %s", show(in), show(out)), UVM_LOW)
  endfunction

  virtual function string show(uvm_reg_bus_op op);
    return $sformatf("%s 0x%0h 0x%0h %s", op.kind.name(), op.addr, op.data, op.status.name());
  endfunction
endclass
