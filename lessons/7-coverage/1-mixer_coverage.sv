// Keeps track of what the chip has been asked to do. It never judges an answer.
class mixer_coverage extends uvm_subscriber #(mixer_item);
  `uvm_component_utils(mixer_coverage)

  covergroup cg with function sample(mixer_item t);
    gain_cp: coverpoint t.gain;
    //[[
    //| // two more questions are missing here: the mode, and the sign of a
    mode_cp: coverpoint t.mode;
    a_cp:    coverpoint t.a {
      bins negative     = {[-128:-1]};
      bins not_negative = {[0:127]};
    }
    //]]
  endgroup

  function new(string name, uvm_component parent);
    super.new(name, parent);
    cg = new();
  endfunction

  // The monitor calls this for every command that the chip has answered.
  virtual function void write(mixer_item t);
    //[[
    //| // one line is missing here
    cg.sample(t);
    //]]
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("COVER", $sformatf("Coverage: %0.1f%%", cg.get_coverage()), UVM_LOW)
  endfunction
endclass
