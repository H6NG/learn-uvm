// The bridge between the two worlds: modules and wires here, classes in fifo_pkg.
module top;
  import uvm_pkg::*;
  import fifo_pkg::*;

  logic clk = 0;
  always #5 clk = ~clk;

  fifo_if bus (clk);
  fifo dut (
    .clk(clk), .rst(bus.rst),
    .push(bus.push), .pop(bus.pop),
    .din(bus.din), .dout(bus.dout),
    .full(bus.full), .empty(bus.empty), .count(bus.count)
  );

  initial begin
    uvm_config_db #(virtual fifo_if)::set(null, "uvm_test_top.env.agent*", "vif", bus);
    run_test("fifo_test");
  end
endmodule
