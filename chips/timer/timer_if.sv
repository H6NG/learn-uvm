// All the wires between the testbench and the timer.
interface timer_if (input logic clk);
  logic        rst;
  logic        valid, write;
  logic [7:0]  addr;
  logic [31:0] wdata, rdata;
  logic        irq;
endinterface
