module top;
  import uvm_pkg::*;
  import timer_pkg::*;

  logic clk = 0;
  always #5 clk = ~clk;   // one clock is 10 ns

  timer_if bus (clk);
  timer dut (
    .clk(clk), .rst(bus.rst),
    .valid(bus.valid), .write(bus.write), .addr(bus.addr),
    .wdata(bus.wdata), .rdata(bus.rdata), .irq(bus.irq)
  );

  initial begin
    bus.rst = 1;
    repeat (2) @(posedge clk);
    bus.rst <= 0;
  end

  initial begin
    uvm_config_db #(virtual timer_if)::set(null, "*", "vif", bus);
    run_test("timer_test");
  end
endmodule
