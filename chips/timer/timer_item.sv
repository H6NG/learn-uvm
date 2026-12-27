// One bus access: read or write one address.
class timer_item extends uvm_sequence_item;
  `uvm_object_utils(timer_item)

  rand bit        write;   // 1: write, 0: read
  rand bit [7:0]  addr;
  rand bit [31:0] data;    // what to write, or what was read

  function new(string name = "timer_item");
    super.new(name);
  endfunction

  virtual function string convert2string();
    return $sformatf("%s 0x%h = 0x%0h", write ? "write" : "read", addr, data);
  endfunction
endclass
