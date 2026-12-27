// The bridge between the two worlds: modules and wires here, classes in mixer_pkg.
module top;
  import uvm_pkg::*;
  import mixer_pkg::*;

  logic clk = 0;
  always #5 clk = ~clk;

  mixer_if bus (clk);
  mixer dut (
    .clk(clk), .rst(bus.rst),
    .valid(bus.valid), .mode(bus.mode),
    .a(bus.a), .b(bus.b), .gain(bus.gain),
    .done(bus.done), .result(bus.result)
  );

  initial begin
    bus.rst = 1;
    repeat (2) @(posedge clk);
    bus.rst <= 0;
  end

  initial begin
    uvm_config_db #(virtual mixer_if)::set(null, "*", "vif", bus);
    run_test("mixer_test");
  end
endmodule
