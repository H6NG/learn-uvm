// The agent groups everything that deals with one interface.
class alu_agent extends uvm_agent;
  `uvm_component_utils(alu_agent)

  uvm_sequencer #(alu_item) sequencer;
  alu_driver                driver;
  alu_monitor               monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    sequencer = uvm_sequencer #(alu_item)::type_id::create("sequencer", this);
    //[[
    //| driver    = new("driver", this);
    driver    = alu_driver::type_id::create("driver", this);
    //]]
    monitor   = alu_monitor::type_id::create("monitor", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction
endclass

// The environment is the whole testbench, minus the choice of what to send.
class alu_env extends uvm_env;
  `uvm_component_utils(alu_env)

  alu_agent      agent;
  alu_scoreboard scoreboard;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    agent      = alu_agent::type_id::create("agent", this);
    scoreboard = alu_scoreboard::type_id::create("scoreboard", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    agent.monitor.ap.connect(scoreboard.imp);
  endfunction
endclass
