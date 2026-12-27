// A small UVM. Same names and behaviour as the real library for the parts it has, but short enough to read.
// $xray(...) lines only feed First Silicon's recorder. They change nothing in the simulation.
package uvm_pkg;

  typedef enum bit [1:0] { UVM_INFO, UVM_WARNING, UVM_ERROR, UVM_FATAL } uvm_severity;
  typedef enum int { UVM_NONE = 0, UVM_LOW = 100, UVM_MEDIUM = 200, UVM_HIGH = 300, UVM_FULL = 400, UVM_DEBUG = 500 } uvm_verbosity;
  typedef enum bit { UVM_PASSIVE = 0, UVM_ACTIVE = 1 } uvm_active_passive_enum;
  typedef enum int { UVM_SEQ_ARB_FIFO, UVM_SEQ_ARB_WEIGHTED, UVM_SEQ_ARB_RANDOM, UVM_SEQ_ARB_STRICT_FIFO, UVM_SEQ_ARB_STRICT_RANDOM } uvm_sequencer_arb_mode;

  typedef class uvm_object;
  typedef class uvm_component;
  typedef class uvm_phase;
  typedef class uvm_root;
  typedef class uvm_sequence_base;
  typedef class uvm_sequence_item;
  typedef class uvm_sequencer_base;
  typedef class uvm_factory;
  typedef class uvm_comparer;
  typedef class uvm_seq_item_pull_imp;

  // ------------------------------------------------------------------ objects

  virtual class uvm_void;
  endclass

  virtual class uvm_object_wrapper;
    virtual function uvm_object create_object(string name = ""); return null; endfunction
    virtual function uvm_component create_component(string name, uvm_component parent); return null; endfunction
    pure virtual function string get_type_name();
  endclass

  virtual class uvm_object extends uvm_void;
    local string m_leaf_name;
    local int m_inst_id;
    local static int m_inst_count;

    function new(string name = "");
      m_leaf_name = name;
      m_inst_id = m_inst_count++;
    endfunction

    virtual function void set_name(string name); m_leaf_name = name; endfunction
    virtual function string get_name(); return m_leaf_name; endfunction
    virtual function string get_full_name(); return get_name(); endfunction
    virtual function string get_type_name(); return "<unknown>"; endfunction
    virtual function uvm_object_wrapper get_object_type(); return null; endfunction
    virtual function int get_inst_id(); return m_inst_id; endfunction

    // You write the do_ versions. Everyone else calls the plain ones.
    virtual function void do_copy(uvm_object rhs); endfunction
    virtual function bit do_compare(uvm_object rhs, uvm_comparer comparer); return 1; endfunction
    virtual function string convert2string(); return ""; endfunction
    function void copy(uvm_object rhs); do_copy(rhs); endfunction
    function bit compare(uvm_object rhs, uvm_comparer comparer = null); return rhs != null && do_compare(rhs, comparer); endfunction
    virtual function string sprint(); return $sformatf("%s (%s) %s", get_name(), get_type_name(), convert2string()); endfunction
    virtual function void print(); $display("%s", sprint()); endfunction

    virtual function uvm_object create(string name = "");
      uvm_object_wrapper w = get_object_type();
      return w == null ? null : w.create_object(name);
    endfunction
    virtual function uvm_object clone();
      uvm_object c = create(get_name());
      if (c != null) c.copy(this);
      return c;
    endfunction
  endclass

  // ------------------------------------------------------------------ messages

  class uvm_report_server;
    local static uvm_report_server m_server;
    int m_count[uvm_severity];
    int m_id_count[string];

    static function uvm_report_server get_server();
      if (m_server == null) m_server = new();
      return m_server;
    endfunction

    function int get_severity_count(uvm_severity severity); return m_count.exists(severity) ? m_count[severity] : 0; endfunction
    function int get_id_count(string id); return m_id_count.exists(id) ? m_id_count[id] : 0; endfunction

    function void report(uvm_severity severity, string path, string id, string message, string filename, int line);
      string where_from = filename == "" ? "" : $sformatf("%s(%0d) ", filename, line);
      m_count[severity] = get_severity_count(severity) + 1;
      m_id_count[id] = get_id_count(id) + 1;
      $xray("report", severity, id, message, path, filename, line);
      $display("%s %s@ %0t: %s [%s] %s", severity.name(), where_from, $time, path, id, message);
      if (severity == UVM_FATAL) begin
        report_summarize();
        $finish;
      end
    endfunction

    function void report_summarize();
      $display("\n--- UVM Report Summary ---\n\n** Report counts by severity");
      $display("UVM_INFO :%5d", get_severity_count(UVM_INFO));
      $display("UVM_WARNING :%5d", get_severity_count(UVM_WARNING));
      $display("UVM_ERROR :%5d", get_severity_count(UVM_ERROR));
      $display("UVM_FATAL :%5d", get_severity_count(UVM_FATAL));
      $display("** Report counts by id");
      foreach (m_id_count[id]) $display("[%s] %5d", id, m_id_count[id]);
    endfunction
  endclass

  // Used outside of components: in modules, and in plain objects.
  int m_verbosity = UVM_MEDIUM;
  function automatic bit uvm_report_enabled(int verbosity, uvm_severity severity = UVM_INFO, string id = "");
    return severity != UVM_INFO || verbosity <= m_verbosity;
  endfunction
  function automatic void uvm_report_info(string id, string message, int verbosity = UVM_MEDIUM, string filename = "", int line = 0);
    uvm_report_server s = uvm_report_server::get_server(); if (verbosity <= m_verbosity) s.report(UVM_INFO, "reporter", id, message, filename, line);
  endfunction
  function automatic void uvm_report_warning(string id, string message, int verbosity = UVM_MEDIUM, string filename = "", int line = 0);
    uvm_report_server s = uvm_report_server::get_server(); s.report(UVM_WARNING, "reporter", id, message, filename, line);
  endfunction
  function automatic void uvm_report_error(string id, string message, int verbosity = UVM_LOW, string filename = "", int line = 0);
    uvm_report_server s = uvm_report_server::get_server(); s.report(UVM_ERROR, "reporter", id, message, filename, line);
  endfunction
  function automatic void uvm_report_fatal(string id, string message, int verbosity = UVM_NONE, string filename = "", int line = 0);
    uvm_report_server s = uvm_report_server::get_server(); s.report(UVM_FATAL, "reporter", id, message, filename, line);
  endfunction

  // The real one has settings for how to compare. Here it only exists so that do_compare has its usual arguments.
  class uvm_comparer extends uvm_object;
    function new(string name = ""); super.new(name); endfunction
  endclass

  // Anything that reports under its own name: components, sequences and items.
  virtual class uvm_report_object extends uvm_object;
    protected int m_verb = -1; // -1: follow the global setting
    local uvm_severity m_sev_over[uvm_severity];   // report every message of this severity as another one
    local uvm_severity m_sev_id_over[string];      // the same, for one id only
    function new(string name = ""); super.new(name); endfunction

    virtual function string m_report_path(); return get_full_name(); endfunction
    virtual function int m_max_verb(); return m_verb < 0 ? m_verbosity : m_verb; endfunction
    function void set_report_verbosity_level(int verbosity); m_verb = verbosity; endfunction
    function void set_report_severity_override(uvm_severity cur_severity, uvm_severity new_severity); m_sev_over[cur_severity] = new_severity; endfunction
    function void set_report_severity_id_override(uvm_severity cur_severity, string id, uvm_severity new_severity); m_sev_id_over[$sformatf("%0d %s", cur_severity, id)] = new_severity; endfunction
    function int get_report_verbosity_level(); return m_max_verb(); endfunction
    function bit uvm_report_enabled(int verbosity, uvm_severity severity = UVM_INFO, string id = "");
      return severity != UVM_INFO || verbosity <= m_max_verb();
    endfunction
    local function void m_send(uvm_severity severity, string id, string message, string filename, int line);
      uvm_report_server s = uvm_report_server::get_server();
      string key = $sformatf("%0d %s", severity, id);
      if (m_sev_id_over.exists(key)) severity = m_sev_id_over[key];
      else if (m_sev_over.exists(severity)) severity = m_sev_over[severity];
      s.report(severity, m_report_path(), id, message, filename, line);
    endfunction
    virtual function void uvm_report_info(string id, string message, int verbosity = UVM_MEDIUM, string filename = "", int line = 0);
      if (verbosity <= m_max_verb()) m_send(UVM_INFO, id, message, filename, line);
    endfunction
    virtual function void uvm_report_warning(string id, string message, int verbosity = UVM_MEDIUM, string filename = "", int line = 0);
      m_send(UVM_WARNING, id, message, filename, line);
    endfunction
    virtual function void uvm_report_error(string id, string message, int verbosity = UVM_LOW, string filename = "", int line = 0);
      m_send(UVM_ERROR, id, message, filename, line);
    endfunction
    virtual function void uvm_report_fatal(string id, string message, int verbosity = UVM_NONE, string filename = "", int line = 0);
      m_send(UVM_FATAL, id, message, filename, line);
    endfunction
  endclass

  // ------------------------------------------------------------------ factory

  // Does text match a pattern with * (anything) and ? (one character)?
  function automatic bit uvm_is_match(string expr, string str);
    int e = 0, s = 0, star = -1, back = 0;
    while (s < str.len()) begin
      if (e < expr.len() && expr[e] == "*") begin star = e++; back = s; end
      else if (e < expr.len() && (expr[e] == "?" || expr[e] == str[s])) begin e++; s++; end
      else if (star >= 0) begin e = star + 1; s = ++back; end
      else return 0;
    end
    while (e < expr.len() && expr[e] == "*") e++;
    return e == expr.len();
  endfunction

  class uvm_factory;
    local static uvm_factory m_inst;
    local uvm_object_wrapper m_types[string];       // every registered class, by name
    local uvm_object_wrapper m_type_over[string];   // "whenever X is asked for, make Y"
    local string m_inst_type[$], m_inst_path[$];    // "make Y, but only at this path"
    local uvm_object_wrapper m_inst_over[$];

    static function uvm_factory get();
      if (m_inst == null) m_inst = new();
      return m_inst;
    endfunction

    function void register(uvm_object_wrapper obj); m_types[obj.get_type_name()] = obj; endfunction
    function uvm_object_wrapper find_wrapper_by_name(string type_name); return m_types.exists(type_name) ? m_types[type_name] : null; endfunction

    function void set_type_override_by_type(uvm_object_wrapper original_type, uvm_object_wrapper override_type, bit replace = 1);
      if (replace || !m_type_over.exists(original_type.get_type_name())) m_type_over[original_type.get_type_name()] = override_type;
    endfunction
    function void set_inst_override_by_type(uvm_object_wrapper original_type, uvm_object_wrapper override_type, string full_inst_path);
      m_inst_type.push_back(original_type.get_type_name());
      m_inst_path.push_back(full_inst_path);
      m_inst_over.push_back(override_type);
    endfunction

    // Instance overrides win over type overrides, and an override can itself be overridden.
    function uvm_object_wrapper find_override(uvm_object_wrapper asked, string path);
      string name = asked.get_type_name();
      foreach (m_inst_type[i])
        if (m_inst_type[i] == name && uvm_is_match(m_inst_path[i], path)) return m_inst_over[i] == asked ? asked : find_override(m_inst_over[i], path);
      if (m_type_over.exists(name) && m_type_over[name] != asked) return find_override(m_type_over[name], path);
      return asked;
    endfunction

    function uvm_object create_object_by_type(uvm_object_wrapper asked, string parent_inst_path = "", string name = "");
      uvm_object_wrapper w = find_override(asked, parent_inst_path == "" ? name : {parent_inst_path, ".", name});
      $xray("factory", asked.get_type_name(), w.get_type_name(), parent_inst_path, name);
      return w.create_object(name);
    endfunction
    function uvm_component create_component_by_type(uvm_object_wrapper asked, string parent_inst_path = "", string name = "", uvm_component parent = null);
      uvm_object_wrapper w = find_override(asked, parent_inst_path == "" ? name : {parent_inst_path, ".", name});
      $xray("factory", asked.get_type_name(), w.get_type_name(), parent_inst_path, name);
      return w.create_component(name, parent);
    endfunction

    function void print(int all_types = 1);
      $display("#### Factory Configuration (*)");
      foreach (m_type_over[t]) $display("  Type override: %s -> %s", t, m_type_over[t].get_type_name());
      foreach (m_inst_type[i]) $display("  Instance override: %s -> %s at %s", m_inst_type[i], m_inst_over[i].get_type_name(), m_inst_path[i]);
      if (all_types > 0) foreach (m_types[t]) $display("  Registered: %s", t);
    endfunction
  endclass

  // type_id is one of these two. create() asks the factory, which is what makes overrides possible.
  class uvm_object_registry #(type T = uvm_object, string Tname = "<unknown>") extends uvm_object_wrapper;
    typedef uvm_object_registry #(T, Tname) this_type;
    local static this_type me = get();
    static function this_type get();
      if (me == null) begin
        uvm_factory f = uvm_factory::get();
        me = new();
        if (Tname != "<unknown>") f.register(me);
      end
      return me;
    endfunction
    virtual function string get_type_name(); return Tname; endfunction
    virtual function uvm_object create_object(string name = "");
      T obj = new();
      if (name != "") obj.set_name(name);
      return obj;
    endfunction
    static function T create(string name = "", uvm_component parent = null, string contxt = "");
      uvm_factory f = uvm_factory::get();
      uvm_object obj = f.create_object_by_type(get(), parent == null ? contxt : m_path(parent), name);
      if (!$cast(create, obj)) uvm_report_fatal("FCTTYP", $sformatf("Factory did not return an object of type '%s'. A component of type '%s' was returned instead. Name=%s Parent=null contxt=%s", Tname, obj.get_type_name(), name, contxt));
    endfunction
    static function void set_type_override(uvm_object_wrapper override_type, bit replace = 1);
      uvm_factory f = uvm_factory::get();
      f.set_type_override_by_type(get(), override_type, replace);
    endfunction
    static function void set_inst_override(uvm_object_wrapper override_type, string inst_path, uvm_component parent = null);
      uvm_factory f = uvm_factory::get();
      f.set_inst_override_by_type(get(), override_type, parent == null ? inst_path : {m_path(parent), ".", inst_path});
    endfunction
  endclass

  class uvm_component_registry #(type T = uvm_component, string Tname = "<unknown>") extends uvm_object_wrapper;
    typedef uvm_component_registry #(T, Tname) this_type;
    local static this_type me = get();
    static function this_type get();
      if (me == null) begin
        uvm_factory f = uvm_factory::get();
        me = new();
        if (Tname != "<unknown>") f.register(me);
      end
      return me;
    endfunction
    virtual function string get_type_name(); return Tname; endfunction
    virtual function uvm_component create_component(string name, uvm_component parent);
      T obj = new(name, parent);
      return obj;
    endfunction
    static function T create(string name, uvm_component parent, string contxt = "");
      uvm_factory f = uvm_factory::get();
      uvm_component obj = f.create_component_by_type(get(), parent == null ? contxt : m_path(parent), name, parent);
      if (!$cast(create, obj)) uvm_report_fatal("FCTTYP", $sformatf("Factory did not return a component of type '%s'. A component of type '%s' was returned instead. Name=%s Parent=%s contxt=%s", Tname, obj.get_type_name(), name, parent == null ? "null" : parent.get_type_name(), contxt));
    endfunction
    static function void set_type_override(uvm_object_wrapper override_type, bit replace = 1);
      uvm_factory f = uvm_factory::get();
      f.set_type_override_by_type(get(), override_type, replace);
    endfunction
    static function void set_inst_override(uvm_object_wrapper override_type, string inst_path, uvm_component parent = null);
      uvm_factory f = uvm_factory::get();
      f.set_inst_override_by_type(get(), override_type, parent == null ? inst_path : {m_path(parent), ".", inst_path});
    endfunction
  endclass

  function automatic string m_path(uvm_component c); return c.get_full_name(); endfunction

  // ------------------------------------------------------------------ phases

  class uvm_phase extends uvm_object;
    int m_raised;      // objections up right now
    bit m_ever;        // was one ever raised?
    int m_by[string];  // who holds them
    time m_drain;

    function new(string name = "uvm_phase"); super.new(name); endfunction

    virtual function void raise_objection(uvm_object obj, string description = "", int count = 1);
      string who = obj == null ? "uvm_top" : obj.get_full_name();
      m_raised += count;
      m_ever = 1;
      if (!m_by.exists(who)) m_by[who] = 0;
      m_by[who] += count;
      $xray("objection", "raise", who, m_raised, description);
    endfunction
    virtual function void drop_objection(uvm_object obj, string description = "", int count = 1);
      string who = obj == null ? "uvm_top" : obj.get_full_name();
      if (!m_by.exists(who) || m_by[who] < count) begin
        uvm_report_server s = uvm_report_server::get_server();
        s.report(UVM_FATAL, {get_name(), "_objection"}, "OBJTN_ZERO", $sformatf("Object \"%s\" attempted to drop objection '%s_objection' count below zero", who, get_name()), "", 0);
        return;
      end
      m_raised -= count;
      m_by[who] -= count;
      $xray("objection", "drop", who, m_raised, description);
    endfunction
    function int get_objection_count(uvm_object obj = null);
      if (obj == null) return m_raised;
      return m_by.exists(obj.get_full_name()) ? m_by[obj.get_full_name()] : 0;
    endfunction
    function uvm_phase get_objection(); return this; endfunction
    function void set_drain_time(uvm_object obj = null, time drain = 0); m_drain = drain; endfunction
  endclass

  // ------------------------------------------------------------------ components

  virtual class uvm_component extends uvm_report_object;
    uvm_component m_parent;
    uvm_component m_children[string]; // walked in alphabetical order, as in the real library
    bit m_built;

    function new(string name, uvm_component parent);
      uvm_root top;
      uvm_component p;
      super.new(name);
      if (name == "__top__") return;
      top = uvm_root::get();
      p = parent == null ? top : parent;
      if (top.m_phase_no > 1)
        uvm_report_fatal("ILLCRT", {"It is illegal to create a component ('", name, "' under '", p.get_full_name(), "') after the build phase has ended."});
      if (p.m_children.exists(name))
        uvm_report_fatal("CLDEXT", $sformatf("Cannot set '%s' as a child of '%s', which already has a child by that name.", name, p.get_full_name()));
      m_parent = p;
      m_parent.m_children[name] = this;
      $xray("component", get_full_name(), get_type_name(), m_kind());
    endfunction

    virtual function string m_kind(); return "component"; endfunction
    virtual function string get_full_name();
      string up;
      if (m_parent == null) return get_name() == "__top__" ? "" : get_name();
      up = m_parent.get_full_name();
      return up == "" ? get_name() : {up, ".", get_name()};
    endfunction
    virtual function uvm_component get_parent(); return m_parent; endfunction
    function uvm_component get_child(string name); return m_children.exists(name) ? m_children[name] : null; endfunction
    function int get_num_children(); return m_children.num(); endfunction
    function int m_depth(); return m_parent == null ? 0 : m_parent.m_depth() + 1; endfunction
    function void set_report_verbosity_level_hier(int verbosity);
      set_report_verbosity_level(verbosity);
      foreach (m_children[c]) m_children[c].set_report_verbosity_level_hier(verbosity);
    endfunction

    // The phases, in order. Only run_phase is a task, so only run_phase can take time.
    virtual function void build_phase(uvm_phase phase); endfunction
    virtual function void connect_phase(uvm_phase phase); endfunction
    virtual function void end_of_elaboration_phase(uvm_phase phase); endfunction
    virtual function void start_of_simulation_phase(uvm_phase phase); endfunction
    virtual task run_phase(uvm_phase phase); endtask
    virtual function void extract_phase(uvm_phase phase); endfunction
    virtual function void check_phase(uvm_phase phase); endfunction
    virtual function void report_phase(uvm_phase phase); endfunction
    virtual function void final_phase(uvm_phase phase); endfunction
    virtual function void m_resolve(); endfunction

    // Factory shortcuts
    static function void set_type_override_by_type(uvm_object_wrapper original_type, uvm_object_wrapper override_type, bit replace = 1);
      uvm_factory f = uvm_factory::get();
      f.set_type_override_by_type(original_type, override_type, replace);
    endfunction
    function void set_inst_override_by_type(string relative_inst_path, uvm_object_wrapper original_type, uvm_object_wrapper override_type);
      uvm_factory f = uvm_factory::get();
      f.set_inst_override_by_type(original_type, override_type, relative_inst_path == "" ? get_full_name() : {get_full_name(), ".", relative_inst_path});
    endfunction

    function void m_print(string indent);
      $display("%s%s (%s)", indent, get_name(), get_type_name());
      foreach (m_children[c]) m_children[c].m_print({indent, "  "});
    endfunction
  endclass

  class uvm_root extends uvm_component;
    local static uvm_root m_inst;
    int m_phase_no;          // 1 build, 2 connect, ... so late components can be refused
    bit finish_on_completion = 1;
    time phase_timeout = 9200s;
    uvm_component m_order[$];

    function new(); super.new("__top__", null); endfunction
    static function uvm_root get();
      if (m_inst == null) m_inst = new();
      return m_inst;
    endfunction
    virtual function string get_full_name(); return ""; endfunction
    virtual function string m_report_path(); return "reporter"; endfunction
    function void set_timeout(time timeout, bit overridable = 1); phase_timeout = timeout; endfunction
    function void print_topology(); $display("UVM testbench topology:"); foreach (m_children[c]) m_children[c].m_print("  "); endfunction

    // build_phase goes top-down: a parent runs first, and creates the children that run next.
    local function void m_build(uvm_component c, uvm_phase phase);
      if (c != this) begin
        $xray("phase_of", c.get_full_name(), "build");
        c.build_phase(phase);
        c.m_built = 1;
      end
      foreach (c.m_children[n]) m_build(c.m_children[n], phase);
    endfunction
    // Most other phases go bottom-up.
    local function void m_collect(uvm_component c);
      foreach (c.m_children[n]) m_collect(c.m_children[n]);
      if (c != this) m_order.push_back(c);
    endfunction

    local function void m_begin(string name); m_phase_no++; $xray("phase", name); endfunction

    task run_test(string test_name = "");
      string from_cmd;
      uvm_phase ph;
      uvm_factory f = uvm_factory::get();
      uvm_object_wrapper w;
      uvm_component test;
      uvm_report_server server = uvm_report_server::get_server();
      string where_from = $sformatf("call to run_test(%s)", test_name);
      if ($value$plusargs("UVM_TESTNAME=%s", from_cmd)) begin test_name = from_cmd; where_from = {"command line +UVM_TESTNAME=", test_name}; end
      if (test_name == "") begin uvm_report_fatal("NOCOMP", "No components instantiated. You must either instantiate at least one component before calling run_test or use run_test to do so. To run a test using run_test, use +UVM_TESTNAME or supply the test name in the argument to run_test(). Exiting simulation."); return; end
      w = f.find_wrapper_by_name(test_name);
      if (w == null) begin uvm_report_warning("BDTYP", {"Cannot create a component of type '", test_name, "' because it is not registered with the factory."}); uvm_report_fatal("INVTST", $sformatf("Requested test from %s not found.", where_from)); return; end
      uvm_report_info("RNTST", {"Running test ", test_name, "..."}, UVM_LOW);

      m_begin("build");
      ph = new("build");
      test = f.create_component_by_type(w, "", "uvm_test_top", null);
      m_build(this, ph);
      m_collect(this);
      m_begin("connect");             ph = new("connect");             foreach (m_order[i]) m_order[i].connect_phase(ph);
      foreach (m_order[i]) m_order[i].m_resolve();
      if (server.get_severity_count(UVM_ERROR) > 0) begin uvm_report_fatal("BUILDERR", "stopping due to build errors", UVM_NONE); return; end
      m_begin("end_of_elaboration");  ph = new("end_of_elaboration");  foreach (m_order[i]) m_order[i].end_of_elaboration_phase(ph);
      m_begin("start_of_simulation"); ph = new("start_of_simulation"); foreach (m_order[i]) m_order[i].start_of_simulation_phase(ph);
      m_begin("run");                 ph = new("run");                 m_run(ph);
      m_begin("extract");             ph = new("extract");             foreach (m_order[i]) m_order[i].extract_phase(ph);
      m_begin("check");               ph = new("check");               foreach (m_order[i]) m_order[i].check_phase(ph);
      m_begin("report");              ph = new("report");              foreach (m_order[i]) m_order[i].report_phase(ph);
      m_begin("final");               ph = new("final");               foreach (m_order[i]) m_order[i].final_phase(ph);
      $xray("phase", "done");
      server.report_summarize();
      if (finish_on_completion) $finish;
    endtask

    // Every run_phase starts together. The phase ends when no objections are left,
    // and whatever is still running at that moment is stopped, even in the middle of something.
    local task m_run(uvm_phase phase);
      fork
        begin
          foreach (m_order[i]) begin
            automatic uvm_component c = m_order[i];
            fork c.run_phase(phase); join_none
          end
          fork
            begin
              repeat (4) #0; // let everyone reach their first wait
              do begin
                wait (phase.m_raised == 0);
                if (phase.m_ever && phase.m_drain > 0) #(phase.m_drain);
                repeat (2) #0;
              end while (phase.m_raised != 0);
              $xray("run_end", phase.m_ever);
            end
            begin
              #(phase_timeout);
              uvm_report_fatal("PH_TIMEOUT", $sformatf("Explicit timeout of %0t hit, indicating a probable testbench issue", phase_timeout));
            end
          join_any
          disable fork;
        end
      join
    endtask
  endclass

  const uvm_root uvm_top = uvm_root::get();

  task automatic run_test(string test_name = "");
    uvm_root top = uvm_root::get();
    string v;
    if ($value$plusargs("UVM_VERBOSITY=%s", v)) begin
      case (v)
        "UVM_NONE": m_verbosity = UVM_NONE;
        "UVM_LOW": m_verbosity = UVM_LOW;
        "UVM_MEDIUM": m_verbosity = UVM_MEDIUM;
        "UVM_HIGH": m_verbosity = UVM_HIGH;
        "UVM_FULL": m_verbosity = UVM_FULL;
        "UVM_DEBUG": m_verbosity = UVM_DEBUG;
        default: m_verbosity = v.atoi();
      endcase
    end
    top.run_test(test_name);
  endtask

  // ------------------------------------------------------------------ config_db

  // A shelf shared by the whole testbench. set() leaves a value for a path, get() picks it up.
  class uvm_config_db #(type T = int);
    local static string m_path_of[$], m_field[$];
    local static T m_value[$];
    local static int m_prec[$];

    static function void set(uvm_component cntxt, string inst_name, string field_name, T value);
      uvm_root top = uvm_root::get();
      string path = cntxt == null ? "" : cntxt.get_full_name();
      path = path == "" ? inst_name : inst_name == "" ? path : {path, ".", inst_name};
      m_path_of.push_back(path);
      m_field.push_back(field_name);
      m_value.push_back(value);
      // While building, a value set higher in the tree beats one set lower down.
      m_prec.push_back(top.m_phase_no == 1 && cntxt != null ? 1000 - cntxt.m_depth() : 1000);
      $xray("config", "set", path, field_name);
    endfunction

    static function int m_find(uvm_component cntxt, string inst_name, string field_name, output string path);
      int best = -1;
      path = cntxt == null ? "" : cntxt.get_full_name();
      path = path == "" ? inst_name : inst_name == "" ? path : {path, ".", inst_name};
      foreach (m_path_of[i])
        if (m_field[i] == field_name && uvm_is_match(m_path_of[i], path) && (best < 0 || m_prec[i] >= m_prec[best])) best = i;
      return best;
    endfunction

    static function bit get(uvm_component cntxt, string inst_name, string field_name, inout T value);
      string path;
      int i = m_find(cntxt, inst_name, field_name, path);
      $xray("config", i < 0 ? "miss" : "hit", path, field_name);
      if (i < 0) return 0;
      value = m_value[i];
      return 1;
    endfunction

    static function bit exists(uvm_component cntxt, string inst_name, string field_name, bit spell_chk = 0);
      string path;
      return m_find(cntxt, inst_name, field_name, path) >= 0;
    endfunction
  endclass

  // ------------------------------------------------------------------ analysis ports

  // One write() reaches every listener. The listeners get the same object, not a copy.
  virtual class uvm_analysis_if #(type T = int) extends uvm_component;
    protected uvm_analysis_if #(T) m_to[$];
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function string m_kind(); return "port"; endfunction
    virtual function bit m_is_imp(); return 0; endfunction
    virtual function void connect(uvm_analysis_if #(T) provider);
      m_to.push_back(provider);
      $xray("connect", get_full_name(), provider.get_full_name());
    endfunction
    function int size(); return m_to.size(); endfunction
    virtual function void write(T t);
      m_note(t);
      foreach (m_to[i]) m_to[i].write(t);
    endfunction
    protected function void m_note(T t); $xray(m_is_imp() ? "receive" : "broadcast", get_full_name(), t); endfunction
  endclass

  class uvm_analysis_port #(type T = int) extends uvm_analysis_if #(T);
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
  endclass

  class uvm_analysis_export #(type T = int) extends uvm_analysis_if #(T);
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function void m_resolve();
      if (m_to.size() == 0) uvm_report_error("Connection Error", "connection count of 0 does not meet required minimum of 1");
    endfunction
  endclass

  // The end of the line: calls write() on the component that owns it.
  class uvm_analysis_imp #(type T = int, type IMP = int) extends uvm_analysis_if #(T);
    local IMP m_imp;
    function new(string name, IMP imp); super.new(name, imp); m_imp = imp; endfunction
    virtual function void write(T t); m_note(t); m_imp.write(t); endfunction
    virtual function bit m_is_imp(); return 1; endfunction
  endclass

  // Catches everything written to it, and lets a task pick the items up later with get().
  class uvm_tlm_analysis_fifo #(type T = int) extends uvm_component;
    uvm_analysis_imp #(T, uvm_tlm_analysis_fifo #(T)) analysis_export;
    local mailbox #(T) m;
    function new(string name, uvm_component parent = null); super.new(name, parent); analysis_export = new("analysis_export", this); m = new(); endfunction
    virtual function string m_kind(); return "fifo"; endfunction
    virtual function void write(T t); void'(m.try_put(t)); endfunction
    virtual task get(output T t); m.get(t); endtask
    virtual task peek(output T t); m.peek(t); endtask
    virtual function bit try_get(output T t); return m.try_get(t); endfunction
    virtual function int used(); return m.num(); endfunction
    virtual function bit is_empty(); return m.num() == 0; endfunction
  endclass

  // ------------------------------------------------------------------ sequence items and sequences

  virtual class uvm_transaction extends uvm_report_object;
    function new(string name = ""); super.new(name); endfunction
  endclass

  class uvm_sequence_item extends uvm_transaction;
    uvm_sequencer_base m_sequencer;
    uvm_sequence_base m_parent_sequence;
    function new(string name = "uvm_sequence_item"); super.new(name); endfunction
    virtual function string get_type_name(); return "uvm_sequence_item"; endfunction
    virtual function bit is_item(); return 1; endfunction
    function uvm_sequencer_base get_sequencer(); return m_sequencer; endfunction
    function void set_sequencer(uvm_sequencer_base sequencer); m_sequencer = sequencer; m_set_p_sequencer(); endfunction
    function uvm_sequence_base get_parent_sequence(); return m_parent_sequence; endfunction
    virtual function void m_set_p_sequencer(); endfunction
    function void set_item_context(uvm_sequence_base parent_seq, uvm_sequencer_base sequencer = null);
      m_parent_sequence = parent_seq;
      if (sequencer != null) m_sequencer = sequencer;
      else if (parent_seq != null) m_sequencer = parent_seq.m_sequencer;
      m_set_p_sequencer();
    endfunction
    function void set_id_info(uvm_sequence_item item); m_parent_sequence = item.m_parent_sequence; endfunction
    function string get_sequence_path(); return m_parent_sequence == null ? get_name() : {m_parent_sequence.get_sequence_path(), ".", get_name()}; endfunction
    virtual function string get_full_name(); return m_sequencer == null ? get_sequence_path() : {m_sequencer.get_full_name(), ".", get_sequence_path()}; endfunction
    // Messages show where the component path ends and the sequence begins.
    virtual function string m_report_path(); return m_sequencer == null ? get_sequence_path() : {m_sequencer.get_full_name(), "@@", get_sequence_path()}; endfunction
    virtual function int m_max_verb(); return m_sequencer == null ? super.m_max_verb() : m_sequencer.m_max_verb(); endfunction
  endclass

  virtual class uvm_sequence_base extends uvm_sequence_item;
    int m_priority = 100;
    bit m_running;
    bit do_not_randomize;
    function new(string name = "uvm_sequence"); super.new(name); endfunction
    virtual function bit is_item(); return 0; endfunction
    function int get_priority(); return m_priority; endfunction
    function void set_priority(int value); m_priority = value; endfunction

    // The hooks you can fill in. body() is where the work goes.
    virtual task pre_start(); endtask
    virtual task pre_body(); endtask
    virtual task pre_do(bit is_item); endtask
    virtual function void mid_do(uvm_sequence_item this_item); endfunction
    virtual task body(); uvm_report_warning("uvm_sequence_base", "Body definition undefined"); endtask
    virtual function void post_do(uvm_sequence_item this_item); endfunction
    virtual task post_body(); endtask
    virtual task post_start(); endtask

    virtual task start(uvm_sequencer_base sequencer, uvm_sequence_base parent_sequence = null, int this_priority = -1, bit call_pre_post = 1);
      m_sequencer = null;
      set_item_context(parent_sequence, sequencer);
      if (m_running) begin uvm_report_fatal("SEQ_NOT_DONE", {"Sequence ", get_full_name(), " already started"}); return; end
      m_priority = this_priority >= 0 ? this_priority : parent_sequence == null ? 100 : parent_sequence.get_priority();
      m_running = 1;
      $xray("sequence", "start", get_name(), get_type_name(), m_sequencer == null ? "" : m_sequencer.get_full_name(), get_inst_id(), parent_sequence == null ? -1 : parent_sequence.get_inst_id());
      #0;
      pre_start();
      if (call_pre_post) pre_body();
      if (parent_sequence != null) begin parent_sequence.pre_do(0); parent_sequence.mid_do(this); end
      body();
      if (parent_sequence != null) parent_sequence.post_do(this);
      if (call_pre_post) post_body();
      post_start();
      m_running = 0;
      if (m_sequencer != null) m_sequencer.m_sequence_exiting(this);
      $xray("sequence", "end", get_name(), get_type_name(), m_sequencer == null ? "" : m_sequencer.get_full_name(), get_inst_id(), -1);
    endtask

    // start_item waits for the sequencer to say "your turn". Randomize after it returns, so the values are fresh.
    virtual task start_item(uvm_sequence_item item, int set_priority = -1, uvm_sequencer_base sequencer = null);
      if (item == null) begin uvm_report_fatal("NULLITM", {"attempting to start a null item from sequence '", get_full_name(), "'"}); return; end
      if (!item.is_item()) begin uvm_report_fatal("SEQNOTITM", {"attempting to start a sequence using start_item() from sequence '", get_full_name(), "'. Use seq.start() instead."}); return; end
      if (sequencer == null) sequencer = item.get_sequencer();
      if (sequencer == null) sequencer = get_sequencer();
      if (sequencer == null) begin uvm_report_fatal("SEQ", {"neither the item's sequencer nor dedicated sequencer has been supplied to start item in ", get_full_name()}); return; end
      item.set_item_context(this, sequencer);
      sequencer.wait_for_grant(this, set_priority < 0 ? get_priority() : set_priority);
      pre_do(1);
    endtask

    // finish_item hands the item over, then waits until the driver calls item_done.
    virtual task finish_item(uvm_sequence_item item, int set_priority = -1);
      uvm_sequencer_base sequencer = item.get_sequencer();
      if (sequencer == null) begin uvm_report_fatal("STRITM", "sequence_item has null sequencer"); return; end
      mid_do(item);
      sequencer.send_request(this, item);
      sequencer.wait_for_item_done(this, item);
      post_do(item);
    endtask

    function uvm_sequence_item create_item(uvm_object_wrapper type_var, uvm_sequencer_base l_sequencer, string name);
      uvm_factory f = uvm_factory::get();
      uvm_object obj = f.create_object_by_type(type_var, get_full_name(), name);
      if (!$cast(create_item, obj)) uvm_report_fatal("CRTITM", "The factory did not return a sequence item");
      create_item.set_item_context(this, l_sequencer);
    endfunction

    // lock waits for its turn, then keeps the sequencer to itself. grab does the same but jumps the queue.
    task lock(uvm_sequencer_base sequencer = null); sequencer = sequencer == null ? m_sequencer : sequencer; sequencer.m_lock(this, 0); endtask
    task grab(uvm_sequencer_base sequencer = null); sequencer = sequencer == null ? m_sequencer : sequencer; sequencer.m_lock(this, 1); endtask
    function void unlock(uvm_sequencer_base sequencer = null); sequencer = sequencer == null ? m_sequencer : sequencer; sequencer.m_unlock(this); endfunction
    function void ungrab(uvm_sequencer_base sequencer = null); unlock(sequencer); endfunction

    virtual function void put_response(uvm_sequence_item response_item); endfunction
  endclass

  virtual class uvm_sequence #(type REQ = uvm_sequence_item, type RSP = REQ) extends uvm_sequence_base;
    REQ req;
    RSP rsp;
    protected RSP m_responses[$];
    function new(string name = "uvm_sequence"); super.new(name); endfunction
    virtual function void put_response(uvm_sequence_item response_item);
      RSP r;
      if (!$cast(r, response_item)) begin uvm_report_fatal("PUTRSP", "Failure to cast response in put_response"); return; end
      if (m_responses.size() == 8) begin uvm_report_error(get_full_name(), "Response queue overflow, response was dropped"); return; end
      m_responses.push_back(r);
    endfunction
    virtual task get_response(output RSP response, input int transaction_id = -1);
      wait (m_responses.size() > 0);
      response = m_responses.pop_front();
    endtask
  endclass

  // ------------------------------------------------------------------ sequencer

  class uvm_sequence_request;
    uvm_sequence_base seq;
    int prio;
    bit is_lock;
    bit granted;
  endclass

  class uvm_sequencer_base extends uvm_component;
    protected uvm_sequence_request m_queue[$]; // sequences waiting for their turn
    protected uvm_sequence_base m_locks[$];
    protected uvm_sequencer_arb_mode m_arbitration = UVM_SEQ_ARB_FIFO;
    uvm_sequence_item m_done_item; // the last item the driver finished
    int m_done_count;

    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function string m_kind(); return "sequencer"; endfunction
    function void set_arbitration(uvm_sequencer_arb_mode val); m_arbitration = val; endfunction
    function uvm_sequencer_arb_mode get_arbitration(); return m_arbitration; endfunction

    task wait_for_grant(uvm_sequence_base seq, int prio);
      uvm_sequence_request r = new();
      r.seq = seq;
      r.prio = prio;
      m_queue.push_back(r);
      $xray("queue", get_full_name(), seq.get_name(), seq.get_inst_id());
      wait (r.granted);
      $xray("grant", get_full_name(), seq.get_name(), seq.get_inst_id());
    endtask

    task m_lock(uvm_sequence_base seq, bit front);
      uvm_sequence_request r = new();
      r.seq = seq;
      r.is_lock = 1;
      if (front) m_queue.push_front(r); else m_queue.push_back(r);
      m_grant_locks();
      wait (r.granted);
      $xray("lock", get_full_name(), seq.get_name(), seq.get_inst_id());
    endtask
    function void m_unlock(uvm_sequence_base seq);
      int at[$] = m_locks.find_index with (item == seq);
      if (at.size() == 0) begin uvm_report_warning("SQRUNL", {"Sequence '", seq.get_full_name(), "' called ungrab / unlock, but didn't have lock"}); return; end
      m_locks.delete(at[0]);
      $xray("unlock", get_full_name(), seq.get_name(), seq.get_inst_id());
      m_grant_locks();
    endfunction

    // Is seq the sequence top, or was it started by it?
    protected function bit m_within(uvm_sequence_base seq, uvm_sequence_base top);
      while (seq != null && seq != top) seq = seq.m_parent_sequence;
      return seq != null;
    endfunction
    // Cleans up after a sequence that ended while it still waited for a turn or held a lock.
    function void m_sequence_exiting(uvm_sequence_base seq);
      for (int i = 0; i < m_queue.size(); )
        if (m_within(m_queue[i].seq, seq)) begin
          `uvm_error("SEQFINERR", $sformatf("Parent sequence '%s' should not finish before all items from itself and items from descendent sequences are processed.  The item request from the sequence '%s' is being removed.", seq.get_full_name(), m_queue[i].seq.get_full_name()))
          m_queue.delete(i);
        end
        else i++;
      for (int i = 0; i < m_locks.size(); )
        if (m_within(m_locks[i], seq)) begin
          `uvm_error("SEQFINERR", $sformatf("Parent sequence '%s' should not finish before locks from itself and descedent sequences are removed.  The lock held by the child sequence '%s' is being removed.", seq.get_full_name(), m_locks[i].get_full_name()))
          $xray("unlock", get_full_name(), m_locks[i].get_name(), m_locks[i].get_inst_id());
          m_locks.delete(i);
        end
        else i++;
      m_grant_locks();
    endfunction

    // While someone holds a lock, only that sequence and its children get turns.
    protected function bit m_blocked(uvm_sequence_base seq);
      foreach (m_locks[i]) begin
        uvm_sequence_base s = seq;
        while (s != null && s != m_locks[i]) s = s.m_parent_sequence;
        if (s == null) return 1;
      end
      return 0;
    endfunction
    protected function void m_grant_locks();
      // The first lock request that can be granted, even when ordinary requests came before it.
      foreach (m_queue[i])
        if (m_queue[i].is_lock && !m_blocked(m_queue[i].seq)) begin
          m_locks.push_back(m_queue[i].seq);
          m_queue[i].granted = 1;
          m_queue.delete(i);
          return;
        end
    endfunction

    // Who goes next? Returns a place in the queue, or -1.
    protected function int m_choose();
      int ok[$], top[$], best = 0, n;
      m_grant_locks();
      foreach (m_queue[i]) if (!m_queue[i].is_lock && !m_blocked(m_queue[i].seq)) ok.push_back(i);
      if (ok.size() == 0) return -1;
      case (m_arbitration)
        UVM_SEQ_ARB_FIFO: return ok[0];
        UVM_SEQ_ARB_RANDOM: return ok[$urandom_range(ok.size() - 1)];
        UVM_SEQ_ARB_WEIGHTED: begin
          foreach (ok[i]) best += m_queue[ok[i]].prio;
          n = $urandom_range(best - 1);
          foreach (ok[i]) begin
            if (n < m_queue[ok[i]].prio) return ok[i];
            n -= m_queue[ok[i]].prio;
          end
        end
        default: begin
          foreach (ok[i]) if (m_queue[ok[i]].prio > best) best = m_queue[ok[i]].prio;
          foreach (ok[i]) if (m_queue[ok[i]].prio == best) top.push_back(ok[i]);
          return m_arbitration == UVM_SEQ_ARB_STRICT_FIFO ? top[0] : top[$urandom_range(top.size() - 1)];
        end
      endcase
      return ok[0];
    endfunction
    protected task m_select();
      int n;
      repeat (2) #0; // give every sequence a chance to ask first
      n = m_choose();
      while (n < 0) begin
        wait (m_choose() >= 0);
        repeat (2) #0;
        n = m_choose();
      end
      m_queue[n].granted = 1;
      m_queue.delete(n);
    endtask

    virtual function void send_request(uvm_sequence_base seq, uvm_sequence_item item); endfunction
    task wait_for_item_done(uvm_sequence_base seq, uvm_sequence_item item);
      int seen = m_done_count;
      while (1) begin
        wait (m_done_count != seen);
        seen = m_done_count;
        if (m_done_item == item) return;
      end
    endtask
  endclass

  class uvm_sequencer #(type REQ = uvm_sequence_item, type RSP = REQ) extends uvm_sequencer_base;
    `uvm_component_param_utils(uvm_sequencer #(REQ, RSP))
    uvm_seq_item_pull_imp #(REQ, RSP) seq_item_export;
    protected REQ m_req[$];              // the item on its way to the driver: never more than one
    protected bit m_requested, m_called;

    function new(string name, uvm_component parent = null);
      super.new(name, parent);
      seq_item_export = new("seq_item_export", this);
      seq_item_export.m_sequencer = this;
    endfunction
    virtual function string get_type_name(); return "uvm_sequencer"; endfunction

    virtual function void send_request(uvm_sequence_base seq, uvm_sequence_item item);
      REQ r;
      if (!$cast(r, item)) begin uvm_report_fatal("SQRSNDREQCAST", "send_request failed to cast sequence item"); return; end
      $xray("send", get_full_name(), item, seq.get_name(), seq.get_inst_id());
      m_req.push_back(r);
    endfunction

    // Note that this only looks at the item. item_done is what takes it away.
    // Without item_done, the next call finds the same item still sitting there.
    task get_next_item(output REQ t);
      if (m_called) uvm_report_error(get_full_name(), "Get_next_item called twice without item_done or get in between", UVM_NONE);
      $xray("ask", get_full_name());
      if (!m_requested) m_select();
      m_requested = 1;
      m_called = 1;
      wait (m_req.size() > 0);
      t = m_req[0];
      $xray("got", get_full_name(), t);
    endtask

    // Like get_next_item, but gives back null when no sequence has anything ready.
    task try_next_item(output REQ t);
      if (m_called) uvm_report_error(get_full_name(), "get_next_item/try_next_item called twice without item_done or get in between", UVM_NONE);
      repeat (2) #0;
      if (m_choose() < 0) begin t = null; return; end
      get_next_item(t);
    endtask

    function void item_done(RSP item = null);
      m_requested = 0;
      m_called = 0;
      if (m_req.size() == 0) begin
        uvm_report_fatal("SQRBADITMDN", "Item_done() called with no outstanding requests. Each call to item_done() must be paired with a previous call to get_next_item().", UVM_NONE);
        return;
      end
      m_done_item = m_req.pop_front();
      m_done_count++;
      $xray("done", get_full_name(), m_done_item);
      if (item != null) put_response(item);
    endfunction

    // get = get_next_item + item_done in one call
    task get(output REQ t); get_next_item(t); item_done(); endtask
    task peek(output REQ t);
      if (!m_requested) m_select();
      m_requested = 1;
      wait (m_req.size() > 0);
      t = m_req[0];
    endtask

    function void put_response(RSP t);
      if (t == null) begin uvm_report_fatal("SQRPUT", "Driver put a null response", UVM_NONE); return; end
      if (t.m_parent_sequence == null) begin uvm_report_fatal("SQRPUT", "Driver put a response with null sequence_id", UVM_NONE); return; end
      $xray("response", get_full_name(), t);
      t.m_parent_sequence.put_response(t);
    endfunction
  endclass

  // The driver's end of the line to the sequencer. Every call goes straight through.
  class uvm_seq_item_pull_imp #(type REQ = int, type RSP = REQ) extends uvm_component;
    uvm_sequencer #(REQ, RSP) m_sequencer;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function string m_kind(); return "port"; endfunction
  endclass

  class uvm_seq_item_pull_port #(type REQ = int, type RSP = REQ) extends uvm_component;
    local uvm_sequencer #(REQ, RSP) m_sequencer;
    function new(string name, uvm_component parent, int min_size = 0, int max_size = 1); super.new(name, parent); endfunction
    virtual function string m_kind(); return "port"; endfunction
    function void connect(uvm_seq_item_pull_imp #(REQ, RSP) provider);
      m_sequencer = provider.m_sequencer;
      $xray("connect", get_full_name(), provider.get_full_name());
    endfunction
    function int size(); return m_sequencer != null; endfunction
    // The real library has no message here, only a warning from the driver before the run. Then your simulator stops with a null object error.
    local function void m_check();
      if (m_sequencer == null) m_parent.uvm_report_fatal("NOTCONNECTED", "This seq_item_port was never connected to a sequencer. Connect them in connect_phase. (With the real library you would see a null object error instead of this message.)");
    endfunction
    task get_next_item(output REQ t); m_check(); m_sequencer.get_next_item(t); endtask
    task try_next_item(output REQ t); m_check(); m_sequencer.try_next_item(t); endtask
    function void item_done(RSP item = null); m_check(); m_sequencer.item_done(item); endfunction
    task get(output REQ t); m_check(); m_sequencer.get(t); endtask
    task peek(output REQ t); m_check(); m_sequencer.peek(t); endtask
    task put(input RSP t); m_sequencer.put_response(t); endtask
    function void put_response(input RSP t); m_sequencer.put_response(t); endfunction
  endclass

  // ------------------------------------------------------------------ the parts you extend

  virtual class uvm_test extends uvm_component;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function string m_kind(); return "test"; endfunction
  endclass

  virtual class uvm_env extends uvm_component;
    function new(string name = "env", uvm_component parent = null); super.new(name, parent); endfunction
    virtual function string m_kind(); return "env"; endfunction
  endclass

  virtual class uvm_agent extends uvm_component;
    uvm_active_passive_enum is_active = UVM_ACTIVE;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function string m_kind(); return "agent"; endfunction
    virtual function void build_phase(uvm_phase phase);
      super.build_phase(phase);
      void'(uvm_config_db #(uvm_active_passive_enum)::get(this, "", "is_active", is_active));
    endfunction
    virtual function uvm_active_passive_enum get_is_active(); return is_active; endfunction
  endclass

  class uvm_driver #(type REQ = uvm_sequence_item, type RSP = REQ) extends uvm_component;
    uvm_seq_item_pull_port #(REQ, RSP) seq_item_port;
    REQ req;
    RSP rsp;
    function new(string name, uvm_component parent); super.new(name, parent); seq_item_port = new("seq_item_port", this); endfunction
    virtual function void end_of_elaboration_phase(uvm_phase phase);
      if (seq_item_port.size() < 1) `uvm_warning("DRVCONNECT", "seq_item_port (a uvm_seq_item_pull_port in uvm_driver) has not been connected to a sequencer")
    endfunction
    virtual function string m_kind(); return "driver"; endfunction
    virtual function string get_type_name(); return "uvm_driver #(REQ,RSP)"; endfunction
  endclass

  virtual class uvm_monitor extends uvm_component;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function string m_kind(); return "monitor"; endfunction
  endclass

  virtual class uvm_scoreboard extends uvm_component;
    function new(string name, uvm_component parent); super.new(name, parent); endfunction
    virtual function string m_kind(); return "scoreboard"; endfunction
  endclass

  virtual class uvm_subscriber #(type T = int) extends uvm_component;
    uvm_analysis_imp #(T, uvm_subscriber #(T)) analysis_export;
    function new(string name, uvm_component parent); super.new(name, parent); analysis_export = new("analysis_export", this); endfunction
    virtual function string m_kind(); return "subscriber"; endfunction
    pure virtual function void write(T t);
  endclass

  // The register layer lives in its own file.
  `include "uvm_reg.svh"

endpackage
