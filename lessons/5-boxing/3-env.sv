// One agent and one scoreboard for each FIFO. Both agents are the same class, and so are both scoreboards.
class fifo_env extends uvm_env;
  `uvm_component_utils(fifo_env)

  fifo_agent      in_agent,  out_agent;
  fifo_scoreboard in_score,  out_score;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    // Customers rely on full and empty, so both scoreboards check them.
    //[[
    //| uvm_config_db #(bit)::set(this, "env.*_score", "check_flags", 1);
    uvm_config_db #(bit)::set(this, "*_score", "check_flags", 1);
    //]]
    in_agent  = fifo_agent::type_id::create("in_agent", this);
    out_agent = fifo_agent::type_id::create("out_agent", this);
    in_score  = fifo_scoreboard::type_id::create("in_score", this);
    out_score = fifo_scoreboard::type_id::create("out_score", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    in_agent.monitor.ap.connect(in_score.imp);
    out_agent.monitor.ap.connect(out_score.imp);
  endfunction
endclass
