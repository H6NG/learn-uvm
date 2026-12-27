// A testbench without UVM. It does four of the five jobs.
module tb;
  logic       clk = 0, rst = 1;
  logic       push = 0, pop = 0;
  logic [7:0] din = 0, dout;
  logic       full, empty;
  logic [2:0] count;

  fifo dut (.*);
  always #5 clk = ~clk;

  logic [7:0] expected[$];   // what should be inside the FIFO, oldest first
  int cycles = 0;

  initial begin
    @(negedge clk) rst = 0;

    repeat (1000) begin
      @(negedge clk);        // halfway between clock edges, when nothing is moving

      // CHECK: is the chip showing the right value?
      if (expected.size() > 0 && dout !== expected[0])
        $error("dout is %0d, but the oldest value is %0d", dout, expected[0]);

      // CREATE and DRIVE: random inputs for the next clock edge
      push = $urandom_range(1);
      pop  = $urandom_range(1);
      din  = $urandom_range(255);

      // WATCH: keep our own list in step with what the chip should do
      begin
        automatic bit can_push = push && expected.size() < 4;
        automatic bit can_pop  = pop  && expected.size() > 0;
        if (can_pop)  void'(expected.pop_front());
        if (can_push) expected.push_back(din);
      end

      // MEASURE: how much did we try?
      cycles++;
    end

    $display("%0d random cycles done", cycles);
    $finish;
  end
endmodule
