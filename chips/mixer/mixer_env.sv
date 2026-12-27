// The agent groups everything that deals with one interface.
class mixer_agent extends uvm_agent;
  `uvm_component_utils(mixer_agent)

  uvm_sequencer #(mixer_item) sequencer;
  mixer_driver                driver;
  mixer_monitor               monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    sequencer = uvm_sequencer #(mixer_item)::type_id::create("sequencer", this);
    driver    = mixer_driver::type_id::create("driver", this);
    monitor   = mixer_monitor::type_id::create("monitor", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction
endclass

// The environment is the whole testbench, minus the choice of what to send.
class mixer_env extends uvm_env;
  `uvm_component_utils(mixer_env)

  mixer_agent      agent;
  mixer_scoreboard scoreboard;
  mixer_coverage   coverage;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    agent      = mixer_agent::type_id::create("agent", this);
    scoreboard = mixer_scoreboard::type_id::create("scoreboard", this);
    coverage   = mixer_coverage::type_id::create("coverage", this);
  endfunction

  // The monitor tells two listeners: one judges, one counts.
  virtual function void connect_phase(uvm_phase phase);
    agent.monitor.ap.connect(scoreboard.imp);
    agent.monitor.ap.connect(coverage.analysis_export);
  endfunction
endclass
