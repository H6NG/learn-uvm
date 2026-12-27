// Two writers and an alarm, all on the sequencer of input port 0.
class switch_vseq extends uvm_sequence;
  `uvm_object_utils(switch_vseq)

  uvm_sequencer #(packet) in0, in1;   // the test fills these in

  function new(string name = "switch_vseq");
    super.new(name);
  endfunction

  virtual task body();
    write_seq a     = write_seq::type_id::create("a");
    write_seq b     = write_seq::type_id::create("b");
    alarm_seq alarm = alarm_seq::type_id::create("alarm");
    a.first = 1;
    b.first = 11;

    // The highest priority goes first. Among equals: first come, first served.
    in0.set_arbitration(UVM_SEQ_ARB_STRICT_FIFO);
    fork
      a.start(in0);
      b.start(in0);
      begin
        #42;                          // in the middle of a write
        alarm.start(in0, null, 500);  // priority 500. The usual one is 100
      end
    join
  endtask
endclass
