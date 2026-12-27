// A countdown timer that software controls through five registers.
//
//   0x00  CTRL     RW   [0] enable, [1] periodic, [2] irq_en   after reset: 0
//   0x04  LOAD     RW   [15:0] how many clocks a round lasts   after reset: 0x64 (that's 100)
//   0x08  COUNT    RO   [15:0] clocks left in this round       after reset: 0
//   0x0c  STATUS   W1C  [0] expired                            after reset: 0
//   0x10  SCRATCH  RW   [31:0] a notepad for software          after reset: 0
//
// One bus access happens on every rising clock edge where valid is 1. A read gets its answer in the same clock.
// Bits that don't exist read as 0.
module timer (
  input  logic        clk, rst,
  input  logic        valid, write,
  input  logic [7:0]  addr,
  input  logic [31:0] wdata,
  output logic [31:0] rdata,
  output logic        irq
);
  logic        enable, periodic, irq_en, expired;
  logic [15:0] load, count;
  logic [31:0] scratch;

  assign irq = expired && irq_en;

  always_comb
    case (addr)
      8'h00:   rdata = {29'b0, irq_en, periodic, enable};
      8'h04:   rdata = {16'b0, load};
      8'h08:   rdata = {16'b0, count};
      8'h0c:   rdata = {31'b0, expired};
      8'h10:   rdata = scratch;
      default: rdata = 0;
    endcase

  always_ff @(posedge clk)
    if (rst) begin
      enable <= 0; periodic <= 0; irq_en <= 0; expired <= 0;
      count <= 0; scratch <= 0;
`ifdef BUG_HEX_SLIP
      load <= 64;
`else
      load <= 'h64;
`endif
    end else begin
      // Writes from the bus.
      if (valid && write)
        case (addr)
          8'h00: begin
            {irq_en, periodic, enable} <= wdata[2:0];
            if (wdata[0] && !enable) count <= load;   // switched on: start a round
          end
`ifdef BUG_NARROW
          8'h04: load <= wdata[14:0];
`else
          8'h04: load <= wdata[15:0];
`endif
`ifdef BUG_OPEN_COUNT
          8'h08: count <= wdata[15:0];
`endif
`ifdef BUG_WIPER
          8'h0c: expired <= 0;
`else
          8'h0c: if (wdata[0]) expired <= 0;
`endif
          8'h10: scratch <= wdata;
          default: ;
        endcase
`ifdef BUG_ALIAS
      if (valid && write && addr[4:0] == 5'h10) {irq_en, periodic, enable} <= wdata[2:0];
`endif
`ifdef BUG_ACK_OFF
      if (valid && write && addr == 8'h0c && wdata[0] && expired) irq_en <= 0;
`endif

      // The countdown. If a round ends in the same clock as a clear, expired stays 1.
      if (enable && count != 0) begin
        count <= count - 1;
        if (count == 1) begin
          expired <= 1;
`ifndef BUG_LATE_LAP
          if (periodic) count <= load;
`endif
        end
      end
`ifdef BUG_LATE_LAP
      else if (enable && periodic) count <= load;
`endif
    end
endmodule
