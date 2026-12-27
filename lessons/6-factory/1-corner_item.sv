// A nastier command. It is an alu_item in every way, with one more rule for randomize().
class corner_item extends alu_item;
  `uvm_object_utils(corner_item)

  //[[
  //| // the rule is missing here
  constraint corners { op == MUL; a inside {0, 255}; b inside {0, 255}; }
  //]]

  function new(string name = "corner_item");
    super.new(name);
  endfunction
endclass
