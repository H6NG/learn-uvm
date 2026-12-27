// Watches one port, input or output, and reports every packet that passes.
class switch_monitor extends uvm_monitor;
  `uvm_component_utils(switch_monitor)

  virtual port_if vif;
  uvm_analysis_port #(packet) ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    ap = new("ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual port_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The monitor has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    int waited = 0;
    forever begin
      @(posedge vif.clk);
      if (vif.valid && vif.ready) begin
        packet p = packet::type_id::create("p");
        p.src    = vif.src;
        p.dst    = vif.dst;
        p.data   = vif.data;
        p.waited = waited;
        ap.write(p);
        waited = 0;
      end else if (vif.valid) waited++;
    end
  endtask
endclass
