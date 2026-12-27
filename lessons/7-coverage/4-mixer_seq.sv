//[[
//| // Your sequence. It decides what the chip gets to see.
// Random traffic first, then everything that luck is slow to find.
//]]
class mixer_seq extends uvm_sequence #(mixer_item);
  `uvm_object_utils(mixer_seq)

  function new(string name = "mixer_seq");
    super.new(name);
  endfunction

  virtual task body();
    //[[
    //| repeat (10) begin
    //|   req = mixer_item::type_id::create("req");
    //|   start_item(req);
    //|   if (!req.randomize() with { mode == MIX; a inside {[0:9]}; b inside {[0:9]}; gain inside {[1:7]}; })
    //|     `uvm_error("SEQ", "randomize failed")
    //|   finish_item(req);
    //| end
    // 1. Anything goes.
    repeat (120) begin
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize()) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 2. Every mode with every gain: 32 pairs.
    for (int i = 0; i < 32; i++) begin
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { mode == i / 8; gain == i % 8; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 3. Every mode with the special values of a. At gain 0 they would prove nothing.
    for (int i = 0; i < 12; i++) begin
      int special = (i % 3 == 0) ? -128 : (i % 3 == 1) ? 0 : 127;
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { mode == i / 3; a == special; gain != 0; })
        `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 4. Every mode right after every other: 16 pairs. b > a and b > 0, so MAX never gives 0.
    for (int i = 0; i < 32; i++) begin
      int pair = i / 2;
      int want = (i % 2 == 0) ? pair / 4 : pair % 4;
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { mode == want; b > a; b > 0; gain != 0; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    // 5. A long silence, then a sound.
    repeat (20) begin
      req = mixer_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { mode == MUTE; }) `uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
    req = mixer_item::type_id::create("req");
    start_item(req);
    if (!req.randomize() with { mode == MIX; a > 0; b > 0; gain != 0; }) `uvm_error("SEQ", "randomize failed")
    finish_item(req);
    //]]
  endtask
endclass
