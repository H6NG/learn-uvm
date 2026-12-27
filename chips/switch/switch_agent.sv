// Everything for one port. Active on the inputs. Passive on the outputs, where it only watches.
class switch_agent extends uvm_agent;
  `uvm_component_utils(switch_agent)

  uvm_sequencer #(packet) sequencer;
  switch_driver           driver;
  switch_monitor          monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    monitor = switch_monitor::type_id::create("monitor", this);
    if (get_is_active() == UVM_ACTIVE) begin
      sequencer = uvm_sequencer #(packet)::type_id::create("sequencer", this);
      driver    = switch_driver::type_id::create("driver", this);
    end
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    if (get_is_active() == UVM_ACTIVE)
      driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction
endclass
