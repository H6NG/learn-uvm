// Runs the timer once and waits for its interrupt. A place to start your own experiments.
class timer_seq extends timer_base_seq;
  `uvm_object_utils(timer_seq)

  function new(string name = "timer_seq");
    super.new(name);
  endfunction

  virtual task body();
    regs.load.write(bus_status, 20);
    regs.ctrl.write(bus_status, 'b101);     // enable and irq_en
    wait_irq();
    `uvm_info("TIMER", "The interrupt is here", UVM_LOW)
    regs.status.write(bus_status, 1);       // clear expired
    regs.ctrl.write(bus_status, 0);
    regs.ctrl.mirror(bus_status, UVM_CHECK);
    regs.load.mirror(bus_status, UVM_CHECK);
  endtask
endclass
