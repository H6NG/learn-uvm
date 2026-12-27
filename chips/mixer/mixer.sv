// A small sound mixer: two samples in, one out.
// It takes a command on any clock edge where valid is 1.
// done is 1 for the next cycle, and result is good at the same time.
module mixer
  import mixer_types::*;
(
  input  logic              clk, rst,
  input  logic              valid,
  input  mix_mode_e         mode,
  input  logic signed [7:0] a, b,
  input  logic        [2:0] gain,
  output logic              done,
  output logic signed [7:0] result
);
  logic signed [8:0]  value;         // before the gain, from -256 to 254
  logic signed [11:0] loud;          // after the gain, from -1792 to 1778
  logic signed [7:0]  clipped;       // squeezed into 8 bits
  logic [4:0]         quiet;         // silent results in a row, up to 20
  logic               asleep;        // the output stage is switched off
  logic               after_invert;  // was the previous command an INVERT?

  assign asleep = (quiet == 20);

  always_comb begin
    value = 0;
    case (mode)
      MIX:    value = a + b;
`ifdef BUG_SIGN_BLIND
      MAX:    value = ($unsigned(a) > $unsigned(b)) ? a : b;
`else
      MAX:    value = (a > b) ? a : b;
`endif
      MUTE:   value = 0;
      INVERT: value = -a;
    endcase
`ifdef BUG_LOWEST_NOTE
    if (mode == INVERT && a == -128) value = -128;
`endif
`ifdef BUG_STILL_FLIPPED
    if (mode == MAX && after_invert) value = -value;
`endif

    loud = value * $signed({1'b0, gain});

    if (loud > 127)       clipped = 127;
    else if (loud < -128) clipped = -128;
    else                  clipped = loud[7:0];
`ifdef BUG_LOUD_WRAP
    if (loud > 127) clipped = loud[7:0];
`endif
`ifdef BUG_MUTE_HUM
    if (mode == MUTE && gain == 7) clipped = 1;
`endif
  end

  always_ff @(posedge clk) begin
    done <= 0;
    if (rst) begin
      result <= 0; quiet <= 0; after_invert <= 0;
    end else if (valid) begin
      done         <= 1;
      result       <= clipped;
      after_invert <= (mode == INVERT);
      if (clipped != 0) quiet <= 0;
      else if (!asleep) quiet <= quiet + 1;
`ifdef BUG_LATE_SLEEPER
      if (asleep) result <= 0;
`endif
    end
  end
endmodule
