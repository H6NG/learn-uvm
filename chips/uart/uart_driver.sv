// Hands bytes to the chip, with valid and ready.
class uart_byte_driver extends uvm_driver #(uart_item);
  `uvm_component_utils(uart_byte_driver)

  virtual uart_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual uart_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The byte driver has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    vif.tx_valid <= 0;
    @(negedge vif.rst);
    forever begin
      seq_item_port.get_next_item(req);
      drive(req);
      seq_item_port.item_done();
    end
  endtask

  virtual task drive(uart_item item);
    repeat (item.gap) @(posedge vif.clk);
    vif.tx_valid <= 1;
    vif.tx_data  <= item.data;
    do @(posedge vif.clk); while (!vif.tx_ready);   // wait until the chip takes it
    vif.tx_valid <= 0;
  endtask
endclass

// Plays the device at the other end of the cable: sends frames to rx.
class uart_line_driver extends uvm_driver #(uart_item);
  `uvm_component_utils(uart_line_driver)

  virtual uart_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual uart_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The line driver has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    vif.rx <= 1;
    @(negedge vif.rst);
    forever begin
      seq_item_port.get_next_item(req);
      drive(req);
      seq_item_port.item_done();
    end
  endtask

  virtual task drive(uart_item item);
    bit frame[$];
    int shift, last_shift;   // how far the edge after this bit, and the one before it, are from their place

    repeat (item.gap) @(posedge vif.clk);
    if (item.glitch) begin
      vif.rx <= 0;
      @(posedge vif.clk);
      vif.rx <= 1;
      repeat (4) @(posedge vif.clk);
    end

    frame.push_back(0);
    for (int i = 0; i < 8; i++) frame.push_back(item.data[i]);
    if (vif.parity != NONE) frame.push_back((^item.data) ^ (vif.parity == ODD) ^ item.bad_parity);
    frame.push_back(!item.bad_stop);

    foreach (frame[i]) begin
      shift = 0;
      if (i < frame.size() - 1) begin
        if (item.late[i])  shift++;
        if (item.early[i]) shift--;
      end
      vif.rx <= frame[i];
      repeat (4 + shift - last_shift) @(posedge vif.clk);
      last_shift = shift;
    end
    vif.rx <= 1;
    if (item.bad_stop) repeat (4) @(posedge vif.clk);   // the chip needs to see a quiet line again
  endtask
endclass
