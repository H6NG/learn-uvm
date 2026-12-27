//[[
//| // Your virtual sequence. It decides which port sends what, and when.
// Four kinds of traffic, because each needs both ports to do something different.
//]]
class switch_vseq extends uvm_sequence;
  `uvm_object_utils(switch_vseq)

  uvm_sequencer #(packet) in0, in1;   // the test fills these in

  function new(string name = "switch_vseq");
    super.new(name);
  endfunction

  virtual task body();
    //[[
    //| burst(in0, 4, 0);     // 4 packets into port 0, all to output 0
    //| #200;                 // let the switch empty itself
    //| burst(in1, 4, 1);     // 4 packets into port 1, all to output 1
    // 1. Anything goes, on both ports at once.
    fork
      burst(in0, 20);
      burst(in1, 20);
    join
    for (int to = 0; to < 2; to++) begin
      // 2. A long fight for one output, with the same data on both sides.
      fork
        burst(in0, 14, to, 10);
        burst(in1, 14, to, 10);
      join
      #200;
      // 3. Both ports busy, each with an output of its own.
      fork
        burst(in0, 4, to);
        burst(in1, 4, 1 - to);
      join
      #200;
      // 4. One port jams an output. Then the other port uses the free one.
      fork
        burst(in0, 10, to);
        begin
          #60;
          burst(in1, 3, 1 - to);
        end
      join
      #200;
    end
    //]]
  endtask

  // Sends n packets into one port. to: the output, or -1 for a random one each time.
  // first: the data of the first packet, which then counts up, or -1 for random data.
  virtual task burst(uvm_sequencer #(packet) port, int n, int to = -1, int first = -1);
    burst_seq s = burst_seq::type_id::create(port == in0 ? "burst_in0" : "burst_in1");
    s.n     = n;
    s.to    = to;
    s.first = first;
    s.start(port);
  endtask
endclass
