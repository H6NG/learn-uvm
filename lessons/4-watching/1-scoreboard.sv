// Compares every popped value with the oldest pushed one. Enough for 3 pushes and 3 pops, no more:
// it doesn't know what a full FIFO does. You write a better one in the next lesson.
class fifo_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(fifo_scoreboard)

  uvm_analysis_imp #(fifo_item, fifo_scoreboard) imp;
  bit [7:0] expected[$];       // what should be inside, oldest first

  function new(string name, uvm_component parent);
    super.new(name, parent);
    imp = new("imp", this);
  endfunction

  virtual function void write(fifo_item t);
    if (t.pop && expected.size() > 0) begin
      bit [7:0] oldest = expected.pop_front();
      if (t.dout === oldest) `uvm_info("SCORE", $sformatf("pop gave %0d, as expected", t.dout), UVM_LOW)
      else `uvm_error("WRONG", $sformatf("pop gave %0d, expected %0d", t.dout, oldest))
    end
    if (t.push) expected.push_back(t.din);
  endfunction
endclass
