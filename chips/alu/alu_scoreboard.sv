// Works out the right answer on its own and compares it with the chip's.
class alu_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(alu_scoreboard)

  uvm_analysis_imp #(alu_item, alu_scoreboard) imp;
  int checked;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    imp = new("imp", this);
  endfunction

  virtual function void write(alu_item t);
    bit [15:0] expected;
    case (t.op)
      ADD: expected = t.a + t.b;
      SUB: expected = t.a - t.b;
      MUL: expected = t.a * t.b;
      SHL: expected = t.a << t.b[2:0];
      XOR: expected = t.a ^ t.b;
    endcase
    checked++;
    if (t.result != expected)
      `uvm_error("WRONG", $sformatf("%s gave %0d, expected %0d", t.convert2string(), t.result, expected))
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SCORE", $sformatf("%0d results checked", checked), UVM_LOW)
  endfunction
endclass
