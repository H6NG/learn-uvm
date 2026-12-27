// Reports every access on the bus, no matter who made it.
class timer_monitor extends uvm_monitor;
  `uvm_component_utils(timer_monitor)

  virtual timer_if vif;
  uvm_analysis_port #(timer_item) ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    ap = new("ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual timer_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The monitor has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    timer_item seen;
    forever begin
      @(posedge vif.clk);
      if (!vif.rst && vif.valid) begin
        seen = timer_item::type_id::create("seen");
        seen.write = vif.write;
        seen.addr  = vif.addr;
        seen.data  = vif.write ? vif.wdata : vif.rdata;
        ap.write(seen);
      end
    end
  endtask
endclass
