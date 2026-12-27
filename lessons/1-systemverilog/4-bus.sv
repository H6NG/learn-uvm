// All the wires of one bus, in one bundle.
interface bus_if (input logic clk);
  logic       valid = 0;
  logic [7:0] data;
endinterface

// A chip that takes a value from its bus on each clock edge where valid is 1.
module chip #(parameter string NAME = "chip") (bus_if bus);
  always @(posedge bus.clk)
    if (bus.valid) $display("%s got %0d", NAME, bus.data);
endmodule
