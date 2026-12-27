// The agent holds the parts that deal with the chip's wires.
class hello_agent extends uvm_agent;
  `uvm_component_utils(hello_agent)

  hello_driver  driver;
  hello_monitor monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    driver  = hello_driver::type_id::create("driver", this);
    //[[
    //| monitor = hello_monitor::type_id::create("monitor", null);
    monitor = hello_monitor::type_id::create("monitor", this);
    //]]
  endfunction
endclass

// The environment holds the whole testbench.
class hello_env extends uvm_env;
  `uvm_component_utils(hello_env)

  hello_agent      agent;
  hello_scoreboard scoreboard;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    agent = hello_agent::type_id::create("agent", this);
    //[[
    scoreboard = hello_scoreboard::type_id::create("scoreboard", this);
    //]]
  endfunction
endclass
