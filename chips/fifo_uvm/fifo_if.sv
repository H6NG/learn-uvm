// All the wires between the testbench and the chip, in one bundle.
`ifndef DRIVE_DELAY
  `define DRIVE_DELAY 2
`endif
interface fifo_if (input logic clk);
  logic       rst = 1;               // the chip starts in reset
  logic       push = 0, pop = 0;
  logic [7:0] din = 0, dout;
  logic       full, empty;
  logic [2:0] count;

  // For the driver. New values appear a little after the clock edge, as they do on a real chip.
  clocking drv_cb @(posedge clk);
    default output #`DRIVE_DELAY;
    output rst, push, pop, din;
  endclocking

  // For the monitor. Every value is the one from right before the clock edge, which is what the chip saw.
  clocking mon_cb @(posedge clk);
    default input #1step;
    input rst, push, pop, din, dout, full, empty, count;
  endclocking
endinterface
