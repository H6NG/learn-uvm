// The simulator starts here. run_test takes a class name as text and hands over to UVM.
module top;
  import uvm_pkg::*;
  import hello_pkg::*;

  initial run_test("hello_test");
endmodule
