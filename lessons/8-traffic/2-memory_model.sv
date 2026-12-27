// Plays the memory behind output 1. It takes packets in pairs: an address, then a value.
class memory_model extends uvm_subscriber #(packet);
  `uvm_component_utils(memory_model)

  bit       have_address;
  bit [7:0] address;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void write(packet t);
    if (!have_address) address = t.data;
    else begin
      `uvm_info("MEMORY", $sformatf("address %0d = %0d", address, t.data), UVM_LOW)
      if (t.data != address + 100)
        `uvm_error("TORN", $sformatf("address %0d got %0d. Every value should be 100 more than its address", address, t.data))
    end
    have_address = !have_address;
  endfunction
endclass
