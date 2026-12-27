// Works out the right answer on its own and compares it with the chip's.
class mixer_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(mixer_scoreboard)

  uvm_analysis_imp #(mixer_item, mixer_scoreboard) imp;
  int checked;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    imp = new("imp", this);
  endfunction

  virtual function void write(mixer_item t);
    int expected;
    case (t.mode)
      MIX:    expected = t.a + t.b;
      MAX:    expected = (t.a > t.b) ? t.a : t.b;
      MUTE:   expected = 0;
      INVERT: expected = -t.a;
    endcase
    expected = expected * int'(t.gain);
    if (expected > 127)  expected = 127;
    if (expected < -128) expected = -128;
    checked++;
    if (t.result != expected)
      `uvm_error("WRONG", $sformatf("%s gave %0d, expected %0d", t.convert2string(), t.result, expected))
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SCORE", $sformatf("%0d results checked", checked), UVM_LOW)
  endfunction
endclass
