// Sends n packets to one port, one right after the other.
class burst_seq extends uvm_sequence #(packet);
  `uvm_object_utils(burst_seq)

  int n     = 8;    // how many packets
  int to    = -1;   // which output, or -1 for a random one each time
  int first = -1;   // data of the first packet, then first + 1 and so on. -1 for random data

  function new(string name = "burst_seq");
    super.new(name);
  endfunction

  virtual task body();
    for (int i = 0; i < n; i++) begin
      req = packet::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { to >= 0 -> dst == to; first >= 0 -> data == (first + i) % 256; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
