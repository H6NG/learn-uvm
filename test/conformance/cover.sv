// Covergroups and clocking blocks, checked against Verilator.
interface bif (input logic clk);
  logic [7:0] d; logic v, w;
  clocking cb @(posedge clk); default input #1step output #1; input d; output v; endclocking
  clocking mon @(posedge clk); input d, v, w; endclocking
  modport tb (clocking cb, input clk);
endinterface
package p;
  typedef enum logic [1:0] {A, B, C, D} e_t;
  class cov;
    e_t op; bit [7:0] x; bit en; int s;
    covergroup cg;
      option.per_instance = 1;
      op_cp: coverpoint op;
      x_cp: coverpoint x { bins zero = {0}; bins low = {[1:99]}; bins hi[2] = {[100:200]}; bins top = {[201:$]}; ignore_bins no = {150}; }
      ox: cross op_cp, x_cp { ignore_bins z = binsof(op_cp) intersect {D}; }
    endgroup
    covergroup tr; t: coverpoint op { bins ab = (A => B); bins each[] = {A, C}; bins aab = (A => A => B); bins set = (A, B => C, D); } endgroup
    covergroup sm with function sample(bit [3:0] k, bit q);
      k_cp: coverpoint k iff (en) { bins b[] = {[0:3]}; bins rest = default; }
      q_cp: coverpoint q; kq: cross k_cp, q_cp { ignore_bins a = binsof(k_cp) intersect {[0:1]} && binsof(q_cp) intersect {1}; }
    endgroup
    covergroup autos; s_cp: coverpoint s { bins neg = {[$:-1]}; bins zero = {0}; bins pos = {[1:$]}; } x: coverpoint x; endgroup
    covergroup twice; option.at_least = 2; o: coverpoint op; endgroup
    function new(); cg = new(); tr = new(); sm = new(); autos = new(); twice = new(); endfunction
  endclass
endpackage
module automatic t;
  import p::*;
  logic clk = 0; always #5 clk = ~clk;
  bif i (clk); virtual bif v; always @(posedge clk) i.d <= i.d + 1;
  initial begin
    cov c = new(); c.en = 1;
    for (int k = 0; k < 40; k++) begin
      c.op = e_t'((k * k + k / 3) % 4); c.x = k * 37; c.s = k - 5; c.en = k % 3 != 0;
      c.cg.sample(); c.tr.sample(); c.sm.sample(k % 7, k % 2); c.autos.sample(); if (k < 5) c.twice.sample();
      if (k % 4 == 0) $display("%0d: %0.2f %0.2f %0.2f %0.2f | %0.2f | %0.2f %0.2f | %0.2f | %0.2f", k, c.cg.get_inst_coverage(), c.cg.op_cp.get_inst_coverage(), c.cg.x_cp.get_inst_coverage(), c.cg.ox.get_inst_coverage(), c.tr.get_inst_coverage(), c.sm.k_cp.get_inst_coverage(), c.sm.kq.get_inst_coverage(), c.autos.get_inst_coverage(), c.twice.get_inst_coverage());
    end
  end
  initial begin
    i.d = 0; i.v = 0; i.w = 0; v = i;
    @(v.cb); $display("%0t cb %0d raw %0d", $time, v.cb.d, v.d); v.cb.v <= 1; #2 $display("%0t v=%b", $time, v.v);
    repeat (2) @(v.cb); $display("%0t cb %0d raw %0d", $time, v.cb.d, v.d);
    #3 v.cb.v <= 0; $display("%0t v=%b", $time, v.v); @(posedge clk); #2 $display("%0t v=%b", $time, v.v);
    @(v.mon iff v.mon.d == 6); $display("%0t six, raw %0d", $time, v.d); i.w <= 1; @(v.mon); $display("w=%b", v.mon.w); @(v.mon); $display("w=%b", v.mon.w); $finish;
  end
endmodule
