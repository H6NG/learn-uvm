// The ALU chip with every bug switch, driven by a fixed pseudo-random pattern.
module t; import alu_types::*;
  logic clk = 0, rst = 1, valid = 0, ready, done; alu_op_e op = ADD; logic [7:0] a = 0, b = 0; logic [15:0] result; logic [31:0] r = 32'h1;
  alu dut (.*); always #5 clk = ~clk;
  always @(posedge clk) if (done) $display("%0t %h", $time, result);
  initial begin @(negedge clk); @(negedge clk) rst = 0;
    for (int i = 0; i < 400; i++) begin @(negedge clk); r = {r[30:0], r[31] ^ r[21] ^ r[1] ^ r[0]}; r = r * 32'd1664525 + 32'd1013904223; valid = r[30] | r[29];
      if (i > 300) op = ADD; else case (r[18:16]) 0, 5: op = ADD; 1, 6: op = SUB; 2: op = MUL; 3, 7: op = SHL; default: op = XOR; endcase
      a = (r[15:14] == 0) ? 8'hFF : r[13:6]; b = (r[15:14] == 0) ? 8'hFF : (r[22:20] == 0) ? a : r[28:21]; end
    $finish; end
endmodule
