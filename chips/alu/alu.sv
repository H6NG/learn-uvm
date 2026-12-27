// A small calculator chip.
// It takes a command on any clock edge where valid and ready are both 1.
// done pulses for one cycle when result is good: 1 cycle later for most operations, 3 cycles later for MUL.
module alu
  import alu_types::*;
(
  input  logic        clk, rst,
  input  logic        valid,
  output logic        ready,
  input  alu_op_e     op,
  input  logic [7:0]  a, b,
  output logic        done,
  output logic [15:0] result
);
  logic [1:0]  busy;       // cycles left in a multiplication
  logic [15:0] product, answer;
  logic        after_mul;  // was the previous command a MUL?
  logic [4:0]  adds;       // ADDs in a row

  assign ready = (busy == 0) && !rst;

  always_comb begin
    answer = 0;
    case (op)
      ADD: answer = a + b;
      SUB: answer = a - b;
      SHL: answer = a << b[2:0];
      XOR: answer = a ^ b;
      default: answer = 0;
    endcase
`ifdef BUG_LOST_CARRY
    if (op == ADD) answer[8] = 0;
`endif
`ifdef BUG_TWINS
    if (op == SUB && a == b) answer = 1;
`endif
`ifdef BUG_LEFTOVERS
    if (op == SHL && after_mul) answer = answer | 16'h0001;
`endif
`ifdef BUG_TIRED
    if (op == ADD && adds >= 16) answer = answer - 1;
`endif
  end

  always_ff @(posedge clk) begin
    done <= 0;
    if (rst) begin
      busy <= 0; result <= 0; product <= 0; after_mul <= 0; adds <= 0;
    end else if (busy != 0) begin
      busy <= busy - 1;
      if (busy == 1) begin
        done <= 1;
        result <= product;
      end
    end else if (valid) begin
      after_mul <= (op == MUL);
      if (op != ADD) adds <= 0;
      else if (adds < 16) adds <= adds + 1;
      if (op == MUL) begin
        busy <= 2;
        product <= a * b;
`ifdef BUG_FAR_CORNER
        if (a == 8'hFF && b == 8'hFF) product <= 0;
`endif
      end else begin
        done <= 1;
        result <= answer;
      end
    end
  end
endmodule
