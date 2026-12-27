// Your sequence. It decides what the chip gets to see.
class alu_seq extends uvm_sequence #(alu_item);
  `uvm_object_utils(alu_seq)

  function new(string name = "alu_seq");
    super.new(name);
  endfunction

  virtual task body();
    repeat (10) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op == ADD; a < 16; b < 16; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
