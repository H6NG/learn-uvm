// Pushes 11, 12 and 13, then pops three times.
class fifo_seq extends uvm_sequence #(fifo_item);
  `uvm_object_utils(fifo_seq)

  function new(string name = "fifo_seq");
    super.new(name);
  endfunction

  virtual task body();
    for (int i = 0; i < 6; i++) begin
      req = fifo_item::type_id::create("req");
      start_item(req);
      req.push = (i < 3);
      req.pop  = (i >= 3);
      req.din  = (i < 3) ? 11 + i : 0;
      finish_item(req);
    end
  endtask
endclass
