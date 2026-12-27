// A virtual sequence: it sends nothing itself, it starts other sequences on both input ports.
class switch_vseq extends uvm_sequence;
  `uvm_object_utils(switch_vseq)

  uvm_sequencer #(packet) in0, in1;   // the test fills these in

  function new(string name = "switch_vseq");
    super.new(name);
  endfunction

  virtual task body();
    burst_seq a = burst_seq::type_id::create("a");
    burst_seq b = burst_seq::type_id::create("b");
    a.n = 20;
    b.n = 20;
    fork
      a.start(in0);
      b.start(in1);
    join
  endtask
endclass
