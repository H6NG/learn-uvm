// Works out which value should come out of the FIFO, and compares it with what did.
class fifo_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(fifo_scoreboard)

  uvm_analysis_imp #(fifo_item, fifo_scoreboard) imp;
  bit [7:0] expected[$];       // the reference model: what should be inside, oldest first
  int       checked;           // how many pops were compared

  function new(string name, uvm_component parent);
    super.new(name, parent);
    imp = new("imp", this);
  endfunction

  // Called once for every item the monitor sends.
  virtual function void write(fifo_item t);
    //[[
    //| // t.push, t.din:  was there a push, and with which value?
    //| // t.pop, t.dout:  was there a pop, and which value did the chip show?
    //|
    // Decide both before changing the queue: the chip looks at push and pop at the same moment.
    bit can_push = t.push && expected.size() < 4;
    bit can_pop  = t.pop && expected.size() > 0;
    if (can_pop) begin
      bit [7:0] oldest = expected.pop_front();
      checked++;
      if (t.dout !== oldest)
        `uvm_error("WRONG", $sformatf("pop gave %0d, expected %0d", t.dout, oldest))
    end
    if (can_push) expected.push_back(t.din);
    //]]
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SCORE", $sformatf("%0d pops checked", checked), UVM_LOW)
  endfunction
endclass
