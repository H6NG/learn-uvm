// The same kind of work twice: first by hand, then through the register model.
class timer_seq extends timer_base_seq;
  `uvm_object_utils(timer_seq)

  function new(string name = "timer_seq");
    super.new(name);
  endfunction

  virtual task body();
    uvm_reg_data_t value;

    // By hand: you have to know every address and every bit.
    access(1, 'h04, 20);
    access(1, 'h00, 'b101);
    wait_irq();
    access(1, 'h0c, 1);

    // Through the register model: you only need the names.
    regs.load.write(bus_status, 30);
    regs.scratch.write(bus_status, 'hcafe);
    regs.load.read(bus_status, value);
    `uvm_info("MODEL", $sformatf("LOAD reads 0x%0h", value), UVM_LOW)
    regs.scratch.read(bus_status, value);
    `uvm_info("MODEL", $sformatf("SCRATCH reads 0x%0h", value), UVM_LOW)
  endtask

  virtual task access(bit write, bit [7:0] addr, bit [31:0] data);
    req = timer_item::type_id::create("req");
    start_item(req);
    req.write = write;
    req.addr  = addr;
    req.data  = data;
    finish_item(req);
  endtask
endclass
