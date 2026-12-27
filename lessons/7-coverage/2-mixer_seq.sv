// Random commands of every kind. MUTE is silent anyway, so it never gets turned up.
class mixer_seq extends uvm_sequence #(mixer_item);
  `uvm_object_utils(mixer_seq)

  function new(string name = "mixer_seq");
    super.new(name);
  endfunction

  virtual task body();
    repeat (250) begin
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { mode == MUTE -> gain < 4; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    //[[
    // Aimed at the holes in the map: MUTE with every gain.
    for (int g = 0; g < 8; g++) begin
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { mode == MUTE; gain == g; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    //]]
  endtask
endclass
