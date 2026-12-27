// Keeps track of which gains were tried in which modes.
class mixer_coverage extends uvm_component;
  `uvm_component_utils(mixer_coverage)

  virtual mixer_if vif;

  covergroup cg;
    mode_cp: coverpoint vif.mode;
    gain_cp: coverpoint vif.gain;
    mode_gain: cross mode_cp, gain_cp;
  endgroup

  function new(string name, uvm_component parent);
    super.new(name, parent);
    cg = new();
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual mixer_if)::get(this, "", "vif", vif))
      `uvm_fatal("NOVIF", "The coverage has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    forever begin
      @(posedge vif.clk);
      //[[
      //| cg.sample();
      if (vif.valid && !vif.rst)
        cg.sample();           // only when the chip takes a command
      //]]
    end
  endtask

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("COVER", $sformatf("Coverage: %0.1f%%", cg.get_coverage()), UVM_LOW)
  endfunction
endclass
