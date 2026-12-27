// The bridge between the two worlds: modules and wires here, classes in switch_pkg.
module top;
  import uvm_pkg::*;
  import switch_pkg::*;

  logic clk = 0;
  always #5 clk = ~clk;

  port_if in0 (clk), in1 (clk), out0 (clk), out1 (clk);
  packet_switch dut (
    .clk(clk), .rst(in0.rst),
    .in_valid({in1.valid, in0.valid}), .in_ready({in1.ready, in0.ready}),
    .in_dst({in1.dst, in0.dst}), .in_data({in1.data, in0.data}),
    .out_valid({out1.valid, out0.valid}), .out_ready({out1.ready, out0.ready}),
    .out_src({out1.src, out0.src}), .out_data({out1.data, out0.data})
  );

  initial begin
    in0.src  = 0;            // these two and the next two never change:
    in1.src  = 1;            // each port knows its own number
    out0.dst = 0;
    out1.dst = 1;
    in0.rst = 1; in1.rst = 1;
    repeat (2) @(posedge clk);
    in0.rst <= 0; in1.rst <= 0;
  end

  // Whoever listens at the outputs is slow. Output 0 gets rid of a packet every second clock cycle,
  // output 1 every fourth.
  logic [1:0] beat = 0;
  always @(posedge clk) begin
    beat <= beat + 1;
    out0.ready <= !in0.rst && beat[0] == 0;
    out1.ready <= !in0.rst && beat == 0;
  end

  initial begin
    uvm_config_db #(virtual port_if)::set(null, "*.in0.*",  "vif", in0);
    uvm_config_db #(virtual port_if)::set(null, "*.in1.*",  "vif", in1);
    uvm_config_db #(virtual port_if)::set(null, "*.out0.*", "vif", out0);
    uvm_config_db #(virtual port_if)::set(null, "*.out1.*", "vif", out1);
    run_test("switch_test");
  end
endmodule
