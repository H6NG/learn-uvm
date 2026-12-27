// Sends 8 commands, numbered so you can follow them: ADD 1, 10 then ADD 2, 10 and so on.
class alu_seq extends uvm_sequence #(alu_item);
  `uvm_object_utils(alu_seq)

  function new(string name = "alu_seq");
    super.new(name);
  endfunction

  virtual task body();
    for (int i = 1; i <= 8; i++) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op == ADD; a == i; b == 10; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
