// A small chip with registers, and tests for the register layer.
// run.mjs runs every test here, and real.mjs runs the same file on the real UVM library and compares the logs.

interface bus_if (input logic clk);
  logic        rst, valid, write, err;
  logic [7:0]  addr;
  logic [31:0] wdata, rdata;
endinterface

// 00 CTRL    RW   en[0] irq_en[1] prescale[15:8]=4
// 04 LOAD    RW   value[31:0]='h64
// 08 COUNT   RO   counts up while en is 1
// 0c STATUS  W1C  expired[0]=1 overrun[1]=1
// 10 EVENTS  RC   seen[7:0]=5a       (16 bits wide, upper half reads as 0)
// 18 WIDE    RW   64 bits, so two bus accesses (18 and 1c)
// 20 TX / RX      write-only and read-only at the same address
// Anything else answers with err. +BUG=... breaks something.
module chip (bus_if bus);
  logic [31:0] ctrl, load, count;
  logic [1:0]  status;
  logic [7:0]  events, tx;
  logic [63:0] wide;
  string bug = "";
  initial void'($value$plusargs("BUG=%s", bug));

  always @(posedge bus.clk)
    if (bus.rst) begin
      ctrl <= bug == "RESET" ? 32'h300 : 32'h400;
      load <= 32'h64; count <= 0; status <= 3; events <= 8'h5a; wide <= 64'h1122334455667788; tx <= 0;
    end
    else begin
      if (ctrl[0]) count <= count + 1;
      if (bus.valid && bus.write) case (bus.addr)
        8'h00: ctrl <= bus.wdata & (bug == "STUCK" ? 32'h0000_fe03 : 32'h0000_ff03);
        8'h04: load <= bus.wdata;
        8'h08: if (bug == "COUNT") count <= bus.wdata;
        8'h0c: status <= bug == "W1C" ? bus.wdata[1:0] : status & ~bus.wdata[1:0];
        8'h18: wide[31:0]  <= bus.wdata;
        8'h1c: wide[63:32] <= bus.wdata;
        8'h20: tx <= bus.wdata[7:0];
        default: ;
      endcase
      if (bus.valid && !bus.write && bus.addr == 8'h10 && bug != "RC") events <= 0;
    end

  always_comb begin
    bus.err = 0;
    case (bus.addr)
      8'h00: bus.rdata = ctrl;
      8'h04: bus.rdata = load;
      8'h08: bus.rdata = count;
      8'h0c: bus.rdata = {30'b0, status};
      8'h10: bus.rdata = {24'b0, events};
      8'h18: bus.rdata = wide[31:0];
      8'h1c: bus.rdata = wide[63:32];
      8'h20: bus.rdata = {24'b0, ~tx};
      default: begin bus.rdata = 0; bus.err = 1; end
    endcase
  end
endmodule

