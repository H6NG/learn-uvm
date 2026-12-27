// One clock cycle on the FIFO: what we asked for, and what the pins showed at that moment.
class fifo_item extends uvm_sequence_item;
  `uvm_object_utils(fifo_item)

  // Chosen by the sequence, played by the driver
  bit            rst;
  rand bit       push, pop;
  rand bit [7:0] din;

  // Filled in by the monitor
  logic [7:0] dout;
  logic       full, empty;
  logic [2:0] count;

  function new(string name = "fifo_item");
    super.new(name);
  endfunction

  // copy() and clone() use this.
  virtual function void do_copy(uvm_object rhs);
    fifo_item that;
    super.do_copy(rhs);
    if (!$cast(that, rhs)) `uvm_fatal("COPY", "That isn't a fifo_item")
    rst   = that.rst;
    push  = that.push;
    pop   = that.pop;
    din   = that.din;
    dout  = that.dout;
    full  = that.full;
    empty = that.empty;
    count = that.count;
  endfunction

  virtual function string convert2string();
    if (rst) return "reset";
    if (push && pop) return $sformatf("push %0d and pop", din);
    if (push) return $sformatf("push %0d", din);
    return pop ? "pop" : "idle";
  endfunction
endclass
