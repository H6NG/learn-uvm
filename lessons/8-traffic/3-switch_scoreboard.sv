// Compares what comes out of the switch with what went in.
`uvm_analysis_imp_decl(_in)
`uvm_analysis_imp_decl(_out)

class switch_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(switch_scoreboard)

  uvm_analysis_imp_in  #(packet, switch_scoreboard) in_imp;
  uvm_analysis_imp_out #(packet, switch_scoreboard) out_imp;

  //[[
  //| packet expected[$];     // packets inside the switch, oldest first
  packet expected[2][2][$];   // expected[src][dst]: packets inside the switch, oldest first
  //]]
  int moves;                  // packets in plus packets out. The test looks at it

  function new(string name, uvm_component parent);
    super.new(name, parent);
    in_imp  = new("in_imp", this);
    out_imp = new("out_imp", this);
  endfunction

  // A packet went into the switch.
  virtual function void write_in(packet t);
    moves++;
    //[[
    //| expected.push_back(t);
    expected[t.src][t.dst].push_back(t);
    //]]
  endfunction

  // A packet came out of the switch.
  virtual function void write_out(packet t);
    packet want;
    moves++;
    //[[
    //| if (expected.size() == 0) begin
    if (expected[t.src][t.dst].size() == 0) begin
    //]]
      `uvm_error("WRONG", $sformatf("%s came out, but nothing is expected", t.convert2string()))
      return;
    end
    //[[
    //| want = expected.pop_front();
    want = expected[t.src][t.dst].pop_front();
    //]]
    if (t.data != want.data)
      `uvm_error("WRONG", $sformatf("%s came out, expected %s", t.convert2string(), want.convert2string()))
  endfunction

  // Whatever is still in the list went in and never came out.
  virtual function void check_phase(uvm_phase phase);
    //[[
    //| if (expected.size() > 0)
    //|   `uvm_error("LOST", $sformatf("%0d packets never came out", expected.size()))
    foreach (expected[src, dst])
      if (expected[src][dst].size() > 0)
        `uvm_error("LOST", $sformatf("%0d packets from in%0d to out%0d never came out", expected[src][dst].size(), src, dst))
    //]]
  endfunction
endclass