package tb_pkg;
  import uvm_pkg::*;
  `include "uvm_macros.svh"

  // ---------------------------------------------------------------- bus agent

  class bus_item extends uvm_sequence_item;
    `uvm_object_utils(bus_item)
    rand bit        write;
    rand bit [7:0]  addr;
    rand bit [31:0] data;
    bit err;
    function new(string name = "bus_item"); super.new(name); endfunction
    virtual function string convert2string(); return $sformatf("%s %h data=%h err=%b", write ? "write" : "read", addr, data, err); endfunction
  endclass

  class bus_driver extends uvm_driver #(bus_item);
    `uvm_component_utils(bus_driver)
    virtual bus_if vif;
    bit send_response;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task run_phase(uvm_phase phase);
      vif.valid <= 0;
      @(negedge vif.rst);
      forever begin
        seq_item_port.get_next_item(req);
        @(negedge vif.clk);
        vif.valid <= 1;
        vif.write <= req.write;
        vif.addr  <= req.addr;
        vif.wdata <= req.data;
        @(posedge vif.clk);
        if (send_response) begin
          rsp = bus_item::type_id::create("rsp");
          rsp.set_id_info(req);
          rsp.write = req.write; rsp.addr = req.addr; rsp.data = req.write ? req.data : vif.rdata; rsp.err = vif.err;
          seq_item_port.item_done(rsp);
        end
        else begin
          if (!req.write) req.data = vif.rdata;
          req.err = vif.err;
          seq_item_port.item_done();
        end
        vif.valid <= 0;
      end
    endtask
  endclass

  class bus_monitor extends uvm_monitor;
    `uvm_component_utils(bus_monitor)
    virtual bus_if vif;
    uvm_analysis_port #(bus_item) ap;
    function new(string name, uvm_component parent); super.new(name, parent); ap = new("ap", this); endfunction
    virtual task run_phase(uvm_phase phase);
      bus_item t;
      forever begin
        @(posedge vif.clk);
        if (!vif.rst && vif.valid) begin
          t = bus_item::type_id::create("seen");
          t.write = vif.write; t.addr = vif.addr; t.data = vif.write ? vif.wdata : vif.rdata; t.err = vif.err;
          `uvm_info("BUS", t.convert2string(), UVM_LOW)
          ap.write(t);
        end
      end
    endtask
  endclass

  class bus_agent extends uvm_agent;
    `uvm_component_utils(bus_agent)
    uvm_sequencer #(bus_item) sequencer;
    bus_driver driver;
    bus_monitor monitor;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void build_phase(uvm_phase phase);
      super.build_phase(phase);
      sequencer = uvm_sequencer #(bus_item)::type_id::create("sequencer", this);
      driver = bus_driver::type_id::create("driver", this);
      monitor = bus_monitor::type_id::create("monitor", this);
    endfunction
    virtual function void connect_phase(uvm_phase phase);
      driver.seq_item_port.connect(sequencer.seq_item_export);
      if (!uvm_config_db #(virtual bus_if)::get(this, "", "vif", driver.vif)) `uvm_fatal("NOVIF", "no interface")
      monitor.vif = driver.vif;
    endfunction
  endclass

  // Talks to the bus directly, behind the register model's back.
  class raw_write_seq extends uvm_sequence #(bus_item);
    `uvm_object_utils(raw_write_seq)
    bit [7:0] addr; bit [31:0] data;
    function new(string name = "raw_write_seq"); super.new(name); endfunction
    virtual task body();
      req = bus_item::type_id::create("req");
      start_item(req);
      req.write = 1; req.addr = addr; req.data = data;
      finish_item(req);
    endtask
  endclass

  // ---------------------------------------------------------------- adapter

  class bus_adapter extends uvm_reg_adapter;
    `uvm_object_utils(bus_adapter)
    function new(string name = "bus_adapter"); super.new(name); endfunction
    virtual function uvm_sequence_item reg2bus(const ref uvm_reg_bus_op rw);
      bus_item t = bus_item::type_id::create("t");
      t.write = rw.kind == UVM_WRITE;
      t.addr = rw.addr;
      t.data = rw.data;
      `uvm_info("REG2BUS", $sformatf("%s addr=%0h data=%0h n_bits=%0d byte_en=%b", rw.kind.name(), rw.addr, rw.data, rw.n_bits, rw.byte_en), UVM_HIGH)
      return t;
    endfunction
    virtual function void bus2reg(uvm_sequence_item bus_item, ref uvm_reg_bus_op rw);
      tb_pkg::bus_item t;
      if (!$cast(t, bus_item)) begin `uvm_fatal("CAST", "not a bus_item") return; end
      rw.kind = t.write ? UVM_WRITE : UVM_READ;
      rw.addr = t.addr;
      rw.data = t.data;
      rw.status = t.err ? UVM_NOT_OK : UVM_IS_OK;
    endfunction
  endclass

  // ---------------------------------------------------------------- register model

  class ctrl_reg extends uvm_reg;
    `uvm_object_utils(ctrl_reg)
    rand uvm_reg_field en, irq_en, prescale;
    function new(string name = "ctrl_reg"); super.new(name, 32, UVM_NO_COVERAGE); endfunction
    virtual function void build();
      en       = uvm_reg_field::type_id::create("en");
      irq_en   = uvm_reg_field::type_id::create("irq_en");
      prescale = uvm_reg_field::type_id::create("prescale");
      prescale.configure(this, 8, 8, "RW", 0, 8'h04, 1, 1, 1); // not in bit order, on purpose
      en.configure(this, 1, 0, "RW", 0, 1'b0, 1, 1, 0);
      irq_en.configure(this, 1, 1, "RW", 0, 1'b0, 1, 1, 0);
    endfunction
    constraint small_prescale { prescale.value inside {[1:3]}; }
  endclass

  // One field, any size and policy.
  class one_reg extends uvm_reg;
    `uvm_object_utils(one_reg)
    rand uvm_reg_field f;
    function new(string name = "one_reg", int unsigned n_bits = 32); super.new(name, n_bits, UVM_NO_COVERAGE); endfunction
    virtual function void build(string field_name, int unsigned size, string access, bit volatile, uvm_reg_data_t reset);
      f = uvm_reg_field::type_id::create(field_name);
      f.configure(this, size, 0, access, volatile, reset, 1, 1, 1);
    endfunction
    protected virtual function void sample(uvm_reg_data_t data, uvm_reg_data_t byte_en, bit is_read, uvm_reg_map map);
      `uvm_info("SAMPLE", $sformatf("%s %s %0h via %s", get_name(), is_read ? "read" : "write", data, map.get_name()), UVM_HIGH)
    endfunction
  endclass

  class status_reg extends uvm_reg;
    `uvm_object_utils(status_reg)
    rand uvm_reg_field expired, overrun;
    function new(string name = "status_reg"); super.new(name, 32, UVM_NO_COVERAGE); endfunction
    virtual function void build();
      expired = uvm_reg_field::type_id::create("expired");
      overrun = uvm_reg_field::type_id::create("overrun");
      expired.configure(this, 1, 0, "W1C", 0, 1'b1, 1, 0, 0);
      overrun.configure(this, 1, 1, "W1C", 0, 1'b1, 1, 0, 0);
    endfunction
    virtual task post_write(uvm_reg_item rw);
      `uvm_info("HOOK", $sformatf("post_write %0h %s", rw.get_value(0), rw.get_status() == UVM_IS_OK ? "ok" : "not ok"), UVM_LOW)
    endtask
  endclass

  class chip_regs extends uvm_reg_block;
    `uvm_object_utils(chip_regs)
    rand ctrl_reg ctrl;
    rand one_reg load, count, events, wide, tx, rx;
    rand status_reg status;
    bit no_lock, no_share;
    function new(string name = "chip_regs"); super.new(name, UVM_NO_COVERAGE); endfunction
    function one_reg make(string name, string field_name, int unsigned n_bits, int unsigned size, string access, bit volatile, uvm_reg_data_t reset);
      one_reg r = new(name, n_bits);
      r.configure(this, null, "");
      r.build(field_name, size, access, volatile, reset);
      return r;
    endfunction
    virtual function void build();
      ctrl = ctrl_reg::type_id::create("ctrl");
      ctrl.configure(this);
      ctrl.build();
      load   = make("load", "value", 32, 32, "RW", 0, 'h64);
      count  = make("count", "value", 32, 32, "RO", 1, 0);
      status = status_reg::type_id::create("status");
      status.configure(this);
      status.build();
      events = make("events", "seen", 16, 8, "RC", 0, 'h5a);
      wide   = make("wide", "value", 64, 64, "RW", 0, 64'h1122334455667788);
      if (!no_share) begin
        tx   = make("tx", "data", 8, 8, "WO", 0, 0);
        rx   = make("rx", "data", 8, 8, "RO", 0, 8'hff);
      end
      default_map = create_map("default_map", 0, 4, UVM_LITTLE_ENDIAN);
      default_map.add_reg(ctrl,   'h00, "RW");
      default_map.add_reg(load,   'h04, "RW");
      default_map.add_reg(count,  'h08, "RO");
      default_map.add_reg(status, 'h0c, "RW");
      default_map.add_reg(events, 'h10, "RW");
      default_map.add_reg(wide,   'h18, "RW");
      if (!no_share) begin
        default_map.add_reg(tx,   'h20, "WO");
        default_map.add_reg(rx,   'h20, "RO");
      end
      if (!no_lock) lock_model();
    endfunction
  endclass

  // ---------------------------------------------------------------- base test

  virtual class base_test extends uvm_test;
    bus_agent agent;
    bus_adapter adapter;
    chip_regs regs;
    uvm_reg_predictor #(bus_item) predictor;
    uvm_status_e status;
    uvm_reg_data_t v;

    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function bit use_predictor(); return 0; endfunction
    virtual function void build_phase(uvm_phase phase);
      super.build_phase(phase);
      agent = bus_agent::type_id::create("agent", this);
      adapter = bus_adapter::type_id::create("adapter");
      regs = chip_regs::type_id::create("regs");
      regs.build();
      regs.reset();
      if (use_predictor()) predictor = uvm_reg_predictor #(bus_item)::type_id::create("predictor", this);
    endfunction
    virtual function void connect_phase(uvm_phase phase);
      regs.default_map.set_sequencer(agent.sequencer, adapter);
      regs.default_map.set_auto_predict(!use_predictor());
      if (use_predictor()) begin
        predictor.map = regs.default_map;
        predictor.adapter = adapter;
        agent.monitor.ap.connect(predictor.bus_in);
      end
    endfunction

    function void show(string what, uvm_reg r);
      uvm_reg_field fields[$];
      string s;
      r.get_fields(fields);
      foreach (fields[i]) if (!fields[i].is_volatile()) s = {s, $sformatf(" %s=%0h/%0h", fields[i].get_name(), fields[i].get(), fields[i].get_mirrored_value())};
      `uvm_info("SHOW", $sformatf("%s: %s desired/mirrored%s, needs_update=%0d", what, r.get_name(), s, r.needs_update()), UVM_LOW)
    endfunction
    function void got(string what); `uvm_info("GOT", $sformatf("%s: %0h %s", what, v, status.name()), UVM_LOW) endfunction
    task raw(bit [7:0] addr, bit [31:0] data);
      raw_write_seq s = raw_write_seq::type_id::create("raw");
      s.addr = addr; s.data = data;
      s.start(agent.sequencer);
    endtask
    virtual task run_phase(uvm_phase phase);
      phase.raise_objection(this);
      go();
      #20;
      phase.drop_objection(this);
    endtask
    pure virtual task go();
  endclass

  // ---------------------------------------------------------------- the tests

  // Everyday calls. The same steps run with auto-predict and with a predictor.
  class auto_test extends base_test;
    `uvm_component_utils(auto_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      uvm_reg_field f;
      show("start", regs.ctrl);
      regs.ctrl.write(status, 'h0303);              show("after write", regs.ctrl);
      regs.ctrl.read(status, v);                    got("ctrl"); show("after read", regs.ctrl);
      regs.ctrl.prescale.set('h2a);                 show("after set", regs.ctrl);
      `uvm_info("STR", regs.ctrl.prescale.convert2string(), UVM_LOW)
      regs.ctrl.update(status);                     show("after update", regs.ctrl);
      regs.ctrl.update(status);                     show("nothing to do", regs.ctrl);
      regs.ctrl.mirror(status, UVM_CHECK);          show("after mirror", regs.ctrl);
      regs.ctrl.write(status, 'hffff_0100);         show("reserved bits", regs.ctrl);
      regs.ctrl.mirror(status, UVM_CHECK);          show("mirror sees them", regs.ctrl);

      regs.status.mirror(status, UVM_CHECK);        show("after mirror", regs.status);
      regs.status.write(status, 1);                 show("cleared expired", regs.status);
      regs.status.mirror(status, UVM_CHECK);
      regs.status.set(2);                           show("set W1C", regs.status);
      regs.status.update(status);                   show("updated W1C", regs.status);
      regs.status.read(status, v);                  got("status");

      regs.count.read(status, v);                   got("count");
      regs.count.write(status, 'h55);               got("count written");
      `uvm_info("VOL", $sformatf("%0h", regs.count.get_mirrored_value()), UVM_LOW)
      regs.count.mirror(status, UVM_CHECK);

      show("before", regs.events);
      regs.events.read(status, v);                  got("events"); show("read clears", regs.events);
      regs.events.read(status, v);                  got("events again");

      regs.wide.read(status, v);                    got("wide");
      regs.wide.write(status, 64'hdead_beef_0123_4567);
      regs.wide.mirror(status, UVM_CHECK);          show("wide", regs.wide);

      regs.tx.write(status, 'h0f);                  show("tx", regs.tx);
      regs.rx.read(status, v);                      got("rx"); show("rx", regs.rx);
      regs.tx.read(status, v);                      `uvm_info("GOT", {"tx ", status.name()}, UVM_LOW)
      regs.rx.write(status, 1);                     `uvm_info("GOT", {"rx ", status.name()}, UVM_LOW)

      regs.load.set('h77);
      regs.ctrl.irq_en.set(1);
      regs.update(status);                          show("block update", regs.load); show("block update", regs.ctrl);
      `uvm_info("ORDER", "mirror the whole block", UVM_LOW)
      regs.ctrl.write(status, 'h0200);              // stop the counter
      regs.load.mirror(status, UVM_CHECK);

      void'(regs.load.predict('h1234));             show("predicted", regs.load);
      regs.load.mirror(status, UVM_CHECK);          show("mirror was wrong", regs.load);
      regs.reset();                                 show("reset the model only", regs.load);
      `uvm_info("RESET", $sformatf("%0h %0h %0d", regs.load.get_reset(), regs.ctrl.get_reset(), regs.ctrl.has_reset()), UVM_LOW)

      f = regs.ctrl.get_field_by_name("en");        `uvm_info("NAME", f.get_full_name(), UVM_LOW)
      f = regs.ctrl.get_field_by_name("nope");
      `uvm_info("NAME", $sformatf("%0d", regs.get_reg_by_name("nope") == null), UVM_LOW)
      `uvm_info("NAME", regs.default_map.get_reg_by_offset('h1c).get_full_name(), UVM_LOW)
      `uvm_info("NAME", {regs.default_map.get_reg_by_offset('h20, 0).get_name(), regs.default_map.get_reg_by_offset('h20, 1).get_name()}, UVM_LOW)
      regs.load.set('h65);                          one_line(regs.load.convert2string());
                                                    one_line(regs.ctrl.convert2string());
    endtask
    function void one_line(string s); foreach (s[i]) if (s[i] == "\n") s.putc(i, 8'h7c); `uvm_info("STR", s, UVM_LOW) endfunction
  endclass

  // The model looks for the chip in the wrong place, so every access fails.
  // no_share: when a map holds registers that share an address, moving it makes the real library complain about itself.
  class address_test extends base_test;
    `uvm_component_utils(address_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void build_phase(uvm_phase phase);
      super.build_phase(phase);
      regs = chip_regs::type_id::create("moved");
      regs.no_share = 1;
      regs.build();
      regs.reset();
    endfunction
    virtual task go();
      `uvm_info("ADDR", $sformatf("%0h %0h", regs.wide.get_offset(), regs.wide.get_address()), UVM_LOW)
      regs.default_map.set_base_addr('h40);
      `uvm_info("ADDR", $sformatf("%0h %0h %0d", regs.wide.get_offset(), regs.wide.get_address(), regs.default_map.get_reg_by_offset('h44) == regs.load), UVM_LOW)
      regs.load.read(status, v);                    got("wrong base address");
      regs.load.write(status, 5);                   got("wrong base address");
      regs.load.mirror(status, UVM_CHECK);          show("nothing changed", regs.load);
      regs.load.set(9); regs.update(status);        got("update fails");
    endtask
  endclass

  class predictor_test extends auto_test;
    `uvm_component_utils(predictor_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function bit use_predictor(); return 1; endfunction
  endclass

  // Someone else writes on the bus. Auto-predict doesn't notice, a predictor does.
  class stale_test extends base_test;
    `uvm_component_utils(stale_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      raw('h04, 'h99);                              show("behind the model's back", regs.load);
      regs.load.mirror(status, UVM_CHECK);          show("after mirror", regs.load);
      raw('h0c, 1);                                 show("W1C behind the back", regs.status);
      regs.status.mirror(status, UVM_CHECK);
      raw('h1c, 'habcd);                            show("half of wide", regs.wide);
      raw('h18, 'h7);                               show("both halves", regs.wide);
      raw('h30, 'h7);
    endtask
  endclass
  class fresh_test extends stale_test;
    `uvm_component_utils(fresh_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function bit use_predictor(); return 1; endfunction
    virtual task go();
      super.go();
      raw('h1c, 'h1);                               // the other half never comes
    endtask
  endclass

  // check_on_read turns every read into a check.
  class check_test extends base_test;
    `uvm_component_utils(check_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      regs.default_map.set_check_on_read(1);
      regs.load.read(status, v);
      void'(regs.load.predict(1));
      regs.load.read(status, v);
      void'(regs.ctrl.prescale.predict(8'h11));
      regs.ctrl.read(status, v);
    endtask
  endclass
  class check_predictor_test extends check_test;
    `uvm_component_utils(check_predictor_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function bit use_predictor(); return 1; endfunction
  endclass

  // The built-in sequences, and a register sequence of our own.
  class my_reg_seq extends uvm_reg_sequence;
    `uvm_object_utils(my_reg_seq)
    function new(string name = "my_reg_seq"); super.new(name); endfunction
    virtual task body();
      uvm_status_e status;
      uvm_reg_data_t v;
      chip_regs regs;
      void'($cast(regs, model));
      write_reg(regs.load, status, 'h42);
      read_reg(regs.load, status, v);
      mirror_reg(regs.load, status, UVM_CHECK);
      regs.load.set('h43);
      update_reg(regs.load, status);
      regs.load.read(status, v, .parent(this));
      write_reg(null, status, 1);
      `uvm_info("MYSEQ", $sformatf("%0h %s", v, status.name()), UVM_LOW)
    endtask
  endclass
  class builtin_test extends base_test;
    `uvm_component_utils(builtin_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      uvm_reg_hw_reset_seq reset_seq = uvm_reg_hw_reset_seq::type_id::create("reset_seq");
      uvm_reg_bit_bash_seq bash_seq = uvm_reg_bit_bash_seq::type_id::create("bash_seq");
      my_reg_seq mine = my_reg_seq::type_id::create("mine");
      reset_seq.model = regs; reset_seq.start(agent.sequencer);
      bash_seq.model = regs; bash_seq.start(agent.sequencer);
      mine.model = regs; mine.start(agent.sequencer);
      reset_seq.model = null; reset_seq.start(agent.sequencer);
    endtask
  endclass
  class builtin_predictor_test extends builtin_test;
    `uvm_component_utils(builtin_predictor_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function bit use_predictor(); return 1; endfunction
  endclass

  // The driver answers with a separate response item.
  class response_test extends base_test;
    `uvm_component_utils(response_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void connect_phase(uvm_phase phase);
      super.connect_phase(phase);
      adapter.provides_responses = 1;
      agent.driver.send_response = 1;
    endfunction
    virtual task go();
      my_reg_seq mine = my_reg_seq::type_id::create("mine");
      repeat (12) regs.load.read(status, v);        // more than a response queue holds
      regs.wide.read(status, v);                    got("wide");
      regs.load.write(status, 'h31);
      regs.load.mirror(status, UVM_CHECK);          show("load", regs.load);
      mine.model = regs; mine.start(agent.sequencer);
    endtask
  endclass

  // Two threads use the same register at the same time, and set() during an access.
  class threads_test extends base_test;
    `uvm_component_utils(threads_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      uvm_reg_data_t w;
      uvm_status_e s1, s2;
      fork
        begin regs.load.write(s1, 'h11); regs.load.write(s1, 'h12); end
        begin #1; regs.load.read(s2, w); end
        begin #2; regs.load.mirror(s2, UVM_CHECK); end
        begin #3; regs.ctrl.write(s2, 'h100); end
      join
      `uvm_info("GOT", $sformatf("read %0h", w), UVM_LOW)
      show("after", regs.load);
      fork
        regs.load.write(s1, 'h21);
        begin #12; regs.load.f.set('h22); void'(regs.load.predict('h23)); void'(regs.load.f.predict('h24)); end
      join
      show("mixed", regs.load);
    endtask
  endclass

  // Reading and writing one field.
  class field_test extends base_test;
    `uvm_component_utils(field_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      regs.ctrl.en.write(status, 1);                show("en", regs.ctrl);
      regs.ctrl.prescale.write(status, 'h155);      show("prescale", regs.ctrl);
      regs.ctrl.prescale.read(status, v);           got("prescale");
      regs.ctrl.en.mirror(status, UVM_CHECK);
      regs.status.overrun.write(status, 1);         show("overrun", regs.status);
      regs.status.mirror(status, UVM_CHECK);
      regs.ctrl.en.set(2);                          show("too big", regs.ctrl);
    endtask
  endclass

  // Randomize registers one by one, then write them out.
  class random_test extends base_test;
    `uvm_component_utils(random_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      if (!regs.load.randomize()) `uvm_error("RND", "failed")
      if (regs.load.get() != regs.load.f.value || regs.load.get_mirrored_value() != 'h64) `uvm_error("RND", "only the desired value should change")
      if (!regs.load.f.randomize() with { value == 'h321; }) `uvm_error("RND", "failed")
      if (!regs.ctrl.en.randomize() with { value == 1; }) `uvm_error("RND", "failed")
      if (!regs.status.randomize()) `uvm_error("RND", "failed")
      show("randomized", regs.ctrl); show("randomized", regs.load); show("randomized", regs.status);
      regs.ctrl.update(status); regs.load.update(status);
      show("updated", regs.ctrl); show("updated", regs.load);
    endtask
  endclass

  // Constraints that reach into the fields: ctrl_reg has one of its own, and here are more from outside.
  class constraint_test extends base_test;
    `uvm_component_utils(constraint_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      repeat (20) begin
        if (!regs.ctrl.randomize()) `uvm_error("RND", "failed")
        if (!(regs.ctrl.prescale.get() inside {[1:3]}) || regs.ctrl.prescale.get() != regs.ctrl.prescale.value) `uvm_error("RND", "the constraint was ignored")
      end
      if (!regs.ctrl.randomize() with { en.value == 1; irq_en.value == 0; prescale.value == 2; }) `uvm_error("RND", "failed")
      show("randomized", regs.ctrl);
      regs.ctrl.update(status);
      show("updated", regs.ctrl);
    endtask
  endclass

  // Every access policy, seen through maps with every kind of rights. The model only, no bus.
  class policy_block extends uvm_reg_block;
    `uvm_object_utils(policy_block)
    one_reg r[$];
    uvm_reg_map rw, ro, wo;
    function new(string name = "policy_block"); super.new(name, UVM_NO_COVERAGE); endfunction
    virtual function void build();
      string all[25] = '{"RO","RW","RC","RS","WRC","WRS","WC","WS","WSRC","WCRS","W1C","W1S","W1T","W0C","W0S","W0T","W1SRC","W1CRS","W0SRC","W0CRS","WO","WOC","WOS","W1","WO1"};
      rw = create_map("rw", 0, 4, UVM_LITTLE_ENDIAN);
      ro = create_map("ro", 0, 4, UVM_LITTLE_ENDIAN);
      wo = create_map("wo", 0, 1, UVM_LITTLE_ENDIAN);
      foreach (all[i]) begin
        one_reg x = new({"r_", all[i]}, 16);
        x.configure(this);
        x.build(all[i], 8, all[i], 0, 8'h3c);
        rw.add_reg(x, 4 * i);
        ro.add_reg(x, 4 * i, "RO");
        wo.add_reg(x, 4 * i, "WO");
        r.push_back(x);
      end
      lock_model();
    endfunction
  endclass
  class policy_test extends base_test;
    `uvm_component_utils(policy_test)
    policy_block p;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      uvm_reg_map maps[$];
      p = policy_block::type_id::create("p");
      p.build();
      p.get_maps(maps);
      foreach (p.r[i]) begin
        one_reg r = p.r[i];
        maps = '{p.rw, p.ro, p.wo};
        foreach (maps[m]) begin
          r.reset();
          `uvm_info("POLICY", $sformatf("%s in %s acts as %s", r.get_name(), maps[m].get_name(), r.f.get_access(maps[m])), UVM_LOW)
          void'(r.predict('h0f, -1, UVM_PREDICT_WRITE, UVM_FRONTDOOR, maps[m])); show("write 0f", r);
          void'(r.predict('hf0, -1, UVM_PREDICT_WRITE, UVM_FRONTDOOR, maps[m])); show("write f0", r);
          void'(r.predict('ha5, -1, UVM_PREDICT_READ,  UVM_FRONTDOOR, maps[m])); show("read a5", r);
        end
        r.reset();
        r.set('h0f); show("set 0f", r);
        r.set('h33); show("set 33", r);
        void'(r.predict('h77)); show("direct 77", r);
        void'(r.f.predict('h78)); show("field 78", r);
        `uvm_info("STR", r.f.convert2string(), UVM_LOW)
      end
    endtask
  endclass

  // What the messages say when the model isn't set up properly.
  class mistakes_block extends uvm_reg_block;
    `uvm_object_utils(mistakes_block)
    one_reg a, b, c;
    ctrl_reg over;
    uvm_reg_field f, g;
    function new(string name = "mistakes_block"); super.new(name, UVM_NO_COVERAGE); endfunction
    virtual function void build();
      a = new("a", 8); a.configure(this); a.build("f", 8, "rw", 0, 0);
      b = new("b", 8); b.configure(this); b.build("f", 9, "RWX", 0, 0);
      c = new("c", 8); c.configure(null); c.build("f", 8, "RW", 0, 0);
      over = new("over"); over.configure(this); over.build();
      f = new("extra"); f.configure(over, 3, 7, "RW", 0, 0, 0, 0, 0);
      g = new("empty"); g.configure(over, 0, 20, "RW", 0, 0, 0, 0, 0);
      default_map = create_map("m", 'h100, 4, UVM_LITTLE_ENDIAN);
      default_map.add_reg(a, 0);
      default_map.add_reg(a, 4);
      default_map.add_reg(b, 0);
      default_map.add_reg(c, 8);
      add_reg(a);
      lock_model();
      lock_model();
      add_reg(c);
      f.configure(over, 1, 30, "RW", 0, 0, 0, 0, 0);
    endfunction
  endclass
  class mistakes_test extends base_test;
    `uvm_component_utils(mistakes_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      uvm_reg_map none;
      mistakes_block m = mistakes_block::type_id::create("m");
      chip_regs loose = chip_regs::type_id::create("loose");
      m.build();
      m.over.write(status, 1); `uvm_info("GOT", status.name(), UVM_LOW)
      regs.ctrl.write(status, 1, .map(m.default_map)); `uvm_info("GOT", status.name(), UVM_LOW)
      `uvm_info("GOT", $sformatf("%0d", regs.get_map_by_name("nope") == null), UVM_LOW)
      m.default_map.set_sequencer(null, adapter);
      loose.no_lock = 1;
      loose.build();
      `uvm_info("GOT", $sformatf("%0d", loose.default_map.get_reg_by_offset(0) == null), UVM_LOW)
    endtask
  endclass

  // Nobody called lock_model().
  class unlocked_test extends base_test;
    `uvm_component_utils(unlocked_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void build_phase(uvm_phase phase);
      super.build_phase(phase);
      regs = chip_regs::type_id::create("unlocked");
      regs.no_lock = 1;
      regs.build();
      regs.reset();
    endfunction
    virtual task go();
      regs.load.write(status, 'h12);                got("write");
      regs.load.read(status, v);                    got("read");
    endtask
  endclass

  // Hooks can change an access or stop it, and the predictor tells its own listeners.
  class odd_reg extends one_reg;
    function new(string name, int unsigned n_bits); super.new(name, n_bits); endfunction
    virtual task pre_write(uvm_reg_item rw);
      if (rw.get_value(0) == 'hbad) rw.set_status(UVM_NOT_OK);
      else rw.set_value(rw.get_value(0) + 1);
    endtask
    virtual task post_read(uvm_reg_item rw); rw.set_value(rw.get_value(0) + 'h1000); endtask
  endclass
  class hook_test extends base_test;
    `uvm_component_utils(hook_test)
    uvm_analysis_imp #(uvm_reg_item, hook_test) imp;
    function new(string name, uvm_component parent); super.new(name, parent); imp = new("imp", this); endfunction
    virtual function bit use_predictor(); return 1; endfunction
    virtual function void connect_phase(uvm_phase phase); super.connect_phase(phase); predictor.reg_ap.connect(imp); endfunction
    virtual function void write(uvm_reg_item rw); `uvm_info("ITEM", rw.convert2string(), UVM_LOW) endfunction
    virtual task go();
      odd_reg odd = new("odd", 32);
      chip_regs m = new("m");
      m.no_lock = 1; m.build();
      odd.configure(m); odd.build("value", 32, "RW", 0, 0);
      m.default_map = m.create_map("other", 0, 4, UVM_LITTLE_ENDIAN);
      m.default_map.add_reg(odd, 4);
      m.default_map.set_sequencer(agent.sequencer, adapter);
      m.lock_model();
      regs = m; predictor.map = m.default_map;
      odd.write(status, 'h10);                      got("odd write"); show("odd", odd);
      odd.write(status, 'hbad);                     got("odd stopped"); show("odd", odd);
      odd.read(status, v);                          got("odd read"); show("odd", odd);
      void'(odd.predict(3));
      m.reset("SOFT");                              show("no such reset", odd);
      odd.set_reset('h77, "SOFT"); m.reset("SOFT"); show("soft reset", odd);
      m.reset();                                    show("hard reset", odd);
    endtask
  endclass

  // A sequence that has locked the bus can still use the registers.
  class lock_seq extends uvm_reg_sequence;
    `uvm_object_utils(lock_seq)
    function new(string name = "lock_seq"); super.new(name); endfunction
    virtual task body();
      uvm_status_e status;
      uvm_reg r = model.get_reg_by_name("load");
      lock();
      repeat (3) write_reg(r, status, 'h7);
      unlock();
    endtask
  endclass
  class lock_test extends base_test;
    `uvm_component_utils(lock_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual task go();
      lock_seq s = lock_seq::type_id::create("s");
      s.model = regs;
      fork
        s.start(agent.sequencer);
        begin #1; repeat (2) raw('h18, 'h1); end
        begin #2; regs.ctrl.write(status, 'h100); end
      join
    endtask
  endclass

  // set_sequencer was never called.
  class no_sequencer_test extends base_test;
    `uvm_component_utils(no_sequencer_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void connect_phase(uvm_phase phase); endfunction
    virtual task go(); regs.load.write(status, 1); endtask
  endclass
  class no_adapter_test extends base_test;
    `uvm_component_utils(no_adapter_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void connect_phase(uvm_phase phase); regs.default_map.set_sequencer(agent.sequencer); endfunction
    virtual task go(); endtask
  endclass
  class no_predictor_adapter_test extends base_test;
    `uvm_component_utils(no_predictor_adapter_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function bit use_predictor(); return 1; endfunction
    virtual function void connect_phase(uvm_phase phase); super.connect_phase(phase); predictor.adapter = null; endfunction
    virtual task go(); regs.load.write(status, 1); endtask
  endclass
  // Neither auto-predict nor a predictor: the mirror never learns about writes.
  class no_predict_test extends base_test;
    `uvm_component_utils(no_predict_test)
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void connect_phase(uvm_phase phase); super.connect_phase(phase); regs.default_map.set_auto_predict(0); endfunction
    virtual task go();
      regs.load.write(status, 1);                   show("after write", regs.load);
      regs.load.mirror(status, UVM_CHECK);          show("after mirror", regs.load);
    endtask
  endclass
endpackage

module top;
  import uvm_pkg::*;
  import tb_pkg::*;
  logic clk = 0;
  always #5 clk = ~clk;
  bus_if bus (clk);
  chip dut (bus);
  initial begin bus.rst = 1; #22 bus.rst = 0; end
  initial begin
    uvm_config_db #(virtual bus_if)::set(null, "*", "vif", bus);
    run_test();
  end
endmodule
