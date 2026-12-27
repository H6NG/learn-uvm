module tb;
  bit answered = 0;

  // The chip answers after `DELAY ns. With 0 it's dead and never answers.
  initial if (`DELAY > 0) #`DELAY answered = 1;

  initial begin
    $display("%0t ns: question sent", $time);

    fork
      begin
        wait (answered);
        $display("%0t ns: got the answer", $time);
      end
      begin
        #100;
        $display("%0t ns: TIMEOUT, no answer", $time);
      end
    //[[
    //| join
    join_any
    disable fork;
    //]]

    $display("%0t ns: the test goes on", $time);
    #200;
    $display("%0t ns: the test is over", $time);
    $finish;
  end
endmodule
