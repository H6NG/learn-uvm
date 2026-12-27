// Two FIFOs in a row. We fill and pop the first one. The chip itself moves what comes out into the second.
module top;
  import uvm_pkg::*;
  import fifo_pkg::*;

  logic clk = 0;
  always #5 clk = ~clk;

  fifo_if a (clk);           // the first FIFO's wires
  fifo_if b (clk);           // the second FIFO's wires
  fifo first (
    .clk(clk), .rst(a.rst), .push(a.push), .pop(a.pop), .din(a.din),
    .dout(a.dout), .full(a.full), .empty(a.empty), .count(a.count)
  );
  fifo second (
    .clk(clk), .rst(b.rst), .push(b.push), .pop(b.pop), .din(b.din),
    .dout(b.dout), .full(b.full), .empty(b.empty), .count(b.count)
  );

  // The chip's own logic drives every input of the second FIFO.
  always @(*) begin
    b.rst  = a.rst;
    b.push = a.pop && !a.empty;
    b.din  = a.dout;
    b.pop  = !b.empty;       // a reader takes each value as soon as it can
  end

  initial begin
    //[[
    //| uvm_config_db #(virtual fifo_if)::set(null, "*", "vif", a);
    //| uvm_config_db #(virtual fifo_if)::set(null, "*", "vif", b);
    //| uvm_config_db #(bit)::set(null, "env.in_score", "check_flags", 1);
    uvm_config_db #(virtual fifo_if)::set(null, "uvm_test_top.env.in_agent*",  "vif", a);
    uvm_config_db #(virtual fifo_if)::set(null, "uvm_test_top.env.out_agent*", "vif", b);
    uvm_config_db #(bit)::set(null, "uvm_test_top.env.*_score", "check_flags", 1);
    //]]
    run_test("fifo_test");
  end
endmodule
