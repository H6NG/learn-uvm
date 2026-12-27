class timer_agent extends uvm_agent;
  `uvm_component_utils(timer_agent)

  uvm_sequencer #(timer_item) sequencer;
  timer_driver                driver;
  timer_monitor               monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    sequencer = uvm_sequencer #(timer_item)::type_id::create("sequencer", this);
    driver    = timer_driver::type_id::create("driver", this);
    monitor   = timer_monitor::type_id::create("monitor", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction
endclass

// The bus agent, the register model, and what connects the two.
class timer_env extends uvm_env;
  `uvm_component_utils(timer_env)

  timer_agent    agent;
  timer_regs     regs;
  timer_adapter  adapter;
  //[[
  uvm_reg_predictor #(timer_item) predictor;
  //]]

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    agent   = timer_agent::type_id::create("agent", this);
    adapter = timer_adapter::type_id::create("adapter");
    regs    = timer_regs::type_id::create("regs");
    regs.build();
    regs.reset();   // the model starts with the reset values
    //[[
    predictor = uvm_reg_predictor #(timer_item)::type_id::create("predictor", this);
    //]]
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    regs.default_map.set_sequencer(agent.sequencer, adapter);
    //[[
    // The predictor updates the model from what the monitor sees, no matter who made the access.
    regs.default_map.set_auto_predict(0);
    predictor.map     = regs.default_map;
    predictor.adapter = adapter;
    agent.monitor.ap.connect(predictor.bus_in);
    //| // After each access through the model, the model updates itself.
    //| regs.default_map.set_auto_predict(1);
    //]]
  endfunction
endclass
