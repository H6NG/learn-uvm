// The wires of one port. All four ports of the switch look the same.
interface port_if (input logic clk);
  logic       rst;
  logic       valid, ready;
  logic       src;    // the input this packet came in on
  logic       dst;    // the output it goes to
  logic [7:0] data;
endinterface
