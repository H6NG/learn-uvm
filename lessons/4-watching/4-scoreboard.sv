// Judges the chip. Every UVM_ERROR from here means: don't ship it.
class fifo_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(fifo_scoreboard)

  uvm_analysis_imp #(fifo_item, fifo_scoreboard) imp;
  bit [7:0] expected[$];       // the reference model: what should be inside, oldest first
  int       checked;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    imp = new("imp", this);
  endfunction

  virtual function void write(fifo_item t);
    //[[
    //| bit can_push = t.push && expected.size() < 4;
    //| bit can_pop  = t.pop && expected.size() > 0;
    //| if (can_pop) begin
    //|   bit [7:0] oldest = expected.pop_front();
    //|   checked++;
    //|   if (t.dout !== oldest)
    //|     `uvm_error("WRONG", $sformatf("pop gave %0d, expected %0d", t.dout, oldest))
    //| end
    //| if (can_push) expected.push_back(t.din);
    if (t.rst) begin           // the pins mean nothing before the first reset
      expected.delete();
      return;
    end
    compare_pins(t);
    update_model(t);
    //]]
  endfunction
  //[[

  // The pins show the FIFO as it was before this push or pop, and so does the model.
  virtual function void compare_pins(fifo_item t);
    int n = expected.size();
    checked++;
    if (n > 0 && t.dout !== expected[0])
      `uvm_error("DOUT", $sformatf("dout is %0d, expected %0d", t.dout, expected[0]))
    if (t.count !== n)
      `uvm_error("COUNT", $sformatf("count is %0d, expected %0d", t.count, n))
    if (t.full !== (n == 4))
      `uvm_error("FULL", $sformatf("full is %0b with %0d values inside", t.full, n))
    if (t.empty !== (n == 0))
      `uvm_error("EMPTY", $sformatf("empty is %0b with %0d values inside", t.empty, n))
  endfunction

  // Decide both before changing anything: the chip looks at push and pop at the same moment.
  virtual function void update_model(fifo_item t);
    bit can_push = t.push && expected.size() < 4;
    bit can_pop  = t.pop && expected.size() > 0;
    if (can_pop)  void'(expected.pop_front());
    if (can_push) expected.push_back(t.din);
  endfunction
  //]]

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SCORE", $sformatf("%0d items checked", checked), UVM_LOW)
  endfunction
endclass
