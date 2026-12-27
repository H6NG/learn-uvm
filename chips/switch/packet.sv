// One packet. A sequence chooses dst and data. The monitor fills in the rest.
class packet extends uvm_sequence_item;
  `uvm_object_utils(packet)

  rand bit       dst;        // the output it should go to
  rand bit [7:0] data;
  int            src = -1;   // the input it came in on, or -1 while nobody knows
  int            waited;     // clock cycles it had to wait at the port

  function new(string name = "packet");
    super.new(name);
  endfunction

  virtual function string convert2string();
    return $sformatf("packet %0d (in%0d to out%0d)", data, src, dst);
  endfunction
endclass
