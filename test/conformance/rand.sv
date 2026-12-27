// Constraints on arrays. Every line prints 1 when the picked values are legal, so simulators can be compared.
module automatic t;
  class pkt;
    rand int unsigned len; rand bit [7:0] d[]; rand bit [3:0] q[$]; rand bit [7:0] f[4]; rand int i[]; bit [7:0] top = 100;
    constraint c_len { len inside {[2:6]}; d.size() == len; q.size() inside {[1:3]}; i.size() == 3; }
    constraint c_d { foreach (d[k]) { d[k] < top; if (k > 0) d[k] > d[k-1]; } }
    constraint c_f { foreach (f[k]) f[k] inside {[10:20]}; }
    constraint c_u { unique {f}; }
    constraint c_i { foreach (i[k]) i[k] inside {[-5:5]}; }
  endclass
  class lit; rand int n; constraint k { n == 4; } endclass
  initial begin
    pkt p = new; lit l = new; int good, sizes[int];
    repeat (100) begin
      if (!p.randomize()) $display("failed");
      good = p.d.size() == p.len && p.len inside {[2:6]} && p.q.size() inside {[1:3]} && p.i.size() == 3;
      foreach (p.d[k]) if (p.d[k] >= 100 || (k > 0 && p.d[k] <= p.d[k-1])) good = 0;
      foreach (p.f[k]) begin if (!(p.f[k] inside {[10:20]})) good = 0; for (int j = 0; j < k; j++) if (p.f[j] == p.f[k]) good = 0; end
      foreach (p.i[k]) if (p.i[k] < -5 || p.i[k] > 5) good = 0;
      if (!good) $display("bad: %p", p.d);
      sizes[p.d.size()] = 1;
    end
    $display("sizes seen: %0d", sizes.size());
    void'(p.randomize() with { d.size() == 3; foreach (d[k]) d[k] > 50; });
    $display("%0d %0d %0d", p.d.size(), p.d[0] > 50, p.d[2] > p.d[1]);
    $display("%0d", p.randomize() with { len == 9; });
    l.n = 1; l.rand_mode(0); $display("%0d", l.randomize());
    l.k.constraint_mode(0); $display("%0d %0d", l.randomize(), l.n);
    l.rand_mode(1); l.k.constraint_mode(1); $display("%0d %0d", l.randomize(), l.n);
    $finish;
  end
endmodule
