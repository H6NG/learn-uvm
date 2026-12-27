// Takes items from the sequencer and turns them into wiggles on the wires.
class alu_driver extends uvm_driver #(alu_item);
  `uvm_component_utils(alu_driver)

  virtual alu_if vif;   // the driver's way to the chip's wires

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual alu_if)::get(this, "", "vif", vif))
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

  // Plays one item on the wires.
  virtual task drive(alu_item item);
    vif.valid <= 1;
    vif.op    <= item.op;
    vif.a     <= item.a;
    vif.b     <= item.b;
    //[[
    //| @(posedge vif.clk);   // one clock edge
    do @(posedge vif.clk); while (!vif.ready);   // until the chip takes it
    //]]
    vif.valid <= 0;
  endtask
endclass
