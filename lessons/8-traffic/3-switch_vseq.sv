// Mixed traffic on both inputs. Input 0 sends 1 to 6 to output 0, then 11 to 16 to output 1.
// Input 1 sends 101 to 106 to output 0, then 111 to 116 to output 1.
class switch_vseq extends uvm_sequence;
  `uvm_object_utils(switch_vseq)

  uvm_sequencer #(packet) in0, in1;   // the test fills these in

  function new(string name = "switch_vseq");
    super.new(name);
  endfunction

  virtual task body();
    fork
      begin
        send(in0, 0, 1);
        send(in0, 1, 11);
      end
      begin
        send(in1, 0, 101);
        send(in1, 1, 111);
      end
    join
  endtask

  virtual task send(uvm_sequencer #(packet) port, int to, int first);
    burst_seq burst = burst_seq::type_id::create(port == in0 ? "burst_in0" : "burst_in1");
    burst.n     = 6;
    burst.to    = to;
    burst.first = first;
    burst.start(port);
  endtask
endclass
