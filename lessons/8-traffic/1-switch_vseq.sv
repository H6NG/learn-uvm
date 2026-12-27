// A virtual sequence: it sends nothing itself, it starts other sequences on both input ports.
class switch_vseq extends uvm_sequence;
  `uvm_object_utils(switch_vseq)

  uvm_sequencer #(packet) in0, in1;   // one sequencer per input port. The test fills these in

  function new(string name = "switch_vseq");
    super.new(name);
  endfunction

  virtual task body();
    burst_seq a = burst_seq::type_id::create("a");
    burst_seq b = burst_seq::type_id::create("b");
    a.n = 4;  a.first = 1;            // a sends 1, 2, 3, 4
    b.n = 4;  b.first = 101;          // b sends 101, 102, 103, 104

    //[[
    //| a.to = 0;                         // both go to output 0
    //| b.to = 0;
    //| a.start(in0);
    //| #200;                             // let the switch empty itself
    //| b.start(in1);
    // Round 1: both ports want output 0.
    a.to = 0;
    b.to = 0;
    fork
      a.start(in0);
      b.start(in1);
    join

    // Round 2: both ports are busy again, with different outputs.
    b.to = 1;
    fork
      a.start(in0);
      b.start(in1);
    join
    //]]
  endtask
endclass
