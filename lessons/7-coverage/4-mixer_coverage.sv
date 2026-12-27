// Keeps track of what the chip has been asked to do. It never judges an answer.
// You can add questions of your own.
class mixer_coverage extends uvm_subscriber #(mixer_item);
  `uvm_component_utils(mixer_coverage)

  covergroup cg with function sample(mixer_item t);
    mode_cp: coverpoint t.mode;
    gain_cp: coverpoint t.gain;
    a_cp: coverpoint t.a {
      bins lowest   = {-128};
      bins negative = {[-127:-1]};
      bins zero     = {0};
      bins positive = {[1:126]};
      bins highest  = {127};
    }
    result_cp: coverpoint t.result {
      bins lowest  = {-128};
      bins middle  = {[-127:126]};
      bins highest = {127};
    }

    mode_gain: cross mode_cp, gain_cp;
    // Gain 0 makes everything silent, so it proves nothing about a.
    mode_a: cross mode_cp, a_cp iff (t.gain != 0);
    // MUTE is always 0, so it can't reach either end.
    mode_result: cross mode_cp, result_cp {
      ignore_bins mute_ends = binsof(mode_cp) intersect {MUTE} && binsof(result_cp) intersect {-128, 127};
    }
  endgroup

  // Which mode came right after which.
  covergroup order_cg with function sample(mix_mode_e earlier, mix_mode_e later);
    earlier_cp: coverpoint earlier;
    later_cp:   coverpoint later;
    order: cross earlier_cp, later_cp;
  endgroup
//[[

  // The line of the spec that nobody had asked about: the first sound after a long silence.
  covergroup wake_cg with function sample(int silent_before);
    silent_cp: coverpoint silent_before {
      bins awake  = {[0:19]};
      bins asleep = {[20:$]};
    }
  endgroup
  int silent;   // silent results in a row
//]]

  mixer_item last;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    cg = new();
    order_cg = new();
//[[
    wake_cg = new();
//]]
  endfunction

  virtual function void write(mixer_item t);
    cg.sample(t);
    if (last != null) order_cg.sample(last.mode, t.mode);
    last = t;
//[[
    if (t.result != 0) wake_cg.sample(silent);
    silent = (t.result == 0) ? silent + 1 : 0;
//]]
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("COVER", $sformatf("Coverage: %0.1f%% of the commands, %0.1f%% of the order", cg.get_coverage(), order_cg.get_coverage()), UVM_LOW)
  endfunction
endclass
