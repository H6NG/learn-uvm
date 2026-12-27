// Takes items from the sequencer and puts each one on the wires for one clock edge.
class mixer_driver extends uvm_driver #(mixer_item);
  `uvm_component_utils(mixer_driver)

  virtual mixer_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual mixer_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The driver has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    vif.valid <= 0;
    @(negedge vif.rst);
    forever begin
      seq_item_port.get_next_item(req);
      drive(req);
      seq_item_port.item_done();
    end
  endtask

  virtual task drive(mixer_item item);
    vif.valid <= 1;
    vif.mode  <= item.mode;
    vif.a     <= item.a;
    vif.b     <= item.b;
    vif.gain  <= item.gain;
    @(posedge vif.clk);       // the chip takes it here
    vif.valid <= 0;
  endtask
endclass
