// A driver that takes a break of 3 clock cycles after every command.
class slow_driver extends alu_driver;
  `uvm_component_utils(slow_driver)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task drive(alu_item item);
    super.drive(item);
    repeat (3) @(posedge vif.clk);
  endtask
endclass
