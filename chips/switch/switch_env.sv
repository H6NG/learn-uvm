// Four agents of the same class, one for each port, and one scoreboard.
class switch_env extends uvm_env;
  `uvm_component_utils(switch_env)

  switch_agent      in0, in1, out0, out1;
  switch_scoreboard scoreboard;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    uvm_config_db #(uvm_active_passive_enum)::set(this, "out*", "is_active", UVM_PASSIVE);
    in0  = switch_agent::type_id::create("in0", this);
    in1  = switch_agent::type_id::create("in1", this);
    out0 = switch_agent::type_id::create("out0", this);
    out1 = switch_agent::type_id::create("out1", this);
    scoreboard = switch_scoreboard::type_id::create("scoreboard", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    in0.monitor.ap.connect(scoreboard.in_imp);
    in1.monitor.ap.connect(scoreboard.in_imp);
    out0.monitor.ap.connect(scoreboard.out_imp);
    out1.monitor.ap.connect(scoreboard.out_imp);
  endfunction
endclass
