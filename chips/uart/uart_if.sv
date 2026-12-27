// All the wires between the testbench and the chip, in one bundle.
// The three inputs that have a value here start at rest: no parity, no byte offered, a quiet rx line.
interface uart_if (input logic clk);
  import uart_types::*;
  logic       rst;
  parity_e    parity = NONE;

  // Sending: a byte goes in, a frame comes out on tx
  logic       tx_valid = 0;
  logic       tx_ready;
  logic [7:0] tx_data;
  logic       tx;

  // Receiving: a frame comes in on rx, a byte goes out
  logic       rx = 1;
  logic       rx_valid;
  logic [7:0] rx_data;
  logic       parity_error, frame_error;
endinterface
