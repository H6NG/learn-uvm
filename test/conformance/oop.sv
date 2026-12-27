// Class features. Icarus can't run these, so this file is checked against Verilator.
package p;
  virtual class shape; static int made; protected string n; function new(string n = "s"); this.n = n; made++; endfunction pure virtual function int area(); virtual function string show(); return $sformatf("%s:%0d", n, area()); endfunction function string plain(); return "base"; endfunction endclass
  class sq extends shape; int s; function new(int s); super.new("sq"); this.s = s; endfunction virtual function int area(); return s * s; endfunction function string plain(); return "sq"; endfunction endclass
  class big_sq extends sq; int extra = 5; function new(); super.new(10); extra += s; endfunction virtual function int area(); return super.area() + extra; endfunction endclass
  class stack #(type T = int, int MAX = 2); local T q[$]; static int pushes; function bit push(T v); if (q.size() >= MAX) return 0; q.push_back(v); pushes++; return 1; endfunction function T pop(); return q.pop_back(); endfunction function int size(); return q.size(); endfunction endclass
  class node; int v; node next; function new(int v, node next = null); this.v = v; this.next = next; endfunction endclass
  typedef enum { RED, GREEN = 5, BLUE } color_e;
endpackage
module automatic t; import p::*;
  task automatic worker(int id, int d, ref int total); #d total += id; $display("w%0d @%0t", id, $time); endtask
  function automatic void swap(inout int x, inout int y); int z = x; x = y; y = z; endfunction
  int total = 0;
  initial begin
    shape s; sq q; big_sq b; stack #(string, 3) st = new; stack #(int) si = new; node l; int m[string]; int im[int]; int qi[$] = '{5, 1, 4, 2, 3}; int d[]; int r[$]; color_e c; string str; mailbox #(int) mb = new(2); semaphore sem = new(1); int x = 1, y = 2; bit ok; event e;
    q = new(4); s = q; $display("%s %s %s", s.show(), s.plain(), q.plain()); b = new; s = b; $display("%s made=%0d", s.show(), shape::made); ok = $cast(q, s); $display("%0d %0d", ok, q.s); s = q; q = new(3); s = q; ok = $cast(b, s); $display("%0d", ok);
    void'(st.push("a")); void'(st.push("b")); void'(st.push("c")); $display("%0d %s %0d", st.push("d"), st.pop(), st.size()); $display("%0d %0d %0d", si.push(1), si.push(2), si.push(3)); $display("%0d %0d", stack#(string, 3)::pushes, stack#(int)::pushes);
    for (int i = 0; i < 3; i++) l = new(i, l); while (l != null) begin $write("%0d ", l.v); l = l.next; end $display("");
    m["b"] = 2; m["a"] = 1; m["c"] = 3; m.delete("b"); foreach (m[k]) $display("%s=%0d", k, m[k]); $display("%0d %0d %0d", m.exists("a"), m.exists("b"), m.num()); im[3] = 1; im[7] = 2; im[0] = 3; foreach (im[k]) $write("%0d ", k); $display("");
    qi.sort(); foreach (qi[i]) $write("%0d ", qi[i]); $display(""); r = qi.find with (item > 2); $display("%0d %0d %0d", r.size(), qi.sum(), qi[$]); qi.push_front(9); qi.insert(2, 77); qi.delete(0); foreach (qi[i]) $write("%0d ", qi[i]); $display(""); r = qi.find_index with (item == 77); $display("%0d", r[0]); r = qi.max(); $display("%0d", r[0]); $display("%0d", qi.sum() with (item > 2 ? 1 : 0));
    d = new[3]; foreach (d[i]) d[i] = i * i; d = new[5](d); $display("%0d %0d %0d", d.size(), d[2], d[4]); c = RED; c = c.next(); $display("%s %0d %s", c.name(), c, c.last().name()); str = {"ab", "cd"}; $display("%0d %s %s %0d", str.len(), str.toupper(), str.substr(1, 2), str == "abcd"); swap(x, y); $display("%0d %0d", x, y);
    fork worker(1, 5, total); worker(2, 3, total); join $display("total=%0d", total);
    fork begin for (int i = 0; i < 4; i++) begin mb.put(i); $display("put%0d @%0t", i, $time); end end begin int v; repeat (4) begin #2 mb.get(v); $display("get%0d @%0t", v, $time); end end join
    for (int i = 0; i < 3; i++) fork automatic int k = i; begin sem.get(1); #2 $display("k%0d @%0t", k, $time); sem.put(1); end join_none wait fork; $display("all @%0t", $time);
    fork begin #4 ->e; end begin @e $display("event @%0t", $time); end join fork begin : f fork #50 $display("never"); #1 $display("first"); join_any disable fork; end join $display("end @%0t", $time); $finish;
  end
endmodule
