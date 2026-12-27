// Keeps the pushed items, and compares every popped value with the oldest one.
class fifo_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(fifo_scoreboard)

  uvm_analysis_imp #(fifo_item, fifo_scoreboard) imp;
  fifo_item waiting[$];        // the items that should be inside, oldest first

  function new(string name, uvm_component parent);
    super.new(name, parent);
    imp = new("imp", this);
  endfunction

  virtual function void write(fifo_item t);
    bit can_push = t.push && waiting.size() < 4;
    bit can_pop  = t.pop && waiting.size() > 0;
    if (can_pop) begin
      fifo_item oldest = waiting.pop_front();
      if (t.dout === oldest.din) `uvm_info("SCORE", $sformatf("pop gave %0d, as expected", t.dout), UVM_LOW)
      else `uvm_error("WRONG", $sformatf("pop gave %0d, expected %0d", t.dout, oldest.din))
    end
    if (can_push) waiting.push_back(t);
  endfunction
endclass
