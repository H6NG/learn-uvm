// One command for the mixer: two samples, what to do with them, and how loud.
class mixer_item extends uvm_sequence_item;
  `uvm_object_utils(mixer_item)

  rand mix_mode_e       mode;
  rand bit signed [7:0] a, b;
  rand bit [2:0]        gain;
  bit signed [7:0]      result;   // filled in by the monitor

  function new(string name = "mixer_item");
    super.new(name);
  endfunction

  virtual function string convert2string();
    return $sformatf("%s %0d, %0d, gain %0d", mode.name(), a, b, gain);
  endfunction
endclass
