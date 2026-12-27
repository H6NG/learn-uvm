// The bridge between the two worlds: modules and wires here, classes in uart_pkg.
`ifndef TIMEOUT
  `define TIMEOUT 2ms
`endif
module top;
  import uvm_pkg::*;
  import uart_pkg::*;

  logic clk = 0;
  always #5 clk = ~clk;

  uart_if bus (clk);
  uart dut (
    .clk(clk), .rst(bus.rst), .parity(bus.parity),
    .tx_valid(bus.tx_valid), .tx_ready(bus.tx_ready), .tx_data(bus.tx_data), .tx(bus.tx),
    .rx(bus.rx), .rx_valid(bus.rx_valid), .rx_data(bus.rx_data),
    .parity_error(bus.parity_error), .frame_error(bus.frame_error)
  );

  initial begin
    bus.rst = 1;
    repeat (2) @(posedge clk);
    bus.rst <= 0;
  end

  initial begin
    uvm_config_db #(virtual uart_if)::set(null, "*", "vif", bus);
    uvm_top.set_timeout(`TIMEOUT);   // a safety net, in case something never ends
    run_test("uart_test");
  end
endmodule
