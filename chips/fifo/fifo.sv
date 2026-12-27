// A queue in hardware: first in, first out. It holds 4 values.
module fifo (
  input  logic       clk, rst,
  input  logic       push, pop,
  input  logic [7:0] din,
  output logic [7:0] dout,   // the oldest value inside
  output logic       full, empty,
  output logic [2:0] count
);
  logic [7:0] mem [4];
  logic [1:0] wr, rd;        // where to write next, where to read next
  logic       do_push, do_pop;

`ifdef BUG_OVERWRITE
  assign do_push = push;            // forgets to look at full
`else
  assign do_push = push && !full;
`endif
  assign do_pop  = pop && !empty;
  assign full    = (count == 4);
  assign empty   = (count == 0);
  assign dout    = mem[rd];

  always_ff @(posedge clk) begin
    if (rst) begin
      wr <= 0; rd <= 0; count <= 0;
      for (int i = 0; i < 4; i++) mem[i] <= 0;
    end else begin
      if (do_push) begin
        mem[wr] <= din;
        wr <= wr + 1;
      end
      if (do_pop) rd <= rd + 1;
      if (do_push && !do_pop && !full) count <= count + 1;
      if (do_pop && !do_push) count <= count - 1;
    end
  end
endmodule
