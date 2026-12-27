// All the wires between the testbench and the chip, in one bundle.
interface alu_if (input logic clk);
  import alu_types::*;
  logic        rst;
  logic        valid, ready;
  alu_op_e     op;
  logic [7:0]  a, b;
  logic        done;
  logic [15:0] result;
endinterface
