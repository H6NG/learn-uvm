// The cheat sheet and the symptom finder. app/sheet.js shows them.
// why, fix and note are HTML. t, see and code are plain text. lesson is the id of the lesson that teaches it.
FS.SHEET = {
  code: [
    { t: 'Component', lesson: 'tree', note: 'The shape of every driver, monitor, scoreboard, agent, environment and test. Create the children in <code>build_phase</code>, and always through <code>type_id::create</code>.', code: `class my_part extends uvm_component;
  \`uvm_component_utils(my_part)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    // create children here
  endfunction

  virtual task run_phase(uvm_phase phase);
    // work that takes time goes here
  endtask
endclass` },
    { t: 'Item', lesson: 'items', note: 'An item is an object, so its macro is <code>uvm_object_utils</code> and its <code>new</code> has no parent. Give the name a default value.', code: `class alu_item extends uvm_sequence_item;
  \`uvm_object_utils(alu_item)

  rand alu_op_e  op;
  rand bit [7:0] a, b;
  bit [15:0]     result;   // not rand: the monitor fills it in

  function new(string name = "alu_item");
    super.new(name);
  endfunction

  virtual function string convert2string();
    return $sformatf("%s %0d, %0d", op.name(), a, b);
  endfunction
endclass` },
    { t: 'Copy and compare for an item', lesson: 'same-object', note: 'You write <code>do_copy</code> and <code>do_compare</code>. Others call <code>copy()</code>, <code>clone()</code> and <code>compare()</code>.', code: `class copy_item extends alu_item;
  \`uvm_object_utils(copy_item)

  function new(string name = "copy_item");
    super.new(name);
  endfunction

  virtual function void do_copy(uvm_object rhs);
    copy_item from;
    super.do_copy(rhs);
    if (!$cast(from, rhs)) \`uvm_fatal("COPY", "This is not a copy_item")
    op = from.op;
    a  = from.a;
    b  = from.b;
    result = from.result;
  endfunction

  virtual function bit do_compare(uvm_object rhs, uvm_comparer comparer);
    copy_item other;
    if (!$cast(other, rhs)) return 0;
    return op == other.op && a == other.a && b == other.b && result == other.result;
  endfunction
endclass` },
    { t: 'Sequence', lesson: 'items', note: 'A new item for every round. Randomize between <code>start_item</code> and <code>finish_item</code>, and check the result.', code: `class alu_seq extends uvm_sequence #(alu_item);
  \`uvm_object_utils(alu_seq)

  function new(string name = "alu_seq");
    super.new(name);
  endfunction

  virtual task body();
    repeat (10) begin
      req = alu_item::type_id::create("req");
      start_item(req);
      if (!req.randomize() with { op == ADD; a < 16; })
        \`uvm_error("SEQ", "randomize failed")
      finish_item(req);
    end
  endtask
endclass` },
    { t: 'Start a sequence from a test', lesson: 'items', note: '<code>start</code> comes back when the sequence is finished. The objection keeps the run phase alive until then.', code: `virtual task run_phase(uvm_phase phase);
  alu_seq seq = alu_seq::type_id::create("seq");
  phase.raise_objection(this);
  seq.start(env.agent.sequencer);
  phase.drop_objection(this);
endtask` },
    { t: 'Driver', lesson: 'driver', note: 'Every <code>get_next_item</code> needs exactly one <code>item_done</code>. Drive with <code>&lt;=</code>.', code: `class alu_driver extends uvm_driver #(alu_item);
  \`uvm_component_utils(alu_driver)

  virtual alu_if vif;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual alu_if)::get(this, "", "vif", vif))
      \`uvm_fatal("NOVIF", "The driver has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    vif.valid <= 0;
    @(negedge vif.rst);
    forever begin
      seq_item_port.get_next_item(req);
      vif.valid <= 1;
      vif.op    <= req.op;
      vif.a     <= req.a;
      vif.b     <= req.b;
      do @(posedge vif.clk); while (!vif.ready);
      vif.valid <= 0;
      seq_item_port.item_done();
    end
  endtask
endclass` },
    { t: 'Use an answer inside a sequence', lesson: 'bus-agent', note: 'The driver writes the answer into the same item before it calls <code>item_done</code>. After <code>finish_item</code> the sequence can read it.', code: `virtual task body();
  req = bus_item::type_id::create("req");
  start_item(req);
  if (!req.randomize() with { !write; addr == 8'h08; })
    \`uvm_error("SEQ", "randomize failed")
  finish_item(req);
  \`uvm_info("SEQ", $sformatf("read %0h", req.data), UVM_LOW)   // the driver filled in data
endtask` },
    { t: 'Interface', lesson: 'interfaces', note: 'All the wires in one bundle. A class can’t hold an interface, only a <code>virtual</code> one, which works like a handle to it.', code: `interface bus_if (input logic clk);
  logic        rst;
  logic        valid, ready, write;
  logic [7:0]  addr;
  logic [31:0] wdata, rdata;
endinterface` },
    { t: 'config_db: hand over the virtual interface', lesson: 'broken-null-vif', note: 'Call <code>set</code> before <code>run_test</code>. The type in <code>#( )</code> and the name in quotes must be the same in <code>set</code> and <code>get</code>.', code: `// in the top module
initial begin
  uvm_config_db #(virtual alu_if)::set(null, "*", "vif", bus);
  run_test("alu_test");
end` },
    { t: 'config_db: pick up the virtual interface', lesson: 'broken-null-vif', note: 'Always check the answer. Without the check you find out much later, with a null error in the run phase.', code: `virtual function void build_phase(uvm_phase phase);
  super.build_phase(phase);
  if (!uvm_config_db #(virtual alu_if)::get(this, "", "vif", vif))
    \`uvm_fatal("NOVIF", "No virtual interface")
endfunction` },
    { t: 'config_db: pass a settings object', lesson: 'paths', note: 'The path starts at <code>this</code>. <code>"env.agent*"</code> reaches the agent and everything in it. Set it before the children are created.', code: `class alu_cfg extends uvm_object;
  \`uvm_object_utils(alu_cfg)
  int max_gap = 5;
  function new(string name = "alu_cfg");
    super.new(name);
  endfunction
endclass

class cfg_test extends alu_test;
  \`uvm_component_utils(cfg_test)
  alu_cfg cfg;
  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction
  virtual function void build_phase(uvm_phase phase);
    cfg = alu_cfg::type_id::create("cfg");
    cfg.max_gap = 0;
    uvm_config_db #(alu_cfg)::set(this, "env.agent*", "cfg", cfg);
    super.build_phase(phase);
  endfunction
endclass

// in the driver's build_phase:
//   if (!uvm_config_db #(alu_cfg)::get(this, "", "cfg", cfg)) \`uvm_fatal("NOCFG", "No settings")` },
    { t: 'Monitor', lesson: 'monitor', note: 'A new item for every transaction, because the listeners keep handles to it. A monitor never drives a wire.', code: `class add_monitor extends uvm_monitor;
  \`uvm_component_utils(add_monitor)

  virtual alu_if vif;
  uvm_analysis_port #(alu_item) ap;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    ap = new("ap", this);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    if (!uvm_config_db #(virtual alu_if)::get(this, "", "vif", vif))
      \`uvm_fatal("NOVIF", "The monitor has no virtual interface")
  endfunction

  virtual task run_phase(uvm_phase phase);
    alu_item seen;
    forever begin
      @(posedge vif.clk);
      if (vif.valid && vif.ready) begin
        seen = alu_item::type_id::create("seen");
        seen.op = vif.op;
        seen.a  = vif.a;
        seen.b  = vif.b;
        ap.write(seen);
      end
    end
  endtask
endclass` },
    { t: 'Analysis port: send to everyone who listens', lesson: 'monitor', note: 'Ports are made with <code>new</code>, not through the factory. No listener is fine, and so are several.', code: `// in the monitor: declare, create, use
//   uvm_analysis_port #(alu_item) ap;
//   ap = new("ap", this);
//   ap.write(seen);

// in the environment
virtual function void connect_phase(uvm_phase phase);
  agent.monitor.ap.connect(scoreboard.imp);
endfunction` },
    { t: 'Scoreboard with one input', lesson: 'scoreboard', note: '<code>uvm_analysis_imp</code> is the end of the line. It calls the <code>write</code> function of the class you name second.', code: `class alu_scoreboard extends uvm_scoreboard;
  \`uvm_component_utils(alu_scoreboard)

  uvm_analysis_imp #(alu_item, alu_scoreboard) imp;

  function new(string name, uvm_component parent);
    super.new(name, parent);
    imp = new("imp", this);
  endfunction

  virtual function void write(alu_item t);
    bit [15:0] expected = t.a + t.b;
    if (t.op == ADD && t.result != expected)
      \`uvm_error("WRONG", $sformatf("%s gave %0d, expected %0d", t.convert2string(), t.result, expected))
  endfunction
endclass` },
    { t: 'Scoreboard with two inputs, compared in order', lesson: 'broken-order', note: '<code>uvm_analysis_imp_decl(_in)</code> makes a class <code>uvm_analysis_imp_in</code> that calls <code>write_in()</code>. Use the macro once for each ending, outside any class.', code: `\`uvm_analysis_imp_decl(_in)
\`uvm_analysis_imp_decl(_out)

class queue_scoreboard extends uvm_scoreboard;
  \`uvm_component_utils(queue_scoreboard)

  uvm_analysis_imp_in  #(alu_item, queue_scoreboard) in_imp;
  uvm_analysis_imp_out #(alu_item, queue_scoreboard) out_imp;
  alu_item expected[$];

  function new(string name, uvm_component parent);
    super.new(name, parent);
    in_imp  = new("in_imp", this);
    out_imp = new("out_imp", this);
  endfunction

  virtual function void write_in(alu_item t);
    expected.push_back(t);
  endfunction

  virtual function void write_out(alu_item t);
    alu_item want;
    if (expected.size() == 0) begin
      \`uvm_error("EXTRA", {"Nobody sent this: ", t.convert2string()})
      return;
    end
    want = expected.pop_front();
    if (t.a != want.a || t.b != want.b)
      \`uvm_error("WRONG", {"Got ", t.convert2string(), ", expected ", want.convert2string()})
  endfunction
endclass` },
    { t: 'Compare results that come out of order', lesson: 'broken-order', note: 'Keep what you expect under something that identifies it, such as an id or a destination.', code: `alu_item waiting[int];   // the key is an id

virtual function void expect_item(int id, alu_item t);
  waiting[id] = t;
endfunction

virtual function void check_item(int id, alu_item t);
  if (!waiting.exists(id)) begin
    \`uvm_error("EXTRA", $sformatf("Nothing with id %0d is expected", id))
    return;
  end
  if (t.result != waiting[id].result)
    \`uvm_error("WRONG", $sformatf("id %0d gave %0d, expected %0d", id, t.result, waiting[id].result))
  waiting.delete(id);
endfunction` },
    { t: 'Check at the end that nothing is missing', lesson: 'broken-hello', note: 'A lost item never shows up as a wrong one. A test that checked nothing should fail too.', code: `virtual function void check_phase(uvm_phase phase);
  super.check_phase(phase);
  if (expected.size() != 0)
    \`uvm_error("LEFT", $sformatf("%0d items never came out", expected.size()))
  if (checked == 0)
    \`uvm_error("EMPTY", "Nothing was checked")
endfunction` },
    { t: 'Agent, active or passive', lesson: 'agent', note: 'A passive agent only watches. Switch it with <code>uvm_config_db #(uvm_active_passive_enum)::set(this, "env.agent", "is_active", UVM_PASSIVE)</code>, before the agent is built.', code: `class alu_agent extends uvm_agent;
  \`uvm_component_utils(alu_agent)

  uvm_sequencer #(alu_item) sequencer;
  alu_driver                driver;
  alu_monitor               monitor;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    monitor = alu_monitor::type_id::create("monitor", this);
    if (get_is_active() == UVM_ACTIVE) begin
      sequencer = uvm_sequencer #(alu_item)::type_id::create("sequencer", this);
      driver    = alu_driver::type_id::create("driver", this);
    end
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    if (get_is_active() == UVM_ACTIVE)
      driver.seq_item_port.connect(sequencer.seq_item_export);
  endfunction
endclass` },
    { t: 'Environment', lesson: 'agent', note: '', code: `class alu_env extends uvm_env;
  \`uvm_component_utils(alu_env)

  alu_agent      agent;
  alu_scoreboard scoreboard;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    agent      = alu_agent::type_id::create("agent", this);
    scoreboard = alu_scoreboard::type_id::create("scoreboard", this);
  endfunction

  virtual function void connect_phase(uvm_phase phase);
    agent.monitor.ap.connect(scoreboard.imp);
  endfunction
endclass` },
    { t: 'Test', lesson: 'first-test', note: 'Started by name, with <code>run_test("my_test")</code> or <code>+UVM_TESTNAME=my_test</code>. The timeout is a safety net for tests that never end.', code: `class my_test extends uvm_test;
  \`uvm_component_utils(my_test)

  alu_env env;

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    super.build_phase(phase);
    env = alu_env::type_id::create("env", this);
    uvm_top.set_timeout(1ms);
  endfunction

  virtual task run_phase(uvm_phase phase);
    alu_seq seq = alu_seq::type_id::create("seq");
    phase.raise_objection(this);
    seq.start(env.agent.sequencer);
    #50;   // let the last results come out
    phase.drop_objection(this);
  endtask
endclass` },
    { t: 'A second test that changes one thing', lesson: 'test-library', note: 'Extend the first test and change only what differs. Everything else is inherited.', code: `class corner_test extends alu_test;
  \`uvm_component_utils(corner_test)

  function new(string name, uvm_component parent);
    super.new(name, parent);
  endfunction

  virtual function void build_phase(uvm_phase phase);
    alu_item::type_id::set_type_override(corner_item::get_type());
    super.build_phase(phase);
  endfunction
endclass` },
    { t: 'Factory override', lesson: 'override', note: 'Set overrides before the thing is created. The new class has to extend the old one, and only objects made with <code>type_id::create</code> can be replaced.', code: `virtual function void build_phase(uvm_phase phase);
  // everywhere
  alu_driver::type_id::set_type_override(slow_driver::get_type());
  // only at one place in the tree, seen from here
  alu_monitor::type_id::set_inst_override(quiet_monitor::get_type(), "env.agent.monitor", this);
  super.build_phase(phase);
endfunction` },
    { t: 'Print the tree and the overrides', lesson: 'tree', note: 'Worth doing once for every new testbench. <code>factory.print()</code> lists the overrides.', code: `virtual function void end_of_elaboration_phase(uvm_phase phase);
  uvm_factory factory = uvm_factory::get();
  uvm_top.print_topology();
  factory.print();
endfunction` },
    { t: 'Messages and verbosity', lesson: 'first-test', note: 'A normal run shows levels up to <code>UVM_MEDIUM</code>. Errors and warnings always show. No semicolon after the macros.', code: `\`uvm_info("DRV", $sformatf("sent %0d items", count), UVM_LOW)
\`uvm_info("DRV", "a detail for debugging", UVM_HIGH)
\`uvm_warning("DRV", "odd, but the test can go on")
\`uvm_error("DRV", "wrong, but the test can go on")
\`uvm_fatal("DRV", "stop here")` },
    { t: 'Plus arguments on the command line', lesson: 'first-test', note: 'The simulator passes these to UVM, so you don’t compile again. The lines with TRACE only work on a real simulator.', code: `+UVM_TESTNAME=corner_test       which test to run
+UVM_VERBOSITY=UVM_HIGH         show more messages
+UVM_OBJECTION_TRACE            every raise and drop
+UVM_CONFIG_DB_TRACE            every config_db set and get
+UVM_PHASE_TRACE                every phase that starts or ends` },
    { t: 'Constraints', lesson: 'constraints', note: '<code>:=</code> gives the weight to each value, <code>:/</code> shares it over the range. <code>randomize()</code> returns 0 when the rules contradict each other.', code: `class shaped_item extends alu_item;
  \`uvm_object_utils(shaped_item)
  rand int gap;

  constraint c_gap   { gap inside {[0:20]}; }
  constraint c_a     { a dist { 0 := 1, 255 := 1, [1:254] :/ 8 }; }
  constraint c_shift { (op == SHL) -> (b < 8); }

  function new(string name = "shaped_item");
    super.new(name);
  endfunction
endclass

// more rules for one call:  if (!req.randomize() with { a == b; }) ...
// switch a rule off:        req.c_a.constraint_mode(0);` },
    { t: 'Coverage: covergroup and cross', lesson: 'cross', note: 'A covergroup inside a class is created with <code>new()</code> in the constructor. Nothing counts until <code>sample()</code> is called. See also <a href="#/lesson/covergroup">how a covergroup works</a>.', code: `class alu_coverage extends uvm_subscriber #(alu_item);
  \`uvm_component_utils(alu_coverage)

  alu_item t;

  covergroup cg;
    cp_op: coverpoint t.op;
    cp_a: coverpoint t.a {
      bins zero   = {0};
      bins max    = {255};
      bins middle = {[1:254]};
    }
    op_x_a: cross cp_op, cp_a {
      ignore_bins no_shift = binsof(cp_op) intersect {SHL};
    }
  endgroup

  function new(string name, uvm_component parent);
    super.new(name, parent);
    cg = new();
  endfunction

  virtual function void write(alu_item t);
    this.t = t;
    cg.sample();
  endfunction

  virtual function void report_phase(uvm_phase phase);
    \`uvm_info("COV", $sformatf("coverage is %.1f%%", cg.get_inst_coverage()), UVM_LOW)
  endfunction
endclass

// in the environment:  agent.monitor.ap.connect(coverage.analysis_export);` },
    { t: 'fork with a timeout', lesson: 'fork', note: 'The outer <code>fork ... join</code> is a fence: <code>disable fork</code> then stops only these two threads, and nothing else you started.', code: `task wait_for_done();
  fork
    begin
      fork
        @(posedge vif.done);
        begin
          repeat (100) @(posedge vif.clk);
          \`uvm_error("TIMEOUT", "done didn't come within 100 clocks")
        end
      join_any
      disable fork;
    end
  join
endtask` },
    { t: 'Start several threads in a loop', lesson: 'fork', note: 'Without the <code>automatic</code> copy, every thread sees the last value of <code>i</code>.', code: `task start_all();
  for (int i = 0; i < 4; i++) begin
    automatic int n = i;
    fork
      begin
        #(10 * n);
        \`uvm_info("THREAD", $sformatf("thread %0d", n), UVM_LOW)
      end
    join_none
  end
  wait fork;
endtask` },
    { t: 'Virtual method', lesson: 'virtual', note: 'With <code>virtual</code>, the object decides which version runs. Without it, the type of the handle decides.', code: `class animal;
  virtual function string sound();
    return "...";
  endfunction
endclass

class dog extends animal;
  virtual function string sound();
    return "woof";
  endfunction
endclass

// animal a = my_dog;   a.sound() returns "woof"` },
    { t: 'Class with a type parameter', lesson: 'param', note: 'This is what the <code>#( )</code> in <code>uvm_driver #(alu_item)</code> means.', code: `class box #(type T = int);
  T things[$];

  function void put(T t);
    things.push_back(t);
  endfunction

  function T get();
    return things.pop_front();
  endfunction
endclass

// box #(string) names = new();` },
    { t: 'Virtual sequence', lesson: 'virtual-seq', note: 'It sends no items of its own. It starts other sequences on several sequencers. The test fills in the handles, then calls <code>start(null)</code>.', code: `class both_ports_vseq extends uvm_sequence;
  \`uvm_object_utils(both_ports_vseq)

  uvm_sequencer #(alu_item) sqr_a, sqr_b;

  function new(string name = "both_ports_vseq");
    super.new(name);
  endfunction

  virtual task body();
    alu_seq on_a = alu_seq::type_id::create("on_a");
    alu_seq on_b = alu_seq::type_id::create("on_b");
    fork
      on_a.start(sqr_a, this);
      on_b.start(sqr_b, this);
    join
  endtask
endclass` },
    { t: 'Lock a sequencer', lesson: 'arbitration', note: 'Until <code>unlock</code>, no other sequence gets a turn on this sequencer. <code>grab</code> does the same, but goes to the front of the queue.', code: `virtual task body();
  lock();
  repeat (4) begin
    req = alu_item::type_id::create("req");
    start_item(req);
    if (!req.randomize()) \`uvm_error("SEQ", "randomize failed")
    finish_item(req);
  end
  unlock();
endtask` },
    { t: 'Priority between sequences', lesson: 'arbitration', note: 'The third argument of <code>start</code> is the priority. The default way of choosing, first come, first served, ignores it, so choose another one.', code: `task run_both(uvm_sequencer #(alu_item) sqr);
  alu_seq normal = alu_seq::type_id::create("normal");
  alu_seq urgent = alu_seq::type_id::create("urgent");
  sqr.set_arbitration(UVM_SEQ_ARB_STRICT_FIFO);
  fork
    normal.start(sqr, null, 100);
    urgent.start(sqr, null, 500);
  join
endtask` },
    { t: 'Register model: one register', lesson: 'reg-model', note: 'The arguments of <code>configure</code>: parent, size, lowest bit, access, volatile, reset value, has a reset, may be randomized, can be accessed alone. Volatile means that the chip can change the field on its own.', code: `class ctrl_reg extends uvm_reg;
  \`uvm_object_utils(ctrl_reg)

  rand uvm_reg_field enable;
  rand uvm_reg_field prescale;

  function new(string name = "ctrl_reg");
    super.new(name, 32, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    enable   = uvm_reg_field::type_id::create("enable");
    prescale = uvm_reg_field::type_id::create("prescale");
    enable.configure  (this, 1, 0, "RW", 0, 1'b0,  1, 1, 0);
    prescale.configure(this, 8, 8, "RW", 0, 8'h04, 1, 1, 0);
  endfunction
endclass` },
    { t: 'Register model: the block', lesson: 'reg-model', note: 'The map gives each register its address. Nothing works before <code>lock_model()</code>.', code: `class chip_regs extends uvm_reg_block;
  \`uvm_object_utils(chip_regs)

  rand ctrl_reg ctrl;

  function new(string name = "chip_regs");
    super.new(name, UVM_NO_COVERAGE);
  endfunction

  virtual function void build();
    ctrl = ctrl_reg::type_id::create("ctrl");
    ctrl.configure(this);
    ctrl.build();
    default_map = create_map("default_map", 0, 4, UVM_LITTLE_ENDIAN);   // base address, bytes per bus word
    default_map.add_reg(ctrl, 'h00, "RW");
    lock_model();
  endfunction
endclass` },
    { t: 'Register adapter', lesson: 'bus-agent', note: 'Translates between the register model and your bus items. Set <code>provides_responses</code> only if your driver sends back a separate response item. <code>chip_pkg</code> stands for the package that holds your bus item. It’s needed because the argument has the same name as the class.', code: `class bus_adapter extends uvm_reg_adapter;
  \`uvm_object_utils(bus_adapter)

  function new(string name = "bus_adapter");
    super.new(name);
  endfunction

  virtual function uvm_sequence_item reg2bus(const ref uvm_reg_bus_op rw);
    bus_item t = bus_item::type_id::create("t");
    t.write = (rw.kind == UVM_WRITE);
    t.addr  = rw.addr;
    t.data  = rw.data;
    return t;
  endfunction

  virtual function void bus2reg(uvm_sequence_item bus_item, ref uvm_reg_bus_op rw);
    chip_pkg::bus_item t;
    if (!$cast(t, bus_item)) \`uvm_fatal("CAST", "This is not a bus_item")
    rw.kind   = t.write ? UVM_WRITE : UVM_READ;
    rw.addr   = t.addr;
    rw.data   = t.data;
    rw.status = UVM_IS_OK;
  endfunction
endclass` },
    { t: 'Register model: create it, with a predictor', lesson: 'broken-mirror', note: 'The predictor listens to the bus monitor, so the mirror also follows traffic that didn’t come from the register model. Then auto-predict has to be off.', code: `chip_regs                      regs;
bus_adapter                    adapter;
uvm_reg_predictor #(bus_item)  predictor;

virtual function void build_phase(uvm_phase phase);
  super.build_phase(phase);
  agent     = bus_agent::type_id::create("agent", this);
  adapter   = bus_adapter::type_id::create("adapter");
  predictor = uvm_reg_predictor #(bus_item)::type_id::create("predictor", this);
  regs      = chip_regs::type_id::create("regs");
  regs.build();
  regs.reset();
endfunction

virtual function void connect_phase(uvm_phase phase);
  regs.default_map.set_sequencer(agent.sequencer, adapter);
  regs.default_map.set_auto_predict(0);
  predictor.map     = regs.default_map;
  predictor.adapter = adapter;
  agent.monitor.ap.connect(predictor.bus_in);
endfunction` },
    { t: 'Write, read and check a register', lesson: 'reg-model', note: 'These go through the bus, which is called the front door. <code>mirror</code> with <code>UVM_CHECK</code> reads the register and compares it with what the model expects.', code: `task use_registers();
  uvm_status_e   status;
  uvm_reg_data_t value;
  regs.ctrl.write(status, 32'h0000_0201);
  if (status != UVM_IS_OK) \`uvm_error("REG", "The write failed")
  regs.ctrl.read(status, value);
  regs.ctrl.mirror(status, UVM_CHECK);
  regs.ctrl.prescale.set(8'h10);   // changes the model only
  regs.ctrl.update(status);        // now it's written to the chip
endtask` },
    { t: 'Let the last results come out before the test ends', lesson: 'phases', note: 'The drain time starts when the last objection is dropped. Waiting for a condition, such as an empty scoreboard, is better than guessing a time.', code: `virtual task run_phase(uvm_phase phase);
  alu_seq seq = alu_seq::type_id::create("seq");
  phase.get_objection().set_drain_time(this, 100ns);
  phase.raise_objection(this);
  seq.start(env.agent.sequencer);
  phase.drop_objection(this);
endtask` },
  ],
  symptoms: [
    { see: 'My test ends at time 0', lesson: 'phases', why: 'Nobody raised an objection before the first moment that takes time, so UVM ended the run phase at once. It stops every <code>run_phase</code> that is still waiting, and that isn’t an error.', fix: 'Call <code>phase.raise_objection(this)</code> as the first thing in the test’s <code>run_phase</code>, above any wait, and drop it when the work is done.' },
    { see: 'My test never ends, or stops with PH_TIMEOUT: "Explicit timeout of ... hit, indicating a probable testbench issue"', lesson: 'phases', why: 'Somebody still objects. An objection was never dropped, or the code before the drop is stuck, for example in <code>finish_item</code> because the driver never calls <code>item_done</code>. (“Default timeout” means that nobody set a shorter one.)', fix: 'Run with <code>+UVM_OBJECTION_TRACE</code> on a real simulator, or step through the replay here, and find the raise that has no drop.' },
    { see: 'UVM_FATAL [INVTST] Requested test from call to run_test(...) not found', lesson: 'first-test', why: 'UVM looks the test up by name in the factory, and there’s no class with that name. The real library first prints a warning: “[BDTYP] Cannot create a component of type ... because it is not registered with the factory”.', fix: 'Check the spelling in <code>run_test</code> and <code>+UVM_TESTNAME</code>, the macro <code>`uvm_component_utils</code> inside the class, and whether the package with the test is compiled and imported by the top module.' },
    { see: 'UVM_FATAL [NOCOMP] No components instantiated', lesson: 'first-test', why: '<code>run_test()</code> was called without a name, and there was no <code>+UVM_TESTNAME</code> on the command line.', fix: 'Pass the name of a test in one of the two ways.' },
    { see: 'Null handle, null object access, null pointer dereferenced, or Bad handle or reference (SIGSEGV)', lesson: 'handles', why: 'The code used an object that was never created. Declaring a variable of a class type only makes an empty handle. The words depend on the simulator.', fix: 'Go to the line in the message and ask who should have created that object. Often it’s a missing <code>type_id::create</code> in <code>build_phase</code>, or a <code>build_phase</code> that doesn’t call <code>super.build_phase</code>.' },
    { see: 'Null virtual interface, or a null error at the first line that uses vif', lesson: 'broken-null-vif', why: 'The virtual interface was never filled in. The <code>config_db</code> <code>get</code> found nothing and nobody checked its answer, or it’s missing.', fix: 'Put <code>get</code> in an <code>if</code> with a <code>`uvm_fatal</code>. Then compare type, name and path with the <code>set</code> in the top module, and make sure that <code>set</code> runs before <code>run_test</code>.' },
    { see: 'config_db get returns 0, or the setting never arrives', lesson: 'broken-path', why: 'Path, name or type don’t match. The type has to be exactly the same, so <code>int</code> and <code>bit [31:0]</code> don’t find each other. UVM doesn’t report a <code>set</code> that nobody picks up.', fix: 'Print <code>get_full_name()</code> in the component that calls <code>get</code> and compare it with the path in <code>set</code>. Remember that a <code>set</code> with <code>this</code> puts the full path of <code>this</code> in front.' },
    { see: 'Nothing happens after the first item, or "Get_next_item called twice without item_done or get in between"', lesson: 'handshake', why: 'The driver doesn’t call <code>item_done</code>. The sequence waits in <code>finish_item</code> for ever. If the driver loops, it gets the same item again and UVM reports the second call.', fix: 'Call <code>seq_item_port.item_done()</code> once for each <code>get_next_item</code>, after the item was driven. Look for a <code>return</code>, <code>continue</code> or <code>if</code> that skips it.' },
    { see: 'UVM_FATAL [SQRBADITMDN] Item_done() called with no outstanding requests', lesson: 'handshake', why: 'The driver called <code>item_done</code> without an open item: twice for one item, or after <code>get()</code>, which already includes it.', fix: 'Use <code>get_next_item</code> with exactly one <code>item_done</code>, or use <code>get</code> alone.' },
    { see: '[DRVCONNECT] seq_item_port has not been connected to a sequencer, or a null error inside the driver at get_next_item', lesson: 'driver', why: 'The driver isn’t connected to a sequencer. The real library only warns about it before the run starts. Then the driver’s first <code>get_next_item</code> stops with a null error. On this page the message has the id <code>NOTCONNECTED</code>.', fix: 'In the agent’s <code>connect_phase</code>: <code>driver.seq_item_port.connect(sequencer.seq_item_export);</code>' },
    { see: 'The sequence hangs in start_item and the driver never gets anything', lesson: 'handshake', why: 'Nobody asks the sequencer for an item. The driver still waits for something else, such as the end of reset, or the sequence runs on a sequencer that has no driver. A <code>lock</code> that another sequence holds has the same effect.', fix: 'Check what the driver is waiting for, and which sequencer you passed to <code>start</code>.' },
    { see: 'UVM_FATAL [SEQ] neither the item\'s sequencer nor dedicated sequencer has been supplied to start item in ...', lesson: 'virtual-seq', why: 'The sequence sends an item but doesn’t know a sequencer. It was started with <code>null</code>, or the handle you passed to <code>start</code> was empty.', fix: 'Start it on a real sequencer. Only a virtual sequence, which sends no items itself, can be started with <code>null</code>. If the handle is empty, check where it’s filled in.' },
    { see: 'randomize failed, or randomize() returns 0', lesson: 'constraints', why: 'The rules contradict each other, so no value fits all of them. The object keeps its old values. Often a <code>with { }</code> clashes with a constraint in the class.', fix: 'Always check the return value. Then switch off one constraint at a time with <code>constraint_mode(0)</code> until it works. Watch for narrow variables: a sum of 8-bit values can wrap around.' },
    { see: 'All items have the value 0, or always the same values', lesson: 'constraints', why: 'The fields aren’t declared <code>rand</code>, <code>randomize()</code> was never called, or it failed and nobody looked at the result.', fix: 'Declare the fields <code>rand</code>, and call <code>randomize()</code> inside an <code>if</code> that reports a failure.' },
    { see: 'UVM_WARNING [RNDFLD] Randomization failed in uvm_rand_send action', lesson: 'constraints', why: 'The macro <code>`uvm_do_with</code> randomizes for you, and your rules contradict each other. It’s only a warning, and the item is sent with its old values.', fix: 'Fix the rules. Many teams write <code>start_item</code>, <code>randomize</code> and <code>finish_item</code> out, so that they can report an error instead.' },
    { see: 'UVM_WARNING [uvm_sequence_base] Body definition undefined', lesson: 'items', why: 'The sequence that ran has no <code>body</code> task. Yours may have another name, a spelling mistake or other arguments, so it doesn’t replace the empty one.', fix: 'It has to be <code>virtual task body();</code>, with no arguments.' },
    { see: 'UVM_FATAL [SEQ_NOT_DONE] Sequence ... already started', lesson: 'virtual-seq', why: 'The same sequence object was started a second time while it was still running, often in a <code>fork</code>.', fix: 'Create one sequence object for each <code>start</code> that can overlap.' },
    { see: 'UVM_FATAL [DCLPSQ] Error casting p_sequencer', lesson: 'virtual-seq', why: 'The sequence uses <code>`uvm_declare_p_sequencer</code> with one sequencer class and was started on another, or with <code>null</code>.', fix: 'Start it on a sequencer of the class that the macro names.' },
    { see: 'The scoreboard gets the same item many times, or all stored items have the same values', lesson: 'same-object', why: 'The monitor creates one item and fills it in again and again. A queue then holds many handles to one object, and all of them show the latest values.', fix: 'Create a new item with <code>type_id::create</code> for every transaction, inside the loop.' },
    { see: 'The test passes, but the scoreboard checked 0 items', lesson: 'scoreboard', why: 'Nothing reached it. The monitor’s port isn’t connected, the monitor waits for something that never comes, or the scoreboard was never created. An analysis port without a listener is no error.', fix: 'Check <code>ap.connect(...)</code> in the environment’s <code>connect_phase</code>. Count the checks, and report an error in <code>check_phase</code> if the count is 0.' },
    { see: '[Connection Error] connection count of 0 does not meet required minimum of 1', lesson: 'scoreboard', why: 'An export or a port that needs a partner has none. For analysis it’s usually a <code>uvm_analysis_export</code> that isn’t connected to anything inside its component.', fix: 'Connect it in <code>connect_phase</code>. If the component should handle the items itself, use a <code>uvm_analysis_imp</code> instead. The real library then stops with <code>[BUILDERR] stopping due to build errors</code>, so look for the error above that line.' },
    { see: 'The scoreboard complains about a good chip, and every result is off by one', lesson: 'scoreboard', why: 'Expected and actual values are out of step. One item is missing or extra on one side, and from then on each result is compared with its neighbour.', fix: 'Look at the first error only. Print both sides from the start of the run and find where they part: traffic during reset, or an item that one monitor counts and the other doesn’t.' },
    { see: 'Correct results are reported as wrong when traffic gets busy', lesson: 'broken-order', why: 'The chip may finish things in another order than they went in, but the scoreboard keeps a single queue.', fix: 'Keep one queue for each destination or stream, or store the expected items by id.' },
    { see: 'The last few results are missing, or the run ends too early', lesson: 'phases', why: 'The sequence is done when the driver has sent the last item. The chip may still be working on it, and the run phase ends when the last objection drops.', fix: 'Wait for the last results before you drop the objection, or set a drain time. Check in <code>check_phase</code> that nothing is left over.' },
    { see: 'UVM_FATAL [OBJTN_ZERO] attempted to drop objection ... count below zero', lesson: 'phases', why: 'An objection was dropped more often than it was raised by the same object.', fix: 'Pair each <code>drop_objection(this)</code> with one <code>raise_objection(this)</code>. Look for a drop inside a loop.' },
    { see: 'UVM_FATAL [ILLCRT] It is illegal to create a component ... after the build phase has ended', lesson: 'tree', why: 'A component was created in <code>connect_phase</code> or <code>run_phase</code>. The tree has to be complete before UVM connects it.', fix: 'Move the <code>create</code> into <code>build_phase</code>.' },
    { see: 'UVM_FATAL [CLDEXT] Cannot set ... as a child of ..., which already has a child by that name', lesson: 'tree', why: 'Two components with the same parent have the same name in quotes. Copied lines often cause it.', fix: 'Give each child its own name, the same as its variable.' },
    { see: 'My override has no effect', lesson: 'broken-factory', why: 'The original object was made with <code>new</code>, or it was created before the override was set, or the path of an instance override doesn’t match. UVM reports none of these.', fix: 'Create it with <code>type_id::create</code>, set the override in the test before <code>super.build_phase</code> or before the parts are created, and look at <code>factory.print()</code> and <code>uvm_top.print_topology()</code>.' },
    { see: 'UVM_FATAL [FCTTYP] Factory did not return a component of type ...', lesson: 'broken-factory', why: 'The factory made what the override asks for, but that class doesn’t extend the original one, so it doesn’t fit into the handle.', fix: 'Let the replacement class extend the class that it replaces.' },
    { see: 'My `uvm_info message doesn\'t show up', lesson: 'first-test', why: 'Its verbosity is above the limit of the run, which is <code>UVM_MEDIUM</code> unless you change it. Or the line never runs.', fix: 'Run with <code>+UVM_VERBOSITY=UVM_HIGH</code>, or give the message a lower level such as <code>UVM_LOW</code>.' },
    { see: 'Coverage stays at 0', lesson: 'broken-coverage', why: 'The covergroup never gets a sample. It wasn’t created with <code>new()</code>, <code>sample()</code> is never called, or the subscriber isn’t connected to the monitor.', fix: 'Check the three in that order. In UVM the covergroup’s <code>new()</code> goes into the constructor of the component, not into <code>build_phase</code>.' },
    { see: 'Coverage is stuck below 100%', lesson: 'cross', why: 'Some bins can’t be reached, because the chip or your constraints never allow that combination, or they’re so rare that random traffic doesn’t find them.', fix: 'Look at the empty bins. Exclude impossible ones with <code>ignore_bins</code>, and write a sequence that aims at the rare ones.' },
    { see: 'Coverage is 100%, but a bug got through', lesson: 'mixer-tapeout', why: 'Coverage only says that something happened. It doesn’t say that anybody checked the result, or that you listed everything that matters.', fix: 'Ask what the bug needed in order to show up, such as an order of events or a pair of values. Add that to the coverage, and make sure the scoreboard checks it.' },
    { see: 'The monitor sees old values, or everything one clock late', lesson: 'interfaces', why: 'At a clock edge, a monitor sees the values from before the edge. What the driver sets with <code>&lt;=</code> at that edge shows up at the next one. Driving with <code>=</code> makes it worse: then the result depends on who runs first.', fix: 'Drive with <code>&lt;=</code> or through a clocking block, sample at the clock edge, and count from there.' },
    { see: 'The method of the base class runs instead of mine', lesson: 'virtual', why: 'The method isn’t declared <code>virtual</code> in the base class, or yours has another name or other arguments.', fix: 'Declare it <code>virtual</code> in the base class, and copy the first line exactly.' },
    { see: 'All threads started in a loop use the same number', lesson: 'fork', why: 'The threads start when the loop is already finished, and they all read the one loop variable.', fix: 'Copy it first: <code>automatic int n = i;</code> above the <code>fork</code>, and use <code>n</code> inside.' },
    { see: 'disable fork stopped more than I wanted', lesson: 'fork', why: 'It stops every child of the thread that calls it, also those started earlier in the same task.', fix: 'Put the <code>fork ... join_any</code> and the <code>disable fork</code> inside an extra <code>fork begin ... end join</code>.' },
    { see: 'One sequence never gets a turn', lesson: 'arbitration', why: 'Another sequence holds a <code>lock</code> or <code>grab</code> and never released it, or strict priority always prefers someone else.', fix: 'Call <code>unlock()</code> on every way out of the sequence. Check <code>set_arbitration</code> and the priorities.' },
    { see: 'UVM_WARNING [SQRUNL] called ungrab / unlock, but didn\'t have lock', lesson: 'arbitration', why: 'A sequence released a lock that it doesn’t hold. It was released twice, or another sequence object took it.', fix: 'Call <code>unlock()</code> once, in the same sequence that called <code>lock()</code>.' },
    { see: '[RegModel] Register ... value read from DUT (0x...) does not match mirrored value (0x...)', lesson: 'reg-model', why: 'The chip holds something else than the register model expects. Either the chip is wrong, or the model is: a wrong access type, a wrong reset value, a field that the chip changes on its own, or bus traffic that the model never heard of.', fix: 'Compare the field in the message with the chip’s description. If the chip may change the field on its own, mark it volatile in <code>configure</code>. If something else writes to the bus, use a predictor.' },
    { see: 'The register mirror keeps its old value, although the bus shows the write', lesson: 'broken-mirror', why: 'Nobody told the model. With auto-predict it only knows about its own accesses. With a predictor, the predictor has to be connected and needs its map and adapter.', fix: 'Set <code>predictor.map</code> and <code>predictor.adapter</code>, connect the monitor’s port to <code>predictor.bus_in</code>, and check that <code>bus2reg</code> fills in kind, address and data.' },
    { see: 'A register read or write never comes back', lesson: 'bus-agent', why: 'The model waits for an answer that never comes. Either the adapter has <code>provides_responses</code> set and the driver sends no separate response, or the driver itself is stuck.', fix: 'Set <code>provides_responses</code> to 1 only if the driver calls <code>item_done(rsp)</code> or <code>put_response</code>.' },
  ],
};
