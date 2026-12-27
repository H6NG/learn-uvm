// Both directions at once, in every parity setting.
class uart_test extends uvm_test;
  `uvm_component_utils(uart_test)

  virtual uart_if vif;
  uart_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env = uart_env::type_id::create("env", this);
    if (!uvm_config_db #(virtual uart_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The test has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    parity_e settings[3] = '{NONE, EVEN, ODD};
    uart_byte_seq  bytes  = uart_byte_seq::type_id::create("bytes");
    uart_frame_seq frames = uart_frame_seq::type_id::create("frames");

    phase.raise_objection(this);
    @(negedge vif.rst);
    foreach (settings[i]) begin
      vif.parity <= settings[i];         // only while both lines are quiet
      @(posedge vif.clk);
      fork
        bytes.start(env.byte_agent.sequencer);
        frames.start(env.line_agent.sequencer);
      join
      repeat (100) @(posedge vif.clk);   // two frames can still be on their way
    end
    phase.drop_objection(this);
  endtask
endclass
