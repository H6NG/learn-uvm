// 90 random cycles: often full, often empty, often both push and pop.
class fifo_seq extends uvm_sequence #(fifo_item);
  `uvm_object_utils(fifo_seq)

  function new(string name = "fifo_seq");
    super.new(name);
  endfunction

  virtual task body();
    for (int i = 0; i < 90; i++) begin
      bit do_push = $urandom_range(99) < ((i / 10) % 2 == 0 ? 85 : 35);
      bit do_pop  = $urandom_range(99) < ((i / 10) % 2 == 0 ? 35 : 85);
      req = fifo_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { push == do_push; pop == do_pop; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
