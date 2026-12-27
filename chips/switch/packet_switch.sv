// A packet switch with two inputs and two outputs.
// Each packet names the output it wants (dst). Every input has a queue for 4 packets.
// A packet moves on a clock edge where valid and ready are both 1.
module packet_switch (
  input  logic            clk, rst,
  input  logic [1:0]      in_valid,    // bit 0 is input 0, bit 1 is input 1
  output logic [1:0]      in_ready,
  input  logic [1:0]      in_dst,
  input  logic [1:0][7:0] in_data,
  output logic [1:0]      out_valid,   // bit 0 is output 0, bit 1 is output 1
  input  logic [1:0]      out_ready,
  output logic [1:0]      out_src,     // the input that the packet came from
  output logic [1:0][7:0] out_data
);
  logic [8:0]      queue [2][4];       // {dst, data}
  logic [1:0]      wr [2], rd [2];     // where to write next, where to read next
  logic [2:0]      count [2];          // packets in each queue
  logic [1:0][8:0] head;               // the oldest packet of each queue
  logic [1:0][1:0] want;               // want[o][i]: the oldest packet of input i goes to output o
  logic [1:0]      open;               // the output can take a new packet
  logic [1:0]      pick;               // which input the output takes it from
  logic [1:0]      turn;               // who goes first when both want the same output
  logic [1:0]      push, pop;

  always_comb begin
    pop = 0;
    for (int i = 0; i < 2; i++) begin
`ifdef BUG_OVERFLOW
      in_ready[i] = !rst && count[i] <= 4;
`else
      in_ready[i] = !rst && count[i] < 4;
`endif
      push[i] = in_valid[i] && in_ready[i];
      head[i] = queue[i][rd[i]];
    end
    for (int o = 0; o < 2; o++) begin
      want[o] = {count[1] != 0 && head[1][8] == o, count[0] != 0 && head[0][8] == o};
      open[o] = !out_valid[o] || out_ready[o];
      pick[o] = (want[o] == 2'b11) ? turn[o] : want[o][1];
      if (want[o] != 0) begin
`ifdef BUG_COLLISION
        if (open[o]) pop = pop | want[o];
`else
        if (open[o]) pop[pick[o]] = 1;
`endif
`ifdef BUG_DOUBLED
        else pop = 0;
`endif
`ifdef BUG_MERGED
        if (open[o] && want[o] == 2'b11 && head[0] == head[1]) pop = 2'b11;   // the same packet twice: one is enough
`endif
      end
    end
`ifdef BUG_CROSSED
    if (want[1] != 0 && open[1]) pick[0] = pick[1];   // one select wire for both outputs
`endif
  end

  always_ff @(posedge clk) begin
    if (rst) begin
      out_valid <= 0; out_src <= 0; out_data <= 0; turn <= 0;
      for (int i = 0; i < 2; i++) begin
        wr[i] <= 0; rd[i] <= 0; count[i] <= 0;
      end
    end else begin
      for (int i = 0; i < 2; i++) begin
        if (push[i]) begin
          queue[i][wr[i]] <= {in_dst[i], in_data[i]};
`ifdef BUG_OVERTAKE
          if (count[i] == 3) begin                    // the newest two swap places
            queue[i][wr[i]]     <= queue[i][wr[i] - 2'd1];
            queue[i][wr[i] - 2'd1] <= {in_dst[i], in_data[i]};
          end
`endif
          wr[i] <= wr[i] + 1;
        end
        if (pop[i]) rd[i] <= rd[i] + 1;
        count[i] <= count[i] + push[i] - pop[i];
      end
      for (int o = 0; o < 2; o++) begin
        if (open[o]) begin
          out_valid[o] <= want[o] != 0;
          out_src[o]   <= pick[o];
          out_data[o]  <= head[pick[o]][7:0];
`ifndef BUG_STARVED
          if (want[o] != 0) turn[o] <= !pick[o];      // whoever went now is last next time
`endif
        end
`ifdef BUG_STARVED
        turn[o] <= !turn[o];
`endif
      end
    end
  end
endmodule
