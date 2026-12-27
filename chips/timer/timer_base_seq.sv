// What every sequence for the timer needs: the register model, the wires, and two small helpers.
class timer_base_seq extends uvm_sequence #(timer_item);
  `uvm_object_utils(timer_base_seq)

  timer_regs       regs;         // the test fills in both
  virtual timer_if vif;
  uvm_status_e     bus_status;   // every register access says here how it went

  function new(string name = "timer_base_seq");
    super.new(name);
  endfunction

  virtual task wait_clocks(int n);
    repeat (n) @(posedge vif.clk);
  endtask

  // Returns at the moment irq becomes 1, or right away if it already is.
  virtual task wait_irq(int max_clocks = 1000);
    time give_up = $time + max_clocks * 10;
    #1;   // the last access was on this clock edge: let the wires settle first
    while (!vif.irq && $time < give_up) @(posedge vif.clk or posedge vif.irq);
    if (!vif.irq) `uvm_error("NO_IRQ", $sformatf("irq is still 0 after %0d clocks", max_clocks))
  endtask
endclass
