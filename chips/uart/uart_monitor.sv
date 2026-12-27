// Watches the byte side: what goes into the chip, and what comes out of it.
class uart_byte_monitor extends uvm_monitor;
  `uvm_component_utils(uart_byte_monitor)

  virtual uart_if vif;
  uvm_analysis_port #(uart_item) sent_ap, received_ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    sent_ap     = new("sent_ap", this);
    received_ap = new("received_ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual uart_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The byte monitor has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    uart_item seen;
    forever begin
      @(posedge vif.clk);
      if (vif.tx_valid && vif.tx_ready) begin
        seen = uart_item::type_id::create("seen");
        seen.data = vif.tx_data;
        sent_ap.write(seen);
      end
      if (vif.rx_valid) begin
        seen = uart_item::type_id::create("seen");
        seen.data       = vif.rx_data;
        seen.bad_parity = vif.parity_error;
        seen.bad_stop   = vif.frame_error;
        received_ap.write(seen);
      end
    end
  endtask
endclass

// Watches one of the two lines and turns the wiggles back into bytes.
class uart_line_monitor extends uvm_monitor;
  `uvm_component_utils(uart_line_monitor)

  virtual uart_if vif;
  bit on_rx;   // 0: watch tx, 1: watch rx. The agent sets it
  uvm_analysis_port #(uart_item) ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    ap = new("ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual uart_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The line monitor has no virtual interface")
  endfunction

  virtual function logic line();
    return on_rx ? vif.rx : vif.tx;
  endfunction

  virtual task run_phase(uvm_phase phase);
    @(negedge vif.rst);
    forever begin
      do @(posedge vif.clk); while (line() !== 0);
      read_frame();
    end
  endtask

  // Starts in the first clock of a start bit and ends in the last clock of the stop bit.
  virtual task read_frame();
    uart_item seen;
    logic [10:0] bits;
    logic first;
    int size = (vif.parity == NONE) ? 10 : 11;

    for (int i = 0; i < size * 4; i++) begin
      if (i > 0) @(posedge vif.clk);
      if (i % 4 == 0) first = line();
      if (i % 4 == 2) bits[i / 4] = line();
      // Edges on rx may be a clock off. The chip's own output has no such excuse.
      if (!on_rx && line() !== first)
        `uvm_error("TIMING", $sformatf("Bit %0d of a frame on tx didn't stay the same for 4 clocks", i / 4))
      if (i == 2 && bits[0] !== 0) return;   // a glitch, not a start bit
    end

    seen = uart_item::type_id::create("seen");
    seen.data       = bits[8:1];
    seen.bad_parity = (vif.parity != NONE) && ((^bits[9:1]) != (vif.parity == ODD));
    seen.bad_stop   = (bits[size - 1] !== 1);
    ap.write(seen);
    while (line() === 0) @(posedge vif.clk);   // after a bad stop bit, wait for a quiet line
  endtask
endclass
