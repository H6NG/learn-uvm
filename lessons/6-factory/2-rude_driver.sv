// A driver with bad manners, for one test only. It breaks the rule about waiting for ready.
class rude_driver extends alu_driver;
  `uvm_component_utils(rude_driver)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual task drive(alu_item item);
    //[[
    //| super.drive(item);          // still polite: this waits for ready
    vif.valid <= 1;
    vif.op    <= item.op;
    vif.a     <= item.a;
    vif.b     <= item.b;
    @(posedge vif.clk);         // one clock edge, whether the chip was ready or not
    vif.valid <= 0;
    //]]
  endtask
endclass
