// 40 random commands. Other teams use this sequence too, so it stays as it is.
class alu_seq extends uvm_sequence #(alu_item);
  `uvm_object_utils(alu_seq)

  function new(string name = "alu_seq");
    super.new(name);
  endfunction

  virtual task body();
    repeat (40) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize())
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
