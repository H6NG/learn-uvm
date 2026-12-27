// Everyday traffic: two quiet samples, mixed or compared.
class mixer_seq extends uvm_sequence #(mixer_item);
  `uvm_object_utils(mixer_seq)

  function new(string name = "mixer_seq");
    super.new(name);
  endfunction

  virtual task body();
    //[[
    //| repeat (40) begin
    repeat (100) begin
    //]]
      req = mixer_item::type_id::create("req");
      start_item(req);
      //[[
      //| if (!req.randomize() with { mode inside {MIX, MAX}; a inside {[0:60]}; b inside {[0:60]}; })
      if (!req.randomize())
      //]]
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass
