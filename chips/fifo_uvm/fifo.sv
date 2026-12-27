// A queue in hardware: first in, first out. It holds 4 values.
// On a clock edge it looks at rst, push and pop. Between edges, dout, full, empty and count show what is inside.
module fifo (
  input  logic       clk, rst,
  input  logic       push, pop,
  input  logic [7:0] din,
  output logic [7:0] dout,   // the oldest value inside
  output logic       full, empty,
  output logic [2:0] count
);
  logic [7:0] mem [4];
  logic [1:0] wr = 0, rd = 0;  // where to write next, where to read next
  logic [2:0] used;            // how many values are inside
  logic       do_push, do_pop;

`ifdef BUG_OVERWRITE
  assign do_push = push;
`elsif BUG_SNEAK_IN
  assign do_push = push && (used < 4 || pop);
`else
  assign do_push = push && used < 4;
`endif
  assign do_pop = pop && used > 0;

`ifdef BUG_EARLY_FULL
  assign full = (used >= 3);
`else
  assign full = (used == 4);
`endif

`ifdef BUG_LAZY_EMPTY
  always_ff @(posedge clk) empty <= rst || (used == 0);
`else
  assign empty = (used == 0);
`endif

`ifdef BUG_SHORT_COUNT
  assign count = {1'b0, used[1:0]};
`else
  assign count = used;
`endif

`ifdef BUG_SHY_DOUT
  assign dout = pop ? mem[rd] : 8'h00;
`else
  assign dout = mem[rd];
`endif

  always_ff @(posedge clk) begin
    if (rst) begin
      wr <= 0;
`ifndef BUG_HALF_RESET
      rd <= 0;
`endif
      used <= 0;
      for (int i = 0; i < 4; i++) mem[i] <= 0;
    end else begin
      if (do_push) begin
        mem[wr] <= din;
        wr <= wr + 1;
      end
`ifdef BUG_EMPTY_STEP
      if (pop) rd <= rd + 1;
`else
      if (do_pop) rd <= rd + 1;
`endif
      if (do_push && !do_pop && used < 4) used <= used + 1;
      if (do_pop && !do_push) used <= used - 1;
    end
  end
endmodule
