// Start-up code from the firmware team, as plain bus items. It knows nothing about the register model.
class boot_seq extends uvm_sequence #(timer_item);
  `uvm_object_utils(boot_seq)

  function new(string name = "boot_seq");
    super.new(name);
  endfunction

  virtual task body();
    write('h04, 40000);    // LOAD
    write('h00, 'b110);    // CTRL: periodic and irq_en, not switched on yet
  endtask

  virtual task write(bit [7:0] addr, bit [31:0] data);
    req = timer_item::type_id::create("req");
    start_item(req);
    req.write = 1;
    req.addr  = addr;
    req.data  = data;
    finish_item(req);
  endtask
endclass

// Our register test.
class timer_seq extends timer_base_seq;
  `uvm_object_utils(timer_seq)

  function new(string name = "timer_seq");
    super.new(name);
  endfunction

  virtual task body();
    boot_seq boot = boot_seq::type_id::create("boot");

    regs.scratch.write(bus_status, 'h55);
    boot.start(m_sequencer);

    regs.scratch.mirror(bus_status, UVM_CHECK);
    regs.load.mirror(bus_status, UVM_CHECK);
    regs.ctrl.mirror(bus_status, UVM_CHECK);
  endtask
endclass
