// Constraints that reach into inner objects, fair semaphores and mailboxes, and string characters.
// Left out: rand_mode(0) on an inner object. Verilator 5.054 still changes its fields, which the language standard doesn't allow.
module automatic t;
  class fld; rand int unsigned value; int unsigned top = 50; constraint c { value < top; } endclass
  class rg; rand fld a, b; rand int n; function new(); a = new; b = new; endfunction
    constraint c { a.value inside {[1:80]}; b.value > a.value; n == int'(a.value) + 1; } endclass
  class two; rand rg r; int lim = 9; function new(); r = new; endfunction constraint c { r.a.value < lim; if (r.a.value > 3) r.b.value dist {40 := 1, 45 := 1}; } endclass
  typedef struct { int addr[3]; } rec_t;
  semaphore s = new(1); mailbox #(int) m = new(); string w = "abc"; rec_t q[2];
  initial begin
    rg r = new; two t2 = new; int good = 1;
    repeat (200) begin
      if (!r.randomize()) $display("failed");
      if (!(r.a.value inside {[1:49]}) || r.b.value <= r.a.value || r.b.value >= 50 || r.n != r.a.value + 1) begin good = 0; $display("%0d %0d %0d", r.a.value, r.b.value, r.n); end
      if (!t2.randomize()) $display("failed");
      if (t2.r.a.value >= 9 || (t2.r.a.value > 3 && !(t2.r.b.value inside {40, 45}))) good = 0;
    end
    $display("good %0d", good);
    $display("%0d %0d", r.randomize() with { a.value == 7; }, r.a.value);
    w[1] = "x"; w.putc(2, "|"); $display("%s", w);
    foreach (q[1].addr[k]) q[1].addr[k] = k * 2;
    $display("%0d", q[1].addr[2]);
  end
  initial begin s.get(); #5; s.put(); s.get(); $display("A again at %0t", $time); s.put(); end
  initial begin #1; s.get(); $display("B at %0t", $time); #3; s.put(); end
  initial begin #2; s.get(); $display("C at %0t", $time); #3; s.put(); end
endmodule
