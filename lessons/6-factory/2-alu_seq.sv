// Multiplications and additions in turn. MUL keeps the chip busy, so each ADD has to wait.
class alu_seq extends uvm_sequence #(alu_item);
  `uvm_object_utils(alu_seq)

  int count = 8;

  function new(string name = "alu_seq");
    super.new(name);
  endfunction

  virtual task body();
    for (int i = 1; i <= count; i++) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op == ((i % 2 == 1) ? MUL : ADD); a == i; b == 10; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass

// The same thing, for longer.
class long_seq extends alu_seq;
  `uvm_object_utils(long_seq)

  function new(string name = "long_seq");
    super.new(name);
    count = 40;
  endfunction
endclass
