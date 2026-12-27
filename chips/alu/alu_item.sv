// One command for the ALU. The testbench thinks in these, and only the driver knows about wires.
class alu_item extends uvm_sequence_item;
  `uvm_object_utils(alu_item)

  rand alu_op_e  op;
  rand bit [7:0] a, b;
  bit [15:0]     result;   // filled in by the monitor

  function new(string name = "alu_item");
    super.new(name);
  endfunction

  virtual function string convert2string();
    return $sformatf("%s %0d, %0d", op.name(), a, b);
  endfunction
endclass
