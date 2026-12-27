// Watches the wires and never touches them. Tells everyone what happened at each clock edge.
class fifo_monitor extends uvm_monitor;
  `uvm_component_utils(fifo_monitor)

  virtual fifo_if vif;
  uvm_analysis_port #(fifo_item) ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    ap = new("ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual fifo_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The monitor has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    fifo_item seen;
    forever begin
      //[[
      //| @(posedge vif.clk);
      //| #1;                          // let the chip react first
      //| if (vif.rst || vif.push || vif.pop) begin
      //|   seen = fifo_item::type_id::create("seen");
      //|   seen.rst   = vif.rst;
      //|   seen.push  = vif.push;
      //|   seen.pop   = vif.pop;
      //|   seen.din   = vif.din;
      //|   seen.dout  = vif.dout;
      //|   seen.full  = vif.full;
      //|   seen.empty = vif.empty;
      //|   seen.count = vif.count;
      @(vif.mon_cb);
      if (vif.mon_cb.rst || vif.mon_cb.push || vif.mon_cb.pop) begin
        seen = fifo_item::type_id::create("seen");
        seen.rst   = vif.mon_cb.rst;
        seen.push  = vif.mon_cb.push;
        seen.pop   = vif.mon_cb.pop;
        seen.din   = vif.mon_cb.din;
        seen.dout  = vif.mon_cb.dout;
        seen.full  = vif.mon_cb.full;
        seen.empty = vif.mon_cb.empty;
        seen.count = vif.mon_cb.count;
      //]]
        ap.write(seen);
      end
    end
  endtask
endclass
