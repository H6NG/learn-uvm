// Keeps track of what the chip has been asked to do. It never judges an answer.
class mixer_coverage extends uvm_subscriber #(mixer_item);
  `uvm_component_utils(mixer_coverage)

  covergroup cg with function sample(mixer_item t);
    mode_cp: coverpoint t.mode;
    gain_cp: coverpoint t.gain;
    result_cp: coverpoint t.result {
      bins lowest  = {-128};
      bins middle  = {[-127:126]};
      bins highest = {127};
    }
    //[[
    //| // the cross of mode and gain is missing here
    //|
    //| mode_result: cross mode_cp, result_cp;
    mode_gain: cross mode_cp, gain_cp;

    // MUTE always gives 0, so it can't reach either end.
    mode_result: cross mode_cp, result_cp {
      ignore_bins mute_ends = binsof(mode_cp) intersect {MUTE} && binsof(result_cp) intersect {-128, 127};
    }
    //]]
  endgroup

  function new(string name, uvm_component parent);
    super.new(name, parent);
    cg = new();
  endfunction

  virtual function void write(mixer_item t);
    cg.sample(t);
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("COVER", $sformatf("Coverage: %0.1f%%", cg.get_coverage()), UVM_LOW)
  endfunction
endclass
