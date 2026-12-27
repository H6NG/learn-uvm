// Everything that deals with one fifo_if, in one box.
class fifo_agent extends uvm_agent;
  `uvm_component_utils(fifo_agent)

  uvm_sequencer #(fifo_item) sequencer;
  fifo_driver                driver;
  fifo_monitor               monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);             // reads is_active from the config_db
    //[[
    //| monitor   = fifo_monitor::type_id::create("monitor", this);
    //| sequencer = uvm_sequencer #(fifo_item)::type_id::create("sequencer", this);
    //| driver    = fifo_driver::type_id::create("driver", this);
    monitor = fifo_monitor::type_id::create("monitor", this);
    if (get_is_active() == UVM_ACTIVE) begin
      sequencer = uvm_sequencer #(fifo_item)::type_id::create("sequencer", this);
      driver    = fifo_driver::type_id::create("driver", this);
    end
    //]]
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    //[[
    //| driver.seq_item_port.connect(sequencer.seq_item_export);
    if (get_is_active() == UVM_ACTIVE)
      driver.seq_item_port.connect(sequencer.seq_item_export);
    //]]
  endfunction
endclass
