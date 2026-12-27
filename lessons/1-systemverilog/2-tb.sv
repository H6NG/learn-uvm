module tb;
  import parts_pkg::*;

`ifdef SCOREBOARD
  // A class that was added later. The library didn't have to change for it.
  class scoreboard extends part;
    function void report();
      $display("scoreboard: checked %0d items", count);
    endfunction
  endclass
  scoreboard scb;
`endif

  part    parts[$];   // a list of handles of type "part"
  driver  drv;
  monitor mon;

  initial begin
    drv = new;
    drv.count = 12;
    parts.push_back(drv);

    mon = new;
    mon.count = 11;
    parts.push_back(mon);

`ifdef SCOREBOARD
    scb = new;
    scb.count = 10;
    parts.push_back(scb);
`endif

    // The library's loop. It only knows that these are parts.
    foreach (parts[i]) begin
      #10;
      parts[i].report();
    end
    $finish;
  end
endmodule
