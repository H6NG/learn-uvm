typedef bit [`KEY_BITS-1:0] key_t;   // a secret key for this chip

// Values go in, and come out in the same order.
//[[
//| class box;
//|   int items[$];
//|
//|   function void put(int item);
//|     items.push_back(item);
//|   endfunction
//|
//|   function int get();
//|     return items.pop_front();
//|   endfunction
//| endclass
class box #(type T = int);
  T items[$];

  function void put(T item);
    items.push_back(item);
  endfunction

  function T get();
    return items.pop_front();
  endfunction
endclass
//]]

module tb;
  //[[
  //| box temps;   // temperatures, can be below zero
  //| box keys;    // secret keys, `KEY_BITS bits wide
  box #(int)   temps;   // temperatures, can be below zero
  box #(key_t) keys;    // secret keys, `KEY_BITS bits wide
  //]]
  key_t key;

  initial begin
    temps = new;
    keys  = new;

    for (int i = 1; i <= 3; i++) begin
      #10;
      key = (key_t'(1) << (`KEY_BITS - 1)) + i;   // a 1 at the far left, and i
      $display("in:  temperature %0d, key %0h", 10 - 10 * i, key);
      temps.put(10 - 10 * i);
      keys.put(key);
    end

    repeat (3) begin
      #10;
      $display("out: temperature %0d, key %0h", temps.get(), keys.get());
    end
    $finish;
  end
endmodule
