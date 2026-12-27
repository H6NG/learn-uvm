// Two kinds of traffic that share input port 0.

// Writes 4 values into the memory behind output 1.
// One write takes two packets: first the address, then the value.
class write_seq extends uvm_sequence #(packet);
  `uvm_object_utils(write_seq)

  int first;   // the first address

  function new(string name = "write_seq");
    super.new(name);
  endfunction

  virtual task body();
    for (int address = first; address < first + 4; address++) begin
      //[[
      //| send(address);
      //| send(address + 100);     // the value: always 100 more than the address
      lock();                  // from here on, only this sequence gets a turn
      send(address);
      send(address + 100);     // the value: always 100 more than the address
      unlock();
      //]]
    end
  endtask

  virtual task send(int number);
    req = packet::type_id::create("req");
    start_item(req);
    if (!req.randomize() with { dst == 1; data == number; })
      `uvm_error("SEQ", "randomize failed")
    finish_item(req);
  endtask
endclass

// One urgent packet to output 0.
class alarm_seq extends uvm_sequence #(packet);
  `uvm_object_utils(alarm_seq)

  function new(string name = "alarm_seq");
    super.new(name);
  endfunction

  virtual task body();
    //[[
    grab();                    // like lock, but ahead of everyone who is waiting
    //]]
    req = packet::type_id::create("req");
    start_item(req);
    if (!req.randomize() with { dst == 0; data == 255; })
      `uvm_error("SEQ", "randomize failed")
    finish_item(req);
    //[[
    ungrab();
    //]]
  endtask
endclass
