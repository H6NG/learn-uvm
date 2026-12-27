// The bridge between the two worlds: modules and wires here, classes in alu_pkg.
module top;
  import uvm_pkg::*;
  import alu_pkg::*;

  logic clk = 0;
  always #5 clk = ~clk;

  alu_if bus (clk);
  alu dut (
    .clk(clk), .rst(bus.rst),
    .valid(bus.valid), .ready(bus.ready),
    .op(bus.op), .a(bus.a), .b(bus.b),
    .done(bus.done), .result(bus.result)
  );

  initial begin
    bus.rst = 1;
    repeat (2) @(posedge clk);
    bus.rst <= 0;
  end

  initial begin
    //[[
    //| uvm_config_db #(virtual alu_if)::set(null, "*", "alu_vif", bus);
    uvm_config_db #(virtual alu_if)::set(null, "*", "vif", bus);
    //]]
    run_test("alu_test");
  end
endmodule
