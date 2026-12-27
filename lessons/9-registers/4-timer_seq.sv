// Your register test. Every UVM_ERROR it causes means: this chip is broken.
class timer_seq extends timer_base_seq;
  `uvm_object_utils(timer_seq)

  function new(string name = "timer_seq");
    super.new(name);
  endfunction

  virtual task body();
    uvm_reg_hw_reset_seq reset_seq = uvm_reg_hw_reset_seq::type_id::create("reset_seq");
    //[[
    uvm_reg_bit_bash_seq bash_seq  = uvm_reg_bit_bash_seq::type_id::create("bash_seq");
    uvm_reg_data_t was, is_now;
    int  lap = $urandom_range(20, 60);
    time start;

    // 1. The reset values. This has to come first, before anything is written.
    reset_seq.model = regs;
    reset_seq.start(null, this);

    // 2. Every bit of every register, one at a time.
    bash_seq.model = regs;
    bash_seq.start(null, this);

    // 3. Neighbours: something different in every register, and only then look at all of them.
    regs.ctrl.write(bus_status, 'b110);
    regs.load.write(bus_status, 'h9c41);
    regs.scratch.write(bus_status, 'h1234_5678);
    regs.mirror(bus_status, UVM_CHECK);
    regs.scratch.write(bus_status, 'h8765_4321);
    regs.mirror(bus_status, UVM_CHECK);

    // 4. COUNT is read-only. The timer is off, so nothing else may change it either.
    regs.ctrl.write(bus_status, 0);
    regs.count.read(bus_status, was);
    regs.count.write(bus_status, was ^ 'hffff);
    regs.count.read(bus_status, is_now);
    if (is_now != was)
      `uvm_error("COUNT", $sformatf("COUNT was %0d. After a write it's %0d, but it's read-only", was, is_now))

    // 5. The timer at work: periodic, with interrupts.
    regs.status.write(bus_status, 1);
    regs.load.write(bus_status, lap);
    regs.ctrl.write(bus_status, 'b111);
    start = $time;
    wait_irq();
    check_lap($time - start, lap);
    repeat (3) begin
      start = $time;
      regs.status.write(bus_status, 0);          // must not clear anything
      regs.status.read(bus_status, is_now);
      if (is_now != 1)
        `uvm_error("STATUS", "Writing 0 cleared the expired flag")
      regs.status.write(bus_status, 1);          // must clear it
      regs.status.read(bus_status, is_now);
      if (is_now != 0)
        `uvm_error("STATUS", "Writing 1 didn't clear the expired flag")
      regs.ctrl.mirror(bus_status, UVM_CHECK);   // and must leave CTRL alone
      wait_irq();
      check_lap($time - start, lap);
    end
    //|
    //| reset_seq.model = regs;
    //| reset_seq.start(null, this);
    //|
    //| // Does LOAD keep what we write?
    //| regs.load.write(bus_status, 200);
    //| regs.load.mirror(bus_status, UVM_CHECK);
    //]]
  endtask
  //[[

  virtual function void check_lap(time took, int lap);
    if (took != lap * 10)
      `uvm_error("LAP", $sformatf("A round took %0d clocks, but LOAD is %0d", took / 10, lap))
  endfunction
  //]]
endclass
