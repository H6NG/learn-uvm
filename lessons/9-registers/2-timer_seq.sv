// Three rounds in periodic mode. The magic addresses are gone.
class timer_seq extends timer_base_seq;
  `uvm_object_utils(timer_seq)

  function new(string name = "timer_seq");
    super.new(name);
  endfunction

  virtual task body();
    regs.load.write(bus_status, 20);
    regs.ctrl.enable.set(1);
    //[[
    regs.ctrl.periodic.set(1);
    regs.ctrl.irq_en.set(1);
    regs.ctrl.update(bus_status);
    //| // periodic and irq_en, too. And then?
    //]]

    repeat (3) begin
      wait_irq(100);
      `uvm_info("TICK", "End of a round", UVM_LOW)
      regs.status.write(bus_status, 1);      // clear expired, so irq goes back to 0
    end
    regs.ctrl.mirror(bus_status, UVM_CHECK);   // read CTRL and compare it with the model
  endtask
endclass
