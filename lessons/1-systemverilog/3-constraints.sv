class packet;
  rand bit [7:0] addr;
  rand int       len;

  // The chip takes packets of 1 to `MAX_LEN bytes.
  constraint c_len { len inside {[1:`MAX_LEN]}; }
endclass

module tb;
  int    wanted[4] = '{10, 50, 100, 20};   // the lengths we'd like to try
  packet p;

  function void send(packet pkt);
    $display("sent: addr %0d, len %0d", pkt.addr, pkt.len);
  endfunction

  initial begin
    p = new;
    foreach (wanted[i]) begin
      #10;
      //[[
      //| void'(p.randomize() with { len == wanted[i]; });
      //| send(p);
      if (!p.randomize() with { len == wanted[i]; })
        $error("randomize failed: no packet can have len %0d", wanted[i]);
      else
        send(p);
      //]]
    end
    $finish;
  end
endmodule
