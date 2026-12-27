// One byte on its way through the chip, in either direction.
class uart_item extends uvm_sequence_item;
  `uvm_object_utils(uart_item)

  rand bit [7:0] data;
  rand bit       bad_parity, bad_stop;   // deliberate mistakes on rx, or mistakes that a monitor saw
  rand int       gap;                    // clocks to wait before this one

  // Only for frames on rx: the untidy things the chip has to live with.
  rand bit       glitch;                 // a 1-clock low pulse before the frame
  rand bit [9:0] early, late;            // one bit for each edge after the start: a clock early, or a clock late

  constraint c_data { data dist { 8'h00 := 1, 8'hFF := 1, [8'h01:8'hFE] :/ 8 }; }
  constraint c_gap  { gap dist { 0 := 3, [1:12] :/ 1, [13:60] :/ 1 }; }
  constraint c_mess { bad_parity dist { 0 := 5, 1 := 1 }; bad_stop dist { 0 := 5, 1 := 1 }; glitch dist { 0 := 4, 1 := 1 }; }

  function new(string name = "uart_item");
    super.new(name);
  endfunction

  virtual function string convert2string();
    return $sformatf("%02h%s%s", data, bad_parity ? ", bad parity" : "", bad_stop ? ", bad stop bit" : "");
  endfunction
endclass
