// Decides what the chip gets to do.
class alu_seq extends uvm_sequence #(alu_item);
  `uvm_object_utils(alu_seq)

  function new(string name = "alu_seq");
    super.new(name);
  endfunction

  virtual task body();
    //[[
    //| // 1. 20 additions
    // 1. 20 additions of small numbers
    //]]
    repeat (20) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      //[[
      //| req.op = ADD;
      if (!req.randomize() with { op == ADD; a inside {[1:99]}; b inside {[1:99]}; })
        `uvm_error("SEQ", "randomize failed")
      //]]
      finish_item(req);
    end

    //[[
    //| // 2. 10 shifts. Your code goes here.
    // 2. 10 shifts that really shift
    repeat (10) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op == SHL; b inside {[1:7]}; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    //]]
  endtask
endclass
