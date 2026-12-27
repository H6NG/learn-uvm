// Watches the wires and never touches them. Tells everyone what it saw.
class alu_monitor extends uvm_monitor;
  `uvm_component_utils(alu_monitor)

  virtual alu_if vif;
  uvm_analysis_port #(alu_item) ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    ap = new("ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual alu_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The monitor has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    alu_item seen;
    forever begin
      @(posedge vif.clk);
      if (vif.done && seen != null) begin
        seen.result = vif.result;
        ap.write(seen);
        seen = null;
      end
      if (vif.valid && vif.ready) begin
        seen = alu_item::type_id::create("seen");
        seen.op = vif.op;
        seen.a  = vif.a;
        seen.b  = vif.b;
      end
    end
  endtask
endclass
