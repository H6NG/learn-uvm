module t;
  logic [7:0] a, b; logic [8:0] s9; logic signed [7:0] sa, sb; int i, j; logic [15:0] w; logic [3:0] n; longint L; logic [63:0] q; logic [99:0] big;
  bit [2:0] sh; byte by; integer x4; logic c;
  function automatic [7:0] rev(input [7:0] v); for (int k = 0; k < 8; k++) rev[k] = v[7-k]; endfunction
  function automatic int fact(input int n); if (n <= 1) return 1; return n * fact(n - 1); endfunction
  initial begin
    a = 200; b = 100; s9 = a + b; $display("%0d %0d %0d", a + b, s9, (a + b) >> 1); a = a + b; $display("%0d", a);
    sa = -5; sb = 3; $display("%0d %0d %0d %0d", sa * sb, sa / sb, sa % sb, sa >>> 1); $display("%0d %0d", sa >> 1, sa < sb); $display("%0d", $unsigned(sa) < sb);
    i = -7; j = 2; $display("%0d %0d %0d %0d", i / j, i % j, i >>> 1, i ** 2); $display("%d|%5d|%05d|%-5d|", i, j, j, j);
    a = 8'hA5; $display("%h %b %o %d %0h", a, a, a, a, a); $display("%b %b %b %b", &a, |a, ^a, ~a); $display("%h %h %h", a[7:4], a[3 -: 2], a[2 +: 4]);
    a[3:0] = 4'hC; a[7] = 0; $display("%h", a); {c, a} = 9'h1F3; $display("%b %h", c, a); $display("%h", {a, 4'h9, {2{2'b10}}});
    w = 16'h1234; $display("%h %h %h", w << 4, w >> 4, {w[7:0], w[15:8]}); n = 4'b10x1; $display("%b %h %d", n, n, n); $display("%b %b %b", n & 4'b0011, n | 4'b1100, n ^ 4'b1111);
    $display("%b %b %b %b", n == 4'b1001, n === 4'b10x1, n != 4'b0001, n !== 4'b10x1); $display("%b", n + 1); if (n[1]) $display("taken"); else $display("not taken"); $display("%b", 1'bx ? 4'b1100 : 4'b1010);
    L = 64'h7FFF_FFFF_FFFF_FFFF; $display("%0d %0d", L, L + 1); q = 64'hDEAD_BEEF_0123_4567; $display("%h %h %0d", q >> 8, q[47:16], q); big = 100'hF_0000_0000_0000_0000_0000_0001; $display("%h %h", big, big << 3);
    $display("%0d %0d %0d", rev(8'h01), rev(8'h35), fact(7)); by = 200; $display("%0d", by); x4 = 'x; $display("%0d %b", x4, x4 == 0); $display("%0d %0d", $clog2(17), $bits(w)); $display("%0d %0d", 7 / 0 === 'x, 8'd255 + 8'd1);
    sh = 5; $display("%0d %0d", 8'd3 << sh, 1 << sh); $display("%s %s", "hi", "there"); $display("%c%c", 72, 105); $display("%t|%0t", $time, $time); $display("a%%b"); $display("%x %X", 8'hab, 8'hab);
    $display("%0d", (a > 3) ? 10 : 20); $display("%0d %0d", '1, 16'(8'hFF)); $display("%0d", signed'(8'hFF)); w = '1; $display("%h", w); $display("%b", 4'sb1000 >>> 2); $display("%0d", -8'sd128 / 8'sd1); $display("%0d", 5 - 8'd6); $display("%h", 12'(5 - 8'd6));
  end
endmodule
