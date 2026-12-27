// Puts packets on the wires of one input port.
class switch_driver extends uvm_driver #(packet);
  `uvm_component_utils(switch_driver)

  virtual port_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual port_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The driver has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    vif.valid <= 0;
    @(negedge vif.rst);
    forever begin
      seq_item_port.get_next_item(req);
      vif.valid <= 1;
      vif.dst   <= req.dst;
      vif.data  <= req.data;
      do @(posedge vif.clk); while (!vif.ready);   // wait until the switch takes it
      vif.valid <= 0;
      seq_item_port.item_done();
    end
  endtask
endclass
