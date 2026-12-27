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

`ifdef CHIP_LEVEL
  // On the full chip, another block fills the first FIFO. The testbench only watches.
  initial begin
    @(posedge clk);
    a.rst <= #1 0;
    for (int i = 1; i <= 3; i++) begin
      @(posedge clk);
      a.push <= #1 1;
      a.din  <= #1 i;
    end
    @(posedge clk);
    a.push <= #1 0;
    a.pop  <= #1 1;
    repeat (3) @(posedge clk);
    a.pop  <= #1 0;
  end
`endif

  initial begin
    uvm_config_db #(virtual fifo_if)::set(null, "uvm_test_top.env.in_agent*",  "vif", a);
    uvm_config_db #(virtual fifo_if)::set(null, "uvm_test_top.env.out_agent*", "vif", b);
    run_test("fifo_test");
  end
endmodule
