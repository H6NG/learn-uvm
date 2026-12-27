class driver;
  virtual bus_if vif;   // a handle to a bundle of wires

  task send(logic [7:0] value);
    @(posedge vif.clk);
    vif.valid <= 1;
    vif.data  <= value;
    @(posedge vif.clk);
    vif.valid <= 0;
    @(posedge vif.clk);   // one quiet clock edge before the next value
  endtask
endclass

module tb;
  logic clk = 0;
  always #5 clk = ~clk;

  // Two buses with a chip on each. These wires exist from the start.
  bus_if left_bus  (clk);
  bus_if right_bus (clk);
  chip #("left chip")  left  (left_bus);
  chip #("right chip") right (right_bus);

  // Two drivers. They're objects, so they only exist after new.
  driver left_driver, right_driver;

  initial begin
    left_driver  = new;
    right_driver = new;
    left_driver.vif = left_bus;
    //[[
    right_driver.vif = right_bus;
    //]]

    for (int i = 0; i < 3; i++) begin
      left_driver.send(`FIRST + i);
      right_driver.send(`FIRST + 100 + i);
    end

    repeat (2) @(posedge clk);
    $finish;
  end
endmodule
