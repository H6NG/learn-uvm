// Translates between the register model and this bus.
class timer_adapter extends uvm_reg_adapter;
  `uvm_object_utils(timer_adapter)

  function new(string name = "timer_adapter");
    super.new(name);
  endfunction

  // A register operation becomes a bus item.
  virtual function uvm_sequence_item reg2bus(const ref uvm_reg_bus_op rw);
    timer_item item = timer_item::type_id::create("item");
    //[[
    item.write = (rw.kind == UVM_WRITE);
    item.addr  = rw.addr;
    item.data  = rw.data;
    //| // copy from rw to item
    //]]
    return item;
  endfunction

  // And back: a bus item that has been played becomes the answer.
  virtual function void bus2reg(uvm_sequence_item bus_item, ref uvm_reg_bus_op rw);
    timer_item item;
    if (!$cast(item, bus_item)) begin
      `uvm_fatal("ADAPTER", "This isn't a timer_item")
      return;
    end
    //[[
    rw.kind   = item.write ? UVM_WRITE : UVM_READ;
    rw.addr   = item.addr;
    rw.data   = item.data;
    rw.status = UVM_IS_OK;   // this bus can't report errors
    //| // copy from item to rw
    //]]
  endfunction
endclass
