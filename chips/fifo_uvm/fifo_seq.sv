// Nasty traffic: a tour of every corner, then long random stretches with a reset now and then.
class fifo_seq extends uvm_sequence #(fifo_item);
  `uvm_object_utils(fifo_seq)

  function new(string name = "fifo_seq");
    super.new(name);
  endfunction

  virtual task body();
    corners();
    repeat (6) begin
      traffic(20, 80, 30);     // mostly pushes: lives near full
      traffic(20, 30, 80);     // mostly pops: lives near empty
      traffic(20, 60, 60);     // both at once, round and round
      reset();                 // with whatever happens to be inside
    end
    corners();
  endtask

  // Fill it, push some more, empty it, pop some more.
  virtual task corners();
    repeat (6) send(1, 0);
    send(1, 1);                // push and pop while full
    repeat (5) send(0, 1);
    send(1, 1);                // push and pop while empty
    repeat (2) send(1, 0);
    reset();
    repeat (3) send(1, 0);
    repeat (3) send(0, 1);
  endtask

  // n cycles. push_pct and pop_pct say how likely each one is, in percent.
  virtual task traffic(int n, int push_pct, int pop_pct);
    repeat (n) begin
      bit do_push = $urandom_range(99) < push_pct;
      bit do_pop  = $urandom_range(99) < pop_pct;
      send(do_push, do_pop);
    end
  endtask

  virtual task send(bit do_push, bit do_pop);
    req = fifo_item::type_id::create("req");
    start_item(req);
    if (!req.randomize() with { push == do_push; pop == do_pop; })
      `uvm_error("SEQ", "randomize failed")
    finish_item(req);
  endtask

  virtual task reset();
    req = fifo_item::type_id::create("req");
    start_item(req);
    req.rst = 1;
    finish_item(req);
  endtask
endclass
