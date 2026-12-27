// Pushes 11 to 14, then pops all four.
class fifo_seq extends uvm_sequence #(fifo_item);
  `uvm_object_utils(fifo_seq)

  function new(string name = "fifo_seq");
    super.new(name);
  endfunction

  virtual task body();
    for (int i = 0; i < 8; i++) begin
      req = fifo_item::type_id::create("req");
      start_item(req);
      req.push = (i < 4);
      req.pop  = (i >= 4);
      req.din  = (i < 4) ? 11 + i : 0;
      finish_item(req);
    end
  endtask
endclass
