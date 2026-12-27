// Bytes for the sending side.
class uart_byte_seq extends uvm_sequence #(uart_item);
  `uvm_object_utils(uart_byte_seq)

  int count = 25;

  function new(string name = "uart_byte_seq");
    super.new(name);
  endfunction

  virtual task body();
    repeat (count) begin
      req = uart_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { !bad_parity; !bad_stop; !glitch; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass

// Frames for the rx line, some of them damaged.
class uart_frame_seq extends uvm_sequence #(uart_item);
  `uvm_object_utils(uart_frame_seq)

  int count = 25;

  function new(string name = "uart_frame_seq");
    super.new(name);
  endfunction

  virtual task body();
    repeat (count) begin
      req = uart_item::type_id::create("req");
      start_item(req);
      if (!req.randomize()) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
