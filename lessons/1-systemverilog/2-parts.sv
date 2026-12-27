// A package holds classes, so that other files can import them.
package parts_pkg;

  // The library's class. Whoever wrote it has never seen yours.
  class part;
    int count;

    //[[
    //| function void report();
    virtual function void report();
    //]]
      $display("part: nothing to report");
    endfunction
  endclass

  // Your classes. "extends part" means: everything a part has, plus this.
  class driver extends part;
    function void report();
      $display("driver: sent %0d items", count);
    endfunction
  endclass

  class monitor extends part;
    function void report();
      $display("monitor: saw %0d items", count);
    endfunction
  endclass

endpackage
