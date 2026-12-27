module sub (input clk, input [3:0] d, output reg [3:0] q, output [3:0] inv); always @(posedge clk) q <= d; assign inv = ~q; endmodule
module cnt #(parameter W = 4, parameter STEP = 1) (input clk, rst, output logic [W-1:0] c); always_ff @(posedge clk or posedge rst) if (rst) c <= 0; else c <= c + STEP; endmodule
module t;
  reg clk = 0, rst = 1; reg [3:0] a = 1, b = 2, d = 0; wire [3:0] q, inv, sum; reg [3:0] y; wire [5:0] c6; wire [3:0] c4; integer k; reg [7:0] mem [0:7]; event go; reg [3:0] comb;
  sub u0 (.clk(clk), .d(d), .q(q), .inv(inv)); cnt #(.W(6), .STEP(5)) u1 (clk, rst, c6); cnt u2 (.clk, .rst, .c(c4));
  assign sum = a + b; always #5 clk = ~clk;
  always_comb begin comb = 0; if (a > 3) comb = a; else comb = b; end
  always @(posedge clk) begin a <= b; b <= a; end
  always @(negedge clk) d <= d + 3;
  always @(inv) $strobe("%0t q=%h inv=%h", $time, q, inv);
  initial begin #12 rst = 0; @(posedge clk); #1 $display("%0t a=%0d b=%0d sum=%0d comb=%0d", $time, a, b, sum, comb); repeat (3) @(posedge clk); $display("%0t c6=%0d c4=%0d", $time, c6, c4); #0 $display("%0t c6=%0d", $time, c6); #1 $display("%0t c6=%0d c4=%0d", $time, c6, c4); -> go; end
  initial begin @go; $display("go %0t", $time); wait (c4 == 8); $display("eight %0t", $time);
    for (k = 0; k < 8; k = k + 1) mem[k] = k * 17; for (int i = 7; i >= 0; i -= 3) $display("m%0d=%h", i, mem[i]);
    fork begin #7 $display("f1 %0t", $time); end begin #3 $display("f2 %0t", $time); end join $display("join %0t", $time);
    fork #9 $display("late %0t", $time); #2 $display("early %0t", $time); join_any $display("any %0t", $time); disable fork;
    begin : blk forever begin @(posedge clk); if (c4 == 14) disable blk; end end $display("left %0t c4=%0d", $time, c4);
    casez (c4) 4'b1?1?: $display("A"); 4'b111?: $display("B"); default: $display("C"); endcase case (c4) 13, 14, 15: $display("late count"); default: $display("other"); endcase
    a = #4 7; $display("%0t a=%0d", $time, a); y <= #3 9; $strobe("strobe %0t y=%0d", $time, y); #3; $display("%0t y=%b", $time, y); #1 $display("%0t y=%0d", $time, y); $finish; end
endmodule
