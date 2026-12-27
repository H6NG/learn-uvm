// All the wires between the testbench and the chip, in one bundle.
interface mixer_if (input logic clk);
  import mixer_types::*;
  logic              rst;
  logic              valid;
  mix_mode_e         mode;
  logic signed [7:0] a, b;
  logic        [2:0] gain;
  logic              done;
  logic signed [7:0] result;
endinterface
