// Five kinds of traffic, because each kind of bug hides from the others.
class alu_seq extends uvm_sequence #(alu_item);
  `uvm_object_utils(alu_seq)

  function new(string name = "alu_seq");
    super.new(name);
  endfunction

  virtual task body();
    // 1. Anything goes: every operation, in every order.
    repeat (100) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize()) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 2. Two equal numbers. Pure luck finds this once in 256 tries.
    repeat (30) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { a == b; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 3. The corners: smallest and largest values, for the arithmetic.
    repeat (90) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op inside {ADD, SUB, MUL}; a inside {0, 255}; b inside {0, 255}; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 4. The same thing over and over, in case the chip gets tired.
    repeat (24) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op == ADD; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 5. Every operation right after every other, in case something is left over: 25 pairs.
    for (int i = 0; i < 50; i++) begin
      int pair = i / 2;
      int want = (i % 2 == 0) ? pair / 5 : pair % 5;
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op == want; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
