// A writer and a reader that work side by side.
class hello_test extends uvm_test;
  `uvm_component_utils(hello_test)

  hello_writer writer;
  hello_reader reader;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    writer = hello_writer::type_id::create("writer", this);
    reader = hello_reader::type_id::create("reader", this);
    uvm_top.set_timeout(1us);
  endfunction
endclass
