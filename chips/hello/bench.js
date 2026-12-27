// UVM without a chip, for the first UVM lessons. Each lesson brings its own test.
(FS.BENCH ??= {}).hello = {
  files: ['chips/hello/hello_pkg.sv', 'chips/hello/top.sv'], includes: [], uvm: true, top: 'top',
};
