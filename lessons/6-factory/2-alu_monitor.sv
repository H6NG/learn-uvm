// Watches the wires and never touches them. Tells everyone what it saw.
// It also checks one rule: a command stays on the wires, unchanged, until the chip takes it.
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
    alu_item seen, waiting;
    forever begin
      @(posedge vif.clk);
      if (vif.done && seen != null) begin
        seen.result = vif.result;
        ap.write(seen);
        seen = null;
      end
      check_hold(waiting);
      waiting = null;
      if (vif.valid && vif.ready) seen = sample();
      if (vif.valid && !vif.ready) waiting = sample();
    end
  endtask

  // waiting: the command that the chip had no time for at the last clock edge, if there was one.
  virtual function void check_hold(alu_item waiting);
    if (waiting == null) return;
    if (!vif.valid || vif.op != waiting.op || vif.a != waiting.a || vif.b != waiting.b)
      `uvm_error("HOLD", $sformatf("%s was taken away before the chip was ready", waiting.convert2string()))
  endfunction

  virtual function alu_item sample();
    alu_item t = alu_item::type_id::create("t");
    t.op = vif.op;
    t.a  = vif.a;
    t.b  = vif.b;
    return t;
  endfunction
endclass
