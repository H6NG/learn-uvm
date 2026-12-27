// Watches the wires and never touches them. Tells everyone what the chip took and what it answered.
class mixer_monitor extends uvm_monitor;
  `uvm_component_utils(mixer_monitor)

  virtual mixer_if vif;
  uvm_analysis_port #(mixer_item) ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    ap = new("ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual mixer_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The monitor has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    mixer_item seen;
    forever begin
      @(posedge vif.clk);
      if (vif.done && seen != null) begin
        seen.result = vif.result;
        ap.write(seen);
        seen = null;
      end
      if (vif.valid && !vif.rst) begin
        seen = mixer_item::type_id::create("seen");
        seen.mode = vif.mode;
        seen.a    = vif.a;
        seen.b    = vif.b;
        seen.gain = vif.gain;
      end
    end
  endtask
endclass
