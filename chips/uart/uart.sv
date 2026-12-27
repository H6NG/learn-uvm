// A UART: bytes on one side, one wire in each direction on the other.
// A frame is a start bit (0), 8 data bits with the lowest first, a parity bit if parity is on, and a stop bit (1).
// Every bit lasts 4 clocks. The two directions work at the same time.
module uart
  import uart_types::*;
(
  input  logic       clk, rst,
  input  parity_e    parity,
  input  logic       tx_valid,
  output logic       tx_ready,
  input  logic [7:0] tx_data,
  output logic       tx,
  input  logic       rx,
  output logic       rx_valid,
  output logic [7:0] rx_data,
  output logic       parity_error, frame_error
);
  // ---- sending
  logic [7:0]  waiting;      // the next byte, while the one before it is on its way
  logic        full;         // is there a waiting byte?
  logic [10:0] tx_frame;     // the bits still to send, the next one on the right
  logic [3:0]  tx_left;      // how many bits are left, 0 when idle
  logic [1:0]  tx_tick;      // which of the 4 clocks of a bit
  logic        tx_bit_ends;
  logic        load;         // the waiting byte becomes a frame now
  logic [7:0]  tx_ordered;
  logic        tx_ones;      // 1 if the byte has an odd number of ones

  assign tx   = tx_frame[0];
  assign load = full && (tx_left == 0 || (tx_left == 1 && tx_bit_ends));

`ifdef BUG_HASTY_READY
  assign tx_ready = (!full || tx_left == 1) && !rst;
`else
  assign tx_ready = !full && !rst;
`endif
`ifdef BUG_SHORT_STOP
  assign tx_bit_ends = (tx_tick == 3) || (tx_left == 1 && full && tx_tick == 2);
`else
  assign tx_bit_ends = (tx_tick == 3);
`endif
`ifdef BUG_BACKWARDS
  assign tx_ordered = {waiting[0], waiting[1], waiting[2], waiting[3], waiting[4], waiting[5], waiting[6], waiting[7]};
`else
  assign tx_ordered = waiting;
`endif
`ifdef BUG_SEVEN_BITS
  assign tx_ones = ^waiting[6:0];
`else
  assign tx_ones = ^waiting;
`endif

  always_ff @(posedge clk) begin
    if (rst) begin
      full <= 0; waiting <= 0; tx_frame <= '1; tx_left <= 0; tx_tick <= 0;
    end else begin
      tx_tick <= tx_tick + 1;
      if (load) begin
        tx_frame <= {1'b1, (parity == NONE) ? 1'b1 : (parity == ODD) ? !tx_ones : tx_ones, tx_ordered, 1'b0};
        tx_left  <= (parity == NONE) ? 10 : 11;
        tx_tick  <= 0;
        full     <= 0;
      end else if (tx_left != 0 && tx_bit_ends) begin
        tx_frame <= {1'b1, tx_frame[10:1]};
        tx_left  <= tx_left - 1;
        tx_tick  <= 0;
      end
      if (tx_valid && tx_ready) begin
        waiting <= tx_data;
        full    <= 1;
      end
    end
  end

  // ---- receiving
  typedef enum logic [2:0] { IDLE, START, DATA, PARITY, STOP, RECOVER } state_e;
`ifdef BUG_LATE_SAMPLE
  localparam logic [1:0] MIDDLE = 3;
`else
  localparam logic [1:0] MIDDLE = 2;
`endif
  state_e     state;
  logic       rx_first, rx_now;  // two flip-flops, because rx can change at any time
  logic [1:0] rx_tick;
  logic [2:0] rx_count;
  logic [7:0] rx_bits;
  logic       rx_ones;           // 1 after an odd number of ones
  logic       rx_bad_parity;
  logic       start_ok, stop_ok;

`ifdef BUG_FALSE_START
  assign start_ok = 1;
`else
  assign start_ok = !rx_now;
`endif
`ifdef BUG_BLIND_STOP
  assign stop_ok = 1;
`else
  assign stop_ok = rx_now;
`endif

  always_ff @(posedge clk) begin
    rx_first <= rx;
    rx_now   <= rx_first;
    rx_valid <= 0;
    rx_tick  <= rx_tick + 1;
    if (rst) begin
      rx_first <= 1; rx_now <= 1; state <= IDLE; rx_tick <= 0; rx_count <= 0; rx_bits <= 0; rx_ones <= 0;
      rx_bad_parity <= 0; rx_data <= 0; parity_error <= 0; frame_error <= 0;
    end else if (state == IDLE) begin
      if (rx_now == 0) begin
        state   <= START;
        rx_tick <= 1;
      end
    end else if (state == RECOVER) begin
      if (rx_now == 1) state <= IDLE;
    end else if (rx_tick == MIDDLE) begin
      case (state)
        START: begin
          state         <= start_ok ? DATA : IDLE;
          rx_count      <= 0;
          rx_ones       <= 0;
          rx_bad_parity <= 0;
        end
        DATA: begin
          rx_bits  <= {rx_now, rx_bits[7:1]};
          rx_ones  <= rx_ones ^ rx_now;
          rx_count <= rx_count + 1;
          if (rx_count == 7) state <= (parity == NONE) ? STOP : PARITY;
        end
        PARITY: begin
          rx_bad_parity <= rx_now ^ rx_ones ^ (parity == ODD);
          state         <= STOP;
        end
        STOP: begin
          rx_valid     <= 1;
          rx_data      <= rx_bits;
          parity_error <= rx_bad_parity;
          frame_error  <= !stop_ok;
          state        <= stop_ok ? IDLE : RECOVER;
        end
        default: state <= IDLE;
      endcase
    end
`ifdef BUG_CROSSTALK
    if (load) rx_ones <= 0;
`endif
  end
endmodule
