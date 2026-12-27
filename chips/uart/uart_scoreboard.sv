// Four inputs: both ends of both directions.
`uvm_analysis_imp_decl(_sent)
`uvm_analysis_imp_decl(_on_tx)
`uvm_analysis_imp_decl(_on_rx)
`uvm_analysis_imp_decl(_received)

// Whatever goes in at one end has to come out at the other, once, in order and with the right flags.
class uart_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(uart_scoreboard)

  uvm_analysis_imp_sent     #(uart_item, uart_scoreboard) sent_imp;
  uvm_analysis_imp_on_tx    #(uart_item, uart_scoreboard) on_tx_imp;
  uvm_analysis_imp_on_rx    #(uart_item, uart_scoreboard) on_rx_imp;
  uvm_analysis_imp_received #(uart_item, uart_scoreboard) received_imp;

  uart_item to_send[$];      // bytes the chip took and hasn't sent yet
  uart_item to_receive[$];   // frames that arrived on rx and weren't delivered yet
  int sent, received;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    sent_imp     = new("sent_imp", this);
    on_tx_imp    = new("on_tx_imp", this);
    on_rx_imp    = new("on_rx_imp", this);
    received_imp = new("received_imp", this);
  endfunction

  virtual function void write_sent(uart_item t);
    to_send.push_back(t);
  endfunction

  virtual function void write_on_tx(uart_item t);
    uart_item want;
    sent++;
    if (to_send.size() == 0) begin
      `uvm_error("TX", $sformatf("Frame %s on tx, but there was no byte to send", t.convert2string()))
      return;
    end
    want = to_send.pop_front();
    if (t.data != want.data || t.bad_parity || t.bad_stop)
      `uvm_error("TX", $sformatf("Byte %02h went out on tx as %s", want.data, t.convert2string()))
  endfunction

  virtual function void write_on_rx(uart_item t);
    to_receive.push_back(t);
  endfunction

  virtual function void write_received(uart_item t);
    uart_item want;
    received++;
    if (to_receive.size() == 0) begin
      `uvm_error("RX", $sformatf("The chip delivered %s, but no frame had arrived on rx", t.convert2string()))
      return;
    end
    want = to_receive.pop_front();
    if (t.data != want.data || t.bad_parity != want.bad_parity || t.bad_stop != want.bad_stop)
      `uvm_error("RX", $sformatf("Frame on rx: %s. The chip delivered: %s", want.convert2string(), t.convert2string()))
  endfunction

  // A lost byte never shows up as a wrong one, so look at what's left at the end.
  virtual function void check_phase(uvm_phase phase);
    super.check_phase(phase);
    if (to_send.size() != 0)    `uvm_error("TX", $sformatf("%0d bytes never came out on tx", to_send.size()))
    if (to_receive.size() != 0) `uvm_error("RX", $sformatf("%0d frames on rx were never delivered", to_receive.size()))
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SCORE", $sformatf("%0d frames sent, %0d bytes received", sent, received), UVM_LOW)
  endfunction
endclass
