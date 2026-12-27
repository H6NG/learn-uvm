// One packet: a number to tell it apart, and the data it carries.
class packet;
  int id;
  int data;
endclass

module tb;
  packet p;         // a handle: it points at a packet, or at nothing (null)
  packet sent[$];   // a list of handles that can grow

  initial begin
    //[[
    //| p = new;
    //]]

    // Send `COUNT packets and remember each one.
    for (int i = 1; i <= `COUNT; i++) begin
      #10;
      //[[
      p = new;
      //]]
      p.id   = i;
      p.data = i * 10;
      sent.push_back(p);
      $display("sent packet %0d with data %0d", p.id, p.data);
    end

    // Later: what do we remember?
    #10;
    foreach (sent[i])
      $display("sent[%0d] is packet %0d with data %0d", i, sent[i].id, sent[i].data);
    $finish;
  end
endmodule
