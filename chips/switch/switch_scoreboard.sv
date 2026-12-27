// Checks what the switch promises: every packet comes out once, at the right output, with the same data,
// packets from one input to one output stay in order, and nobody waits too long.
`uvm_analysis_imp_decl(_in)
`uvm_analysis_imp_decl(_out)

class switch_scoreboard extends uvm_scoreboard;
  `uvm_component_utils(switch_scoreboard)

  uvm_analysis_imp_in  #(packet, switch_scoreboard) in_imp;
  uvm_analysis_imp_out #(packet, switch_scoreboard) out_imp;

  packet expected [2][2][$];   // expected[src][dst]: packets inside the switch, oldest first
  int    moves;                // packets in plus packets out. It stands still when the switch is quiet
  int    max_wait = 16;        // the longest fair wait at an input, in clock cycles

  function new(string name, uvm_component parent);
    super.new(name, parent);
    in_imp  = new("in_imp", this);
    out_imp = new("out_imp", this);
  endfunction

  // A packet went into the switch.
  virtual function void write_in(packet t);
    moves++;
    expected[t.src][t.dst].push_back(t);
    if (t.waited > max_wait)
      `uvm_error("WRONG", $sformatf("%s waited %0d cycles to get in", t.convert2string(), t.waited))
  endfunction

  // A packet came out. Only its own input and output decide where it should have been in line.
  virtual function void write_out(packet t);
    int at[$] = expected[t.src][t.dst].find_first_index(x) with (x.data == t.data);
    moves++;
    if (at.size() == 0) begin
      `uvm_error("WRONG", $sformatf("%s came out, but no such packet is inside", t.convert2string()))
      return;
    end
    if (at[0] > 0)
      `uvm_error("WRONG", $sformatf("%s came out before %s", t.convert2string(), expected[t.src][t.dst][0].convert2string()))
    expected[t.src][t.dst].delete(at[0]);
  endfunction

  // Whatever is still in the lists now went in and never came out.
  virtual function void check_phase(uvm_phase phase);
    foreach (expected[src, dst])
      if (expected[src][dst].size() > 0)
        `uvm_error("WRONG", $sformatf("%0d packets from in%0d to out%0d never came out. The first is %s",
          expected[src][dst].size(), src, dst, expected[src][dst][0].convert2string()))
  endfunction

  virtual function void report_phase(uvm_phase phase);
    `uvm_info("SCORE", $sformatf("%0d packets went in or came out", moves), UVM_LOW)
  endfunction
endclass
