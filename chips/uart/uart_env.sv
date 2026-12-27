// Everything on the side of the chip that talks in bytes.
class uart_byte_agent extends uvm_agent;
  `uvm_component_utils(uart_byte_agent)

  uvm_sequencer #(uart_item) sequencer;
  uart_byte_driver           driver;
  uart_byte_monitor          monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    monitor = uart_byte_monitor::type_id::create("monitor", this);
    if (get_is_active() == UVM_ACTIVE) begin
      sequencer = uvm_sequencer #(uart_item)::type_id::create("sequencer", this);
      driver    = uart_byte_driver::type_id::create("driver", this);
    end
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    if (get_is_active() == UVM_ACTIVE) driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction
endclass

// Everything on the side with the two lines.
class uart_line_agent extends uvm_agent;
  `uvm_component_utils(uart_line_agent)

  uvm_sequencer #(uart_item) sequencer;
  uart_line_driver           driver;
  uart_line_monitor          tx_monitor, rx_monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    tx_monitor = uart_line_monitor::type_id::create("tx_monitor", this);
    rx_monitor = uart_line_monitor::type_id::create("rx_monitor", this);
    rx_monitor.on_rx = 1;
    if (get_is_active() == UVM_ACTIVE) begin
      sequencer = uvm_sequencer #(uart_item)::type_id::create("sequencer", this);
      driver    = uart_line_driver::type_id::create("driver", this);
    end
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    if (get_is_active() == UVM_ACTIVE) driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction
endclass

class uart_env extends uvm_env;
  `uvm_component_utils(uart_env)

  uart_byte_agent byte_agent;
  uart_line_agent line_agent;
  uart_scoreboard scoreboard;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    byte_agent = uart_byte_agent::type_id::create("byte_agent", this);
    line_agent = uart_line_agent::type_id::create("line_agent", this);
    scoreboard = uart_scoreboard::type_id::create("scoreboard", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    byte_agent.monitor.sent_ap.connect(scoreboard.sent_imp);
    line_agent.tx_monitor.ap.connect(scoreboard.on_tx_imp);
    line_agent.rx_monitor.ap.connect(scoreboard.on_rx_imp);
    byte_agent.monitor.received_ap.connect(scoreboard.received_imp);
  endfunction
endclass
