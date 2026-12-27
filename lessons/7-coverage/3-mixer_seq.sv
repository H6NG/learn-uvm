// A first try: 12 quiet commands, at low gain.
class mixer_seq extends uvm_sequence #(mixer_item);
  `uvm_object_utils(mixer_seq)

  function new(string name = "mixer_seq");
    super.new(name);
  endfunction

  virtual task body();
    repeat (12) begin
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { mode inside {MIX, MAX}; gain inside {[1:3]}; a inside {[-20:20]}; b inside {[-20:20]}; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
