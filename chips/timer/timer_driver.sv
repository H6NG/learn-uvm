// Plays bus accesses on the wires. For a read, it puts the answer into the item.
class timer_driver extends uvm_driver #(timer_item);
  `uvm_component_utils(timer_driver)

  virtual timer_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual timer_if)::get(this, "", "vif", vif))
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

  virtual task drive(timer_item item);
    vif.valid <= 1;
    vif.write <= item.write;
    vif.addr  <= item.addr;
    vif.wdata <= item.data;
    @(posedge vif.clk);                         // the chip does it on this edge
    if (!item.write) item.data = vif.rdata;
    vif.valid <= 0;
  endtask
endclass
