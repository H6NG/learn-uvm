// The register model: what the timer's registers are called, where they are, and how they behave.
class ctrl_reg extends uvm_reg;
  `uvm_object_utils(ctrl_reg)
  rand uvm_reg_field enable, periodic, irq_en;

  function new(string name = "ctrl_reg");
    super.new(name, 32, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    enable   = uvm_reg_field::type_id::create("enable");
    //[[
    periodic = uvm_reg_field::type_id::create("periodic");
    irq_en   = uvm_reg_field::type_id::create("irq_en");
    //]]
    //               parent size lsb access volatile reset has_reset is_rand individually_accessible
    enable.configure  (this, 1,  0,  "RW",  0,       0,    1,        1,      0);
    //[[
    periodic.configure(this, 1,  1,  "RW",  0,       0,    1,        1,      0);
    irq_en.configure  (this, 1,  2,  "RW",  0,       0,    1,        1,      0);
    //| // periodic (bit 1) and irq_en (bit 2) are missing
    //]]
  endfunction
endclass

class load_reg extends uvm_reg;
  `uvm_object_utils(load_reg)
  rand uvm_reg_field value;

  function new(string name = "load_reg");
    super.new(name, 32, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    value = uvm_reg_field::type_id::create("value");
    value.configure(this, 16, 0, "RW", 0, 'h64, 1, 1, 0);
  endfunction
endclass

// volatile is 1: the chip changes this one on its own, so mirror() doesn't compare it.
class count_reg extends uvm_reg;
  `uvm_object_utils(count_reg)
  rand uvm_reg_field value;

  function new(string name = "count_reg");
    super.new(name, 32, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    value = uvm_reg_field::type_id::create("value");
    value.configure(this, 16, 0, "RO", 1, 0, 1, 0, 0);
  endfunction
endclass

// volatile again: the chip sets expired by itself.
class status_reg extends uvm_reg;
  `uvm_object_utils(status_reg)
  rand uvm_reg_field expired;

  function new(string name = "status_reg");
    super.new(name, 32, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    expired = uvm_reg_field::type_id::create("expired");
    expired.configure(this, 1, 0, "W1C", 1, 0, 1, 0, 0);
  endfunction
endclass

class scratch_reg extends uvm_reg;
  `uvm_object_utils(scratch_reg)
  rand uvm_reg_field value;

  function new(string name = "scratch_reg");
    super.new(name, 32, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    value = uvm_reg_field::type_id::create("value");
    value.configure(this, 32, 0, "RW", 0, 0, 1, 1, 0);
  endfunction
endclass

// All registers together, and the map with their addresses.
class timer_regs extends uvm_reg_block;
  `uvm_object_utils(timer_regs)
  rand ctrl_reg    ctrl;
  rand load_reg    load;
  rand count_reg   count;
  rand status_reg  status;
  rand scratch_reg scratch;

  function new(string name = "timer_regs");
    super.new(name, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    ctrl    = ctrl_reg::type_id::create("ctrl");
    load    = load_reg::type_id::create("load");
    count   = count_reg::type_id::create("count");
    status  = status_reg::type_id::create("status");
    scratch = scratch_reg::type_id::create("scratch");

    ctrl.configure(this);     ctrl.build();
    load.configure(this);     load.build();
    count.configure(this);    count.build();
    status.configure(this);   status.build();
    scratch.configure(this);  scratch.build();

    default_map = create_map("default_map", 0, 4, UVM_LITTLE_ENDIAN);   // starts at address 0, 4 bytes wide
    //[[
    default_map.add_reg(ctrl,    'h00, "RW");
    //]]
    default_map.add_reg(load,    'h04, "RW");
    default_map.add_reg(count,   'h08, "RO");
    default_map.add_reg(status,  'h0c, "RW");
    default_map.add_reg(scratch, 'h10, "RW");
    lock_model();             // from here on, nothing can be added
  endfunction
endclass
