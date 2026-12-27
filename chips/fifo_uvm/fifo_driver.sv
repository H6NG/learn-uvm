// Plays one item per clock cycle.
class fifo_driver extends uvm_driver #(fifo_item);
  `uvm_component_utils(fifo_driver)

  virtual fifo_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual fifo_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The driver has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    @(vif.drv_cb);
    vif.drv_cb.rst <= 0;       // the chip has seen one clock edge in reset, which is enough
    forever begin
      seq_item_port.get_next_item(req);
      drive(req);
      seq_item_port.item_done();
    end
  endtask

  virtual task drive(fifo_item item);
    vif.drv_cb.rst  <= item.rst;
    vif.drv_cb.push <= item.push;
    vif.drv_cb.pop  <= item.pop;
    vif.drv_cb.din  <= item.din;
    @(vif.drv_cb);             // the chip acts on it at this clock edge
    vif.drv_cb.rst  <= 0;      // and nothing happens until the next item
    vif.drv_cb.push <= 0;
    vif.drv_cb.pop  <= 0;
  endtask
endclass
