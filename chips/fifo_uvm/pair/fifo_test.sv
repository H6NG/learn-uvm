// Says which agents drive, picks the sequence, and keeps the simulation alive while it runs.
class fifo_test extends uvm_test;
  `uvm_component_utils(fifo_test)

  fifo_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    uvm_config_db #(uvm_active_passive_enum)::set(this, "env.out_agent", "is_active", UVM_PASSIVE);
`ifdef CHIP_LEVEL
    uvm_config_db #(uvm_active_passive_enum)::set(this, "env.in_agent", "is_active", UVM_PASSIVE);
`endif
    env = fifo_env::type_id::create("env", this);
    uvm_top.set_timeout(`TIMEOUT);   // a safety net, in case something never ends
  endfunction

  virtual task run_phase(uvm_phase phase);
    phase.raise_objection(this);
    if (env.in_agent.get_is_active() == UVM_ACTIVE) begin
      fifo_seq seq = fifo_seq::type_id::create("seq");
      seq.start(env.in_agent.sequencer);
    end else
      #100;                          // nothing to send, so only watch for a while
    #30;                             // let the last values reach the second FIFO
    phase.drop_objection(this);
  endtask
endclass
