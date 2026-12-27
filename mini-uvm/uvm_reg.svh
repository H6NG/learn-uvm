// The register layer: a model of the chip's registers that the testbench can read and write by name.
// uvm_pkg includes this file. Same names, messages and behaviour as the real library for the parts it has.
//
// Every field remembers two values:
//   mirrored   what we believe is in the chip right now
//   desired    what we would like to be in the chip (set() changes it, update() writes it out)
//
// Left out: memories, backdoor access, callbacks, built-in coverage, register files, and blocks inside blocks.

  typedef bit [63:0] uvm_reg_data_t;
  typedef bit [63:0] uvm_reg_addr_t;
  typedef bit [7:0]  uvm_reg_byte_en_t;
  typedef bit [31:0] uvm_reg_cvr_t;

  typedef enum { UVM_IS_OK, UVM_NOT_OK, UVM_HAS_X } uvm_status_e;
  typedef enum { UVM_FRONTDOOR, UVM_BACKDOOR, UVM_PREDICT, UVM_DEFAULT_DOOR } uvm_door_e;
  typedef uvm_door_e uvm_path_e; // the name from before 1800.2
  parameter uvm_door_e UVM_DEFAULT_PATH = UVM_DEFAULT_DOOR;
  typedef enum { UVM_NO_CHECK, UVM_CHECK } uvm_check_e;
  typedef enum { UVM_NO_ENDIAN, UVM_LITTLE_ENDIAN, UVM_BIG_ENDIAN, UVM_LITTLE_FIFO, UVM_BIG_FIFO } uvm_endianness_e;
  typedef enum { UVM_REG, UVM_FIELD, UVM_MEM } uvm_elem_kind_e;
  typedef enum { UVM_READ, UVM_WRITE, UVM_BURST_READ, UVM_BURST_WRITE } uvm_access_e;
  typedef enum { UVM_NO_HIER, UVM_HIER } uvm_hier_e;
  typedef enum { UVM_PREDICT_DIRECT, UVM_PREDICT_READ, UVM_PREDICT_WRITE } uvm_predict_e;
  typedef enum uvm_reg_cvr_t { UVM_NO_COVERAGE = 0, UVM_CVR_REG_BITS = 1, UVM_CVR_ADDR_MAP = 2, UVM_CVR_FIELD_VALS = 4, UVM_CVR_ALL = -1 } uvm_coverage_model_e;

  typedef class uvm_reg;
  typedef class uvm_reg_block;
  typedef class uvm_reg_map;
  typedef class uvm_reg_map_info;

  function automatic void m_reg_missing(string what);
    uvm_report_fatal("NOT_SUPPORTED", {what, " exists in the real register layer, but this small library doesn't support it."});
  endfunction

  // ------------------------------------------------------------------ one access, seen from both sides

  // The register side: "read register ctrl" or "write 5 to register ctrl".
  class uvm_reg_item extends uvm_sequence_item;
    `uvm_object_utils(uvm_reg_item)
    uvm_elem_kind_e element_kind;
    uvm_object element;           // the register
    uvm_access_e kind;
    uvm_reg_data_t value[];
    uvm_status_e status;
    uvm_reg_map local_map, map;
    uvm_door_e path;
    uvm_sequence_base parent;
    int prior = -1;
    uvm_object extension;

    function new(string name = ""); super.new(name); value = new[1]; endfunction

    virtual function void set_element_kind(uvm_elem_kind_e element_kind); this.element_kind = element_kind; endfunction
    virtual function uvm_elem_kind_e get_element_kind(); return element_kind; endfunction
    virtual function void set_element(uvm_object element); this.element = element; endfunction
    virtual function uvm_object get_element(); return element; endfunction
    virtual function void set_kind(uvm_access_e kind); this.kind = kind; endfunction
    virtual function uvm_access_e get_kind(); return kind; endfunction
    virtual function void set_value(uvm_reg_data_t value, int unsigned idx = 0); this.value[idx] = value; endfunction
    virtual function uvm_reg_data_t get_value(int unsigned idx = 0); return value[idx]; endfunction
    virtual function void set_status(uvm_status_e status); this.status = status; endfunction
    virtual function uvm_status_e get_status(); return status; endfunction
    virtual function void set_map(uvm_reg_map map); this.map = map; endfunction
    virtual function uvm_reg_map get_map(); return map; endfunction
    virtual function uvm_reg_map get_local_map(); return local_map; endfunction
    virtual function void set_door(uvm_door_e door); path = door; endfunction
    virtual function uvm_door_e get_door(); return path; endfunction
    virtual function uvm_sequence_base get_parent_sequence(); return parent; endfunction
    virtual function uvm_object get_extension(); return extension; endfunction

    virtual function string convert2string();
      return $sformatf("kind=%s ele_kind=%s ele_name=%s value=%0h map=%s path=%s status=%s", kind.name(), element_kind.name(),
        element == null ? "null" : element.get_full_name(), value[0], map == null ? "null" : m_map_name(map), path.name(), status.name());
    endfunction
  endclass

  // The bus side: the same access as an address and data, but not yet in the words of a particular bus.
  typedef struct {
    uvm_access_e      kind;
    uvm_reg_addr_t    addr;
    uvm_reg_data_t    data;
    int               n_bits;
    uvm_reg_byte_en_t byte_en;
    uvm_status_e      status;
  } uvm_reg_bus_op;

  // The adapter translates between the two. You write both functions, because only you know your bus item.
  virtual class uvm_reg_adapter extends uvm_object;
    bit supports_byte_enable;
    bit provides_responses;  // set this when your driver sends its answer back in a separate response item
    local uvm_reg_item m_item;
    function new(string name = ""); super.new(name); endfunction
    pure virtual function uvm_sequence_item reg2bus(const ref uvm_reg_bus_op rw);
    pure virtual function void bus2reg(uvm_sequence_item bus_item, ref uvm_reg_bus_op rw);
    virtual function uvm_reg_item get_item(); return m_item; endfunction
    virtual function void m_set_item(uvm_reg_item item); m_item = item; endfunction
  endclass

  // Stands in as the parent of a bus item when you didn't give one, and catches the driver's responses.
  class uvm_reg_seq_base extends uvm_sequence_base;
    `uvm_object_utils(uvm_reg_seq_base)
    uvm_sequence_item m_answers[$];
    function new(string name = "uvm_reg_seq_base"); super.new(name); endfunction
    virtual function void put_response(uvm_sequence_item response_item); m_answers.push_back(response_item); endfunction
  endclass

  // Every call that goes to the chip ends with these optional arguments. You will rarely need more than parent.
  `define m_uvm_access_args input uvm_door_e path = UVM_DEFAULT_DOOR, input uvm_reg_map map = null, input uvm_sequence_base parent = null, input int prior = -1, input uvm_object extension = null, input string fname = "", input int lineno = 0
  `define m_uvm_access_args_no_parent input uvm_door_e path = UVM_DEFAULT_DOOR, input uvm_reg_map map = null, input int prior = -1, input uvm_object extension = null, input string fname = "", input int lineno = 0

  // ------------------------------------------------------------------ fields

  // A few neighbouring bits with one job. The access policy says what a read or a write does to them:
  // RW holds what you write, RO ignores writes, W1C clears the bits where you write a 1, RC clears itself when read, ...
  class uvm_reg_field extends uvm_object;
    `uvm_object_utils(uvm_reg_field)
    rand uvm_reg_data_t value;      // for constraints. After randomize() it becomes the desired value
    uvm_reg_data_t m_mirrored, m_desired;
    uvm_reg_data_t m_reset[string];
    uvm_reg        m_parent;
    int unsigned   m_lsb, m_size;
    string         m_access;
    bit            m_volatile;      // can the chip change this field on its own?
    bit            m_alone;         // may it be accessed without its neighbours?
    bit            m_written;       // for W1 and WO1, which only listen to the first write
    uvm_check_e    m_check;         // compare this field in mirror(UVM_CHECK)?

    constraint uvm_reg_field_valid { if (64 > m_size) value < (64'h1 << m_size); }

    function new(string name = "uvm_reg_field"); super.new(name); endfunction

    function void configure(uvm_reg parent, int unsigned size, int unsigned lsb_pos, string access, bit volatile, uvm_reg_data_t reset, bit has_reset, bit is_rand, bit individually_accessible);
      m_parent = parent;
      if (size == 0) begin uvm_report_error("RegModel", $sformatf("Field \"%s\" cannot have 0 bits", get_full_name())); size = 1; end
      m_size = size;
      m_lsb = lsb_pos;
      m_access = access.toupper();
      m_volatile = volatile;
      m_alone = individually_accessible;
      m_check = volatile ? UVM_NO_CHECK : UVM_CHECK;
      if (has_reset) set_reset(reset);
      m_parent.add_field(this);
      if (!(m_access inside {"RO", "RW", "RC", "RS", "WRC", "WRS", "WC", "WS", "WSRC", "WCRS", "W1C", "W1S", "W1T", "W0C", "W0S", "W0T",
                             "W1SRC", "W1CRS", "W0SRC", "W0CRS", "WO", "WOC", "WOS", "W1", "WO1"})) begin
        uvm_report_error("RegModel", {"Access policy '", access, "' for field '", get_full_name(), "' is not defined. Setting to RW"});
        m_access = "RW";
      end
      // Randomizing only makes sense for fields that keep what you write.
      if (!is_rand || !(m_access inside {"RW", "WRC", "WRS", "WO", "W1", "WO1"})) begin
        value.rand_mode(0);
        uvm_reg_field_valid.constraint_mode(0);
      end
    endfunction

    virtual function string get_full_name(); return {m_parent.get_full_name(), ".", get_name()}; endfunction
    virtual function uvm_reg get_parent(); return m_parent; endfunction
    virtual function uvm_reg get_register(); return m_parent; endfunction
    virtual function int unsigned get_lsb_pos(); return m_lsb; endfunction
    virtual function int unsigned get_n_bits(); return m_size; endfunction
    virtual function bit is_volatile(); return m_volatile; endfunction
    virtual function void set_volatility(bit volatile); m_volatile = volatile; endfunction
    virtual function void set_compare(uvm_check_e check = UVM_CHECK); m_check = check; endfunction
    virtual function uvm_check_e get_compare(); return m_check; endfunction
    function uvm_reg_data_t m_mask(); return (64'h1 << m_size) - 1; endfunction

    // The policy as seen through a map. A map can take rights away: an RW field in an RO map can only be read.
    virtual function string get_access(uvm_reg_map map = null);
      string rights = m_parent.get_rights(map);
      if (rights == "RO") case (m_access)
        "WO", "WOC", "WOS", "WO1": return "NOACCESS";
        "RC", "WRC", "W1SRC", "W0SRC", "WSRC": return "RC";
        "RS", "WRS", "W1CRS", "W0CRS", "WCRS": return "RS";
        default: return "RO";
      endcase
      if (rights == "WO") case (m_access)
        "RO", "RC", "RS": return "NOACCESS";
        "RW", "WRC", "WRS": return "WO";
        "W1SRC", "W0SRC", "W1CRS", "W0CRS", "WCRS", "WSRC": return m_access.substr(0, m_access.len() - 3); // loses its read effect
      endcase
      return m_access;
    endfunction

    // The heart of the model: what does the field hold after this write?
    function uvm_reg_data_t m_after_write(string access, uvm_reg_data_t now, uvm_reg_data_t wr);
      case (access)
        "RO", "RC", "RS", "NOACCESS": m_after_write = now;
        "WC", "WCRS", "WOC":          m_after_write = 0;
        "WS", "WSRC", "WOS":          m_after_write = '1;
        "W1C", "W1CRS":               m_after_write = now & ~wr;
        "W1S", "W1SRC":               m_after_write = now | wr;
        "W1T":                        m_after_write = now ^ wr;
        "W0C", "W0CRS":               m_after_write = now & wr;
        "W0S", "W0SRC":               m_after_write = now | ~wr;
        "W0T":                        m_after_write = now ^ ~wr;
        "W1", "WO1":                  m_after_write = m_written ? now : wr;
        default:                      m_after_write = wr; // RW, WO, WRC, WRS
      endcase
      return m_after_write & m_mask();
    endfunction

    // And after this read? Fields you can't read stay as they are.
    function uvm_reg_data_t m_after_read(string access, uvm_reg_data_t now, uvm_reg_data_t rd);
      case (access)
        "RC", "WRC", "WSRC", "W1SRC", "W0SRC": return 0;
        "RS", "WRS", "WCRS", "W1CRS", "W0CRS": return m_mask();
        "WO", "WOC", "WOS", "WO1", "NOACCESS": return now;
        default: return rd & m_mask();
      endcase
    endfunction

    // Update the mirror. DIRECT means "take my word for it"; READ and WRITE follow the access policy.
    function void m_predict(uvm_reg_data_t seen, uvm_predict_e kind, uvm_reg_map map);
      case (kind)
        UVM_PREDICT_WRITE: begin seen = m_after_write(get_access(map), m_mirrored, seen); m_written = 1; end
        UVM_PREDICT_READ:  seen = m_after_read(get_access(map), m_mirrored, seen);
      endcase
      m_mirrored = seen & m_mask();
      m_desired = m_mirrored;
      value = m_mirrored;
    endfunction

    virtual function bit predict(uvm_reg_data_t value, uvm_reg_byte_en_t be = -1, uvm_predict_e kind = UVM_PREDICT_DIRECT, uvm_door_e path = UVM_FRONTDOOR, uvm_reg_map map = null, string fname = "", int lineno = 0);
      predict = 1;
      if (!be[0]) return 1;
      if (kind == UVM_PREDICT_DIRECT && m_parent.is_busy()) begin
        uvm_report_warning("RegModel", {"Trying to predict value of field '", get_name(), "' while register '", m_parent.get_full_name(), "' is being accessed"});
        predict = 0;
      end
      m_predict(value, kind, map);
      m_parent.m_show();
    endfunction

    // What to write to get from the mirrored to the desired value. To keep a W1C bit, write 0 to it.
    function uvm_reg_data_t m_to_write();
      case (m_access)
        "W1C", "W1CRS", "W0S", "W0SRC": return ~m_desired & m_mask();
        "W1T": return m_desired ^ m_mirrored;
        "W0T": return ~(m_desired ^ m_mirrored) & m_mask();
        default: return m_desired;
      endcase
    endfunction

    // set() doesn't touch the chip. It asks "what would the field hold if I wrote this?" and wishes for that.
    virtual function void set(uvm_reg_data_t value, string fname = "", int lineno = 0);
      if ((value >> m_size) != 0) uvm_report_warning("RegModel", $sformatf("Specified value (0x%h) greater than field \"%s\" size (%0d bits)", value, get_name(), m_size));
      if (m_parent.is_busy()) uvm_report_warning("UVM/FLD/SET/BSY", $sformatf("Setting the value of field \"%s\" while containing register \"%s\" is being accessed may result in loss of desired field value. A race condition between threads concurrently accessing the register model is the likely cause of the problem.", get_name(), m_parent.get_full_name()));
      m_desired = m_after_write(m_access, m_desired, value & m_mask());
      this.value = m_desired;
      m_parent.m_show();
    endfunction
    virtual function uvm_reg_data_t get(string fname = "", int lineno = 0); return m_desired; endfunction
    virtual function uvm_reg_data_t get_mirrored_value(string fname = "", int lineno = 0);
      if (m_volatile) uvm_report_warning("UVM/FLD/GET_MIRRORED_VAL/VOL", $sformatf("Mirrored value returned for volatile field \"%s\" may not reflect the actual current value.", get_full_name()));
      return m_mirrored;
    endfunction
    virtual function bit needs_update(); return !(get_access() inside {"RO", "RC", "RS"}) && (m_mirrored != m_desired || m_volatile); endfunction

    virtual function void reset(string kind = "HARD");
      if (!m_reset.exists(kind)) return;
      m_mirrored = m_reset[kind];
      m_desired = m_mirrored;
      value = m_mirrored;
      if (kind == "HARD") m_written = 0;
      m_parent.m_show();
    endfunction
    virtual function bit has_reset(string kind = "HARD", bit delete = 0);
      has_reset = m_reset.exists(kind);
      if (delete) m_reset.delete(kind);
    endfunction
    virtual function uvm_reg_data_t get_reset(string kind = "HARD"); return m_reset.exists(kind) ? m_reset[kind] : m_desired; endfunction
    virtual function void set_reset(uvm_reg_data_t value, string kind = "HARD"); m_reset[kind] = value & m_mask(); endfunction

    function void pre_randomize(); value = m_desired; endfunction
    function void post_randomize(); m_desired = value; m_parent.m_show(); endfunction

    // Reading or writing one field really accesses the whole register, neighbours included.
    local function void m_whole();
      uvm_reg_map map = m_parent.get_default_map();
      uvm_reg_adapter adapter = map == null ? null : map.get_adapter();
      if (m_alone && adapter != null && !adapter.supports_byte_enable) uvm_report_warning("RegModel", {"Target bus does not support byte enable, field '", get_full_name(), ". Accessing complete register instead."});
      else uvm_report_warning("RegModel", {"Individual field access not available for field '", get_full_name(), "'. Accessing complete register instead."});
    endfunction

    virtual task write(output uvm_status_e status, input uvm_reg_data_t value, `m_uvm_access_args);
      uvm_reg_field all[$];
      uvm_reg_data_t whole;
      uvm_reg_item rw;
      bit hurts;
      set(value);
      if ((value >> m_size) != 0) uvm_report_warning("RegModel", {"uvm_reg_field::write(): Value greater than field '", get_full_name(), "'"});
      m_parent.m_atomic(1);
      m_parent.get_fields(all);
      foreach (all[i]) // pick values that leave the neighbours alone
        if (all[i] == this) whole |= (value & m_mask()) << m_lsb;
        else case (all[i].get_access(map))
          "RO", "RC", "RS", "W1C", "W1S", "W1T", "W1SRC": ;
          "W0C", "W0S", "W0T", "W0SRC", "W0CRS": whole |= all[i].m_mask() << all[i].m_lsb;
          "WC", "WS", "WCRS", "WSRC", "WOC", "WOS": hurts = 1;
          default: whole |= all[i].m_mirrored << all[i].m_lsb;
        endcase
      m_whole();
      rw = m_parent.m_new_item("field_write_item", UVM_WRITE, whole, path, map, parent, prior, extension);
      m_parent.do_write(rw);
      status = rw.status;
      if (hurts) uvm_report_warning("RegModel", $sformatf("Writing field \"%s\" will cause unintended side effects in adjoining Write-to-Clear or Write-to-Set fields in the same register", get_full_name()));
      m_parent.m_atomic(0);
    endtask

    virtual task read(output uvm_status_e status, output uvm_reg_data_t value, `m_uvm_access_args);
      uvm_reg_field all[$];
      uvm_reg_item rw;
      m_parent.m_atomic(1);
      m_whole();
      rw = m_parent.m_new_item("field_read_item", UVM_READ, 0, path, map, parent, prior, extension);
      m_parent.do_read(rw);
      status = rw.status;
      value = (rw.value[0] >> m_lsb) & m_mask();
      m_parent.m_atomic(0);
      m_parent.get_fields(all);
      foreach (all[i])
        if (all[i] != this && all[i].get_access() inside {"RC", "RS", "WRC", "WRS", "WSRC", "WCRS", "W1SRC", "W1CRS", "W0SRC", "W0CRS"})
          uvm_report_warning("RegModel", {"Reading field '", get_full_name(), "' will cause unintended side effects in adjoining Read-to-Clear or Read-to-Set fields in the same register"});
    endtask

    virtual task mirror(output uvm_status_e status, input uvm_check_e check = UVM_NO_CHECK, `m_uvm_access_args);
      m_parent.mirror(status, check, path, map, parent, prior, extension, fname, lineno);
    endtask

    virtual function string convert2string();
      string hex = $sformatf("%0d'h%%%0dh", m_size, (m_size - 1) / 4 + 1); // such as 8'h%2h
      return $sformatf({" %s %s[%0d:%0d]=", hex, "%s"}, get_access(), m_parent.get_name(), m_lsb + m_size - 1, m_lsb, m_desired,
        m_desired != m_mirrored ? $sformatf({" (Mirror: ", hex, ")"}, m_mirrored) : "");
    endfunction
  endclass

  // ------------------------------------------------------------------ registers

  // You extend this once per register. Your build() function creates and configures the fields.
  class uvm_reg extends uvm_object;
    protected uvm_reg_field m_fields[$];  // lowest bits first
    protected uvm_reg_map m_maps[$];
    local uvm_reg_block m_parent;
    local int unsigned m_n_bits, m_n_used_bits;
    local int m_next, m_serving;          // one access at a time: take a number and wait for your turn
    local process m_owner;
    local int m_depth;
    local uvm_reg_data_t m_last[2];       // what the recorder was last told
    local bit m_hold;                     // several fields are changing: tell the recorder once, at the end
    bit m_is_busy, m_locked;
    string m_only;                        // "RO" or "WO" when it shares its address with another register

    function new(string name = "", int unsigned n_bits, int has_coverage);
      super.new(name);
      m_n_bits = n_bits;
    endfunction

    function void configure(uvm_reg_block blk_parent, uvm_object regfile_parent = null, string hdl_path = "");
      if (blk_parent == null) begin
        uvm_report_error("UVM/REG/CFG/NOBLK", {"uvm_reg::configure() called without a parent block for instance \"", get_name(), "\" of register type \"", get_type_name(), "\"."});
        return;
      end
      if (regfile_parent != null) m_reg_missing("uvm_reg_file");
      m_parent = blk_parent;
      m_parent.add_reg(this);
    endfunction

    virtual function void add_field(uvm_reg_field field);
      int at = 0;
      if (m_locked) begin uvm_report_error("RegModel", "Cannot add field to locked register model"); return; end
      while (at < m_fields.size() && m_fields[at].m_lsb <= field.m_lsb) at++;
      m_fields.insert(at, field);
      if (at == m_fields.size() - 1) m_n_used_bits = field.m_lsb + field.m_size;
      if (m_n_used_bits > m_n_bits) uvm_report_error("RegModel", $sformatf("Fields use more bits (%0d) than available in register \"%s\" (%0d)", m_n_used_bits, get_name(), m_n_bits));
      if (at > 0) m_overlap(m_fields[at - 1], field);
      if (at < m_fields.size() - 1) m_overlap(field, m_fields[at + 1]);
    endfunction
    local function void m_overlap(uvm_reg_field low, uvm_reg_field high);
      if (low.m_lsb + low.m_size > high.m_lsb) uvm_report_error("RegModel", $sformatf("Field %s overlaps field %s in register \"%s\"", low.get_name(), high.get_name(), get_name()));
    endfunction

    virtual function string get_full_name(); return m_parent == null ? get_name() : {m_parent.get_full_name(), ".", get_name()}; endfunction
    virtual function uvm_reg_block get_parent(); return m_parent; endfunction
    virtual function uvm_reg_block get_block(); return m_parent; endfunction
    virtual function int unsigned get_n_bits(); return m_n_bits; endfunction
    virtual function int unsigned get_n_bytes(); return (m_n_bits - 1) / 8 + 1; endfunction
    virtual function void get_fields(ref uvm_reg_field fields[$]); foreach (m_fields[i]) fields.push_back(m_fields[i]); endfunction
    virtual function uvm_reg_field get_field_by_name(string name); // works once the model is locked
      if (m_locked) foreach (m_fields[i]) if (m_fields[i].get_name() == name) return m_fields[i];
      uvm_report_warning("RegModel", {"Unable to locate field '", name, "' in register '", get_name(), "'"});
      return null;
    endfunction

    // --- where is it?
    function void add_map(uvm_reg_map map); m_maps.push_back(map); endfunction
    virtual function void get_maps(ref uvm_reg_map maps[$]); foreach (m_maps[i]) maps.push_back(m_maps[i]); endfunction
    function bit is_in_map(uvm_reg_map map); foreach (m_maps[i]) if (m_maps[i] == map) return 1; return 0; endfunction
    virtual function uvm_reg_map get_default_map();
      uvm_reg_map map = m_parent == null ? null : m_parent.get_default_map();
      if (m_maps.size() == 0) begin uvm_report_warning("RegModel", {"Register '", get_full_name(), "' is not registered with any map"}); return null; end
      return is_in_map(map) ? map : m_maps[0];
    endfunction
    virtual function uvm_reg_map get_local_map(uvm_reg_map map);
      if (map == null) return get_default_map();
      if (is_in_map(map)) return map;
      uvm_report_warning("RegModel", {"Register '", get_full_name(), "' is not contained within map '", m_map_name(map), "'"});
      return null;
    endfunction
    virtual function string get_rights(uvm_reg_map map = null);
      map = get_local_map(map);
      return map == null ? "RW" : map.m_info(this).rights;
    endfunction
    virtual function uvm_reg_addr_t get_offset(uvm_reg_map map = null);
      map = get_local_map(map);
      return map == null ? -1 : map.m_info(this).offset;
    endfunction
    virtual function uvm_reg_addr_t get_address(uvm_reg_map map = null); // the offset plus the map's base address
      map = get_local_map(map);
      return map == null || map.m_info(this).addr.size() == 0 ? 0 : map.m_info(this).addr[0];
    endfunction

    // --- the model only: none of these reach the chip
    virtual function void set(uvm_reg_data_t value, string fname = "", int lineno = 0);
      m_hold = 1;
      foreach (m_fields[i]) m_fields[i].set((value >> m_fields[i].m_lsb) & m_fields[i].m_mask());
      m_hold = 0;
      m_show();
    endfunction
    virtual function uvm_reg_data_t get(string fname = "", int lineno = 0);
      get = 0;
      foreach (m_fields[i]) get |= m_fields[i].get() << m_fields[i].m_lsb;
    endfunction
    virtual function uvm_reg_data_t get_mirrored_value(string fname = "", int lineno = 0);
      get_mirrored_value = 0;
      foreach (m_fields[i]) get_mirrored_value |= m_fields[i].get_mirrored_value() << m_fields[i].m_lsb;
    endfunction
    virtual function void reset(string kind = "HARD");
      m_hold = 1;
      foreach (m_fields[i]) m_fields[i].reset(kind);
      m_hold = 0;
      m_show();
      m_is_busy = 0;
      m_owner = null;
      m_serving = m_next;
    endfunction
    virtual function bit has_reset(string kind = "HARD", bit delete = 0);
      has_reset = 0;
      foreach (m_fields[i]) if (m_fields[i].has_reset(kind, delete)) has_reset = 1;
    endfunction
    virtual function uvm_reg_data_t get_reset(string kind = "HARD");
      get_reset = 0;
      foreach (m_fields[i]) get_reset |= m_fields[i].get_reset(kind) << m_fields[i].m_lsb;
    endfunction
    virtual function void set_reset(uvm_reg_data_t value, string kind = "HARD"); foreach (m_fields[i]) m_fields[i].set_reset(value >> m_fields[i].m_lsb, kind); endfunction
    virtual function bit needs_update();
      foreach (m_fields[i]) if (m_fields[i].needs_update()) return 1;
      return 0;
    endfunction
    virtual function bit is_busy(); return m_is_busy; endfunction

    virtual function bit predict(uvm_reg_data_t value, uvm_reg_byte_en_t be = -1, uvm_predict_e kind = UVM_PREDICT_DIRECT, uvm_door_e path = UVM_FRONTDOOR, uvm_reg_map map = null, string fname = "", int lineno = 0);
      uvm_reg_item rw = m_new_item("predict", UVM_WRITE, value, path, map, null, -1, null);
      do_predict(rw, kind, be);
      return rw.status != UVM_NOT_OK;
    endfunction
    virtual function void do_predict(uvm_reg_item rw, uvm_predict_e kind = UVM_PREDICT_DIRECT, uvm_reg_byte_en_t be = -1);
      if (rw.status != UVM_IS_OK) begin uvm_report_warning("PREDICT_NOK", "status UVM_NOT_OK; skip prediction."); return; end
      if (m_is_busy && kind == UVM_PREDICT_DIRECT) begin
        uvm_report_warning("RegModel", {"Trying to predict value of register '", get_full_name(), "' while it is being accessed"});
        rw.status = UVM_NOT_OK;
        return;
      end
      $xray("reg", "predict", get_full_name(), rw.value[0], kind);
      foreach (m_fields[i]) if (be[m_fields[i].m_lsb / 8]) m_fields[i].m_predict(rw.value[0] >> m_fields[i].m_lsb, kind, rw.map);
      m_show();
    endfunction

    // Tell the recorder when the desired or mirrored value has changed.
    function void m_show();
      uvm_reg_data_t desired, mirrored;
      foreach (m_fields[i]) begin desired |= m_fields[i].m_desired << m_fields[i].m_lsb; mirrored |= m_fields[i].m_mirrored << m_fields[i].m_lsb; end
      if (m_hold || (desired == m_last[0] && mirrored == m_last[1])) return;
      m_last[0] = desired; m_last[1] = mirrored;
      $xray("reg", "mirror", get_full_name(), desired, mirrored);
    endfunction

    // --- these do reach the chip, over the bus
    virtual task write(output uvm_status_e status, input uvm_reg_data_t value, `m_uvm_access_args);
      uvm_reg_item rw;
      m_atomic(1);
      set(value);
      rw = m_new_item("write_item", UVM_WRITE, value, path, map, parent, prior, extension);
      do_write(rw);
      status = rw.status;
      m_atomic(0);
    endtask

    virtual task read(output uvm_status_e status, output uvm_reg_data_t value, `m_uvm_access_args);
      uvm_reg_item rw = m_new_item("read_item", UVM_READ, 0, path, map, parent, prior, extension);
      m_atomic(1);
      do_read(rw);
      status = rw.status;
      value = rw.value[0];
      m_atomic(0);
    endtask

    // Write the desired value to the chip, but only if it differs from the mirrored one.
    virtual task update(output uvm_status_e status, `m_uvm_access_args);
      uvm_reg_data_t upd = 0;
      status = UVM_IS_OK;
      if (!needs_update()) return;
      foreach (m_fields[i]) upd |= m_fields[i].m_to_write() << m_fields[i].m_lsb;
      write(status, upd, path, map, parent, prior, extension, fname, lineno);
    endtask

    // Read the chip and bring the mirror up to date. With UVM_CHECK, first compare the two.
    virtual task mirror(output uvm_status_e status, input uvm_check_e check = UVM_NO_CHECK, `m_uvm_access_args);
      uvm_reg_data_t v, exp;
      m_atomic(1);
      map = get_local_map(map);
      if (map != null) begin
        if (check == UVM_CHECK) exp = get_mirrored_value(); // before the read changes it
        read(status, v, path, map, parent, prior, extension, fname, lineno);
        if (check == UVM_CHECK && status != UVM_NOT_OK) void'(do_check(exp, v, map));
      end
      m_atomic(0);
    endtask

    virtual task poke(output uvm_status_e status, input uvm_reg_data_t value, input string kind = "", input uvm_sequence_base parent = null, input uvm_object extension = null, input string fname = "", input int lineno = 0); m_reg_missing("Backdoor access (poke)"); status = UVM_NOT_OK; endtask
    virtual task peek(output uvm_status_e status, output uvm_reg_data_t value, input string kind = "", input uvm_sequence_base parent = null, input uvm_object extension = null, input string fname = "", input int lineno = 0); m_reg_missing("Backdoor access (peek)"); status = UVM_NOT_OK; endtask

    // Hooks for odd registers. sample() is where your own coverage would go.
    virtual task pre_write(uvm_reg_item rw); endtask
    virtual task post_write(uvm_reg_item rw); endtask
    virtual task pre_read(uvm_reg_item rw); endtask
    virtual task post_read(uvm_reg_item rw); endtask
    protected virtual function void sample(uvm_reg_data_t data, uvm_reg_data_t byte_en, bit is_read, uvm_reg_map map); endfunction
    function void XsampleX(uvm_reg_data_t data, uvm_reg_data_t byte_en, bit is_read, uvm_reg_map map); sample(data, byte_en, is_read, map); endfunction

    // --- behind the scenes
    function uvm_reg_item m_new_item(string name, uvm_access_e kind, uvm_reg_data_t value, uvm_door_e path, uvm_reg_map map, uvm_sequence_base parent, int prior, uvm_object extension);
      uvm_reg_item rw = new(name);
      rw.element = this;
      rw.kind = kind;
      rw.value[0] = value;
      rw.path = path;
      rw.map = map;
      rw.parent = parent;
      rw.prior = prior;
      rw.extension = extension;
      return rw;
    endfunction

    local function bit m_ready(uvm_reg_item rw);
      rw.status = UVM_NOT_OK;
      if (rw.path == UVM_DEFAULT_DOOR) rw.path = m_parent.get_default_door();
      if (rw.path == UVM_BACKDOOR) begin m_reg_missing("Backdoor access (UVM_BACKDOOR)"); return 0; end
      rw.local_map = get_local_map(rw.map);
      if (rw.local_map == null) begin
        uvm_report_error(get_type_name(), rw.map == null ? "Unable to physically access register with null map" : {"No transactor available to physically access register on map '", m_map_name(rw.map), "'"});
        return 0;
      end
      void'(rw.local_map.m_info(this)); // warns if the model was never locked
      if (rw.map == null) rw.map = rw.local_map;
      rw.status = UVM_IS_OK;
      return 1;
    endfunction

    virtual task do_write(uvm_reg_item rw);
      if (!m_ready(rw)) return;
      m_atomic(1);
      if (m_n_bits < 64) rw.value[0] &= (64'h1 << m_n_bits) - 1;
      if (m_only == "RO") begin uvm_report_error("UVM/REG/READONLY", {get_full_name(), " is read-only. Cannot call write() method."}); rw.status = UVM_NOT_OK; end
      pre_write(rw);
      if (rw.status == UVM_IS_OK) begin
        $xray("reg", "write", get_full_name(), rw.value[0]);
        m_is_busy = 1;
        rw.local_map.do_bus_access(rw);
        m_is_busy = 0;
        if (rw.local_map.get_auto_predict()) m_auto_predict(rw, UVM_PREDICT_WRITE);
        post_write(rw);
        uvm_report_info("RegModel", $sformatf("Wrote register via map %s: %s=0x%0h", m_map_name(rw.map), get_full_name(), rw.value[0]), UVM_HIGH);
      end
      m_atomic(0);
    endtask

    virtual task do_read(uvm_reg_item rw);
      uvm_reg_data_t exp;
      if (!m_ready(rw)) return;
      if (m_only == "WO") begin uvm_report_error("UVM/REG/WRTEONLY", {get_full_name(), " is write-only. Cannot call read() method."}); rw.status = UVM_NOT_OK; end
      pre_read(rw);
      if (rw.status != UVM_IS_OK) return;
      m_is_busy = 1;
      if (rw.local_map.get_check_on_read()) exp = get_mirrored_value();
      rw.local_map.do_bus_access(rw);
      m_is_busy = 0;
      $xray("reg", "read", get_full_name(), rw.value[0]);
      if (rw.local_map.get_auto_predict()) begin
        if (rw.local_map.get_check_on_read() && rw.status != UVM_NOT_OK) void'(do_check(exp, rw.value[0], rw.local_map));
        m_auto_predict(rw, UVM_PREDICT_READ);
      end
      post_read(rw);
      uvm_report_info("RegModel", $sformatf("Read  register via map %s: %s=0x%0h", m_map_name(rw.map), get_full_name(), rw.value[0]), UVM_HIGH);
    endtask

    local function void m_auto_predict(uvm_reg_item rw, uvm_predict_e kind);
      if (rw.status != UVM_NOT_OK) sample(rw.value[0], -1, kind == UVM_PREDICT_READ, rw.map);
      do_predict(rw, kind);
    endfunction

    // Compares what the chip said with the mirror. Volatile and write-only fields don't count.
    virtual function bit do_check(uvm_reg_data_t expected, uvm_reg_data_t actual, uvm_reg_map map);
      uvm_reg_data_t care = 0;
      foreach (m_fields[i]) if (m_checked(m_fields[i], map)) care |= m_fields[i].m_mask() << m_fields[i].m_lsb;
      if ((actual & care) == (expected & care)) return 1;
      $xray("reg", "mirror_error", get_full_name(), actual, expected);
      uvm_report_error("RegModel", $sformatf("Register \"%s\" value read from DUT (0x%h) does not match mirrored value (0x%h) (valid bit mask = 0x%h)", get_full_name(), actual, expected, care));
      foreach (m_fields[i]) if (m_checked(m_fields[i], map)) begin
        uvm_reg_field f = m_fields[i];
        uvm_reg_data_t val = (actual >> f.m_lsb) & f.m_mask(), exp = (expected >> f.m_lsb) & f.m_mask();
        if (val != exp) uvm_report_info("RegModel", $sformatf("Field %s (%s[%0d:%0d]) mismatch read=%0d'h%0h mirrored=%0d'h%0h ", f.get_name(), get_full_name(), f.m_lsb + f.m_size - 1, f.m_lsb, f.m_size, val, f.m_size, exp), UVM_NONE);
      end
      return 0;
    endfunction
    local function bit m_checked(uvm_reg_field f, uvm_reg_map map); return f.get_compare() == UVM_CHECK && !(f.get_access(map) inside {"WO", "WOC", "WOS", "WO1"}); endfunction

    // Keeps two threads from accessing this register at the same time. The thread that has it may ask again.
    task m_atomic(bit on);
      process me = process::self();
      int mine;
      if (on && m_owner == me) m_depth++;
      else if (on) begin mine = m_next++; wait (m_serving == mine); m_owner = me; end
      else if (m_depth > 0) m_depth--;
      else begin m_owner = null; m_serving++; end
    endtask

    virtual function string convert2string();
      string indent;
      convert2string = $sformatf("Register %s -- %0d bytes, mirror value:'h%h%s\n", get_full_name(), get_n_bytes(), get(), m_maps.size() == 0 ? "  (unmapped)" : "");
      foreach (m_maps[i]) begin
        indent = {indent, "  "};
        convert2string = {convert2string, indent, m_maps[i].m_describe(), "\n"};
      end
      foreach (m_fields[i]) convert2string = {convert2string, "\n", m_fields[i].convert2string()};
    endfunction
  endclass

  // ------------------------------------------------------------------ address map

  class uvm_reg_map_info; // what a map knows about one register
    uvm_reg_addr_t offset;
    string         rights;
    uvm_reg_addr_t addr[]; // more than one when the register is wider than the bus
    bit            is_initialized;
  endclass

  // Knows the address of every register, and which sequencer and adapter lead to the bus.
  class uvm_reg_map extends uvm_object;
    `uvm_object_utils(uvm_reg_map)
    local uvm_reg_block      m_parent;
    local uvm_reg_addr_t     m_base_addr;
    local int unsigned       m_n_bytes, m_system_n_bytes;
    local uvm_endianness_e   m_endian;
    local bit                m_byte_addressing;
    local uvm_reg_adapter    m_adapter;
    local uvm_sequencer_base m_sequencer;
    local bit                m_auto_predict, m_check_on_read;
    local uvm_reg            m_regs[$];
    local uvm_reg_map_info   m_infos[$];
    local uvm_reg            m_by_addr[uvm_reg_addr_t], m_by_addr_wo[uvm_reg_addr_t];

    function new(string name = "uvm_reg_map"); super.new(name == "" ? "default_map" : name); endfunction

    function void configure(uvm_reg_block parent, uvm_reg_addr_t base_addr, int unsigned n_bytes, uvm_endianness_e endian, bit byte_addressing = 1);
      m_parent = parent;
      m_base_addr = base_addr;
      m_n_bytes = n_bytes;
      m_endian = endian;
      m_byte_addressing = byte_addressing;
      if (endian != UVM_LITTLE_ENDIAN) m_reg_missing({"A register map with ", endian.name()});
    endfunction

    virtual function void add_reg(uvm_reg rg, uvm_reg_addr_t offset, string rights = "RW", bit unmapped = 0, uvm_object frontdoor = null);
      uvm_reg_map_info info;
      if (unmapped || frontdoor != null) m_reg_missing("An unmapped register or a user-defined frontdoor");
      if (rg.is_in_map(this)) begin uvm_report_error("RegModel", {"Register '", rg.get_name(), "' has already been added to map '", get_full_name(), "'"}); return; end
      if (rg.get_parent() != m_parent) begin uvm_report_error("RegModel", {"Register '", rg.get_full_name(), "' may not be added to address map '", get_full_name(), "' : they are not in the same block"}); return; end
      rg.add_map(this);
      info = new();
      info.offset = offset;
      info.rights = rights;
      m_regs.push_back(rg);
      m_infos.push_back(info);
      m_place(rg, info);
    endfunction
    local function void m_place(uvm_reg rg, uvm_reg_map_info info); // give every bus-sized piece its address
      info.addr = new[(rg.get_n_bytes() - 1) / m_n_bytes + 1];
      foreach (info.addr[i]) info.addr[i] = m_base_addr + info.offset + i * (m_byte_addressing ? m_n_bytes : 1);
    endfunction

    virtual function void set_sequencer(uvm_sequencer_base sequencer, uvm_reg_adapter adapter = null);
      if (sequencer == null) begin uvm_report_error("REG_NULL_SQR", "Null reference specified for bus sequencer"); return; end
      if (adapter == null) uvm_report_info("REG_NO_ADAPT", {"Adapter not specified for map '", get_full_name(), "'. Accesses via this map will send abstract 'uvm_reg_item' items to sequencer '", sequencer.get_full_name(), "'"}, UVM_MEDIUM);
      m_sequencer = sequencer;
      m_adapter = adapter;
    endfunction

    // Auto-predict: after every access through the model, assume the chip did what the access policy says.
    // It misses whatever other bus traffic does. A uvm_reg_predictor on the monitor sees that too.
    function void set_auto_predict(bit on = 1); m_auto_predict = on; endfunction
    function bit get_auto_predict(); return m_auto_predict; endfunction
    function void set_check_on_read(bit on = 1); m_check_on_read = on; endfunction
    function bit get_check_on_read(); return m_check_on_read; endfunction

    virtual function string get_full_name(); return m_parent == null ? get_name() : {m_parent.get_full_name(), ".", get_name()}; endfunction
    virtual function uvm_reg_block get_parent(); return m_parent; endfunction
    virtual function uvm_reg_map get_root_map(); return this; endfunction
    virtual function uvm_reg_addr_t get_base_addr(uvm_hier_e hier = UVM_HIER); return m_base_addr; endfunction
    virtual function int unsigned get_n_bytes(uvm_hier_e hier = UVM_HIER); return hier == UVM_NO_HIER ? m_n_bytes : m_system_n_bytes; endfunction
    virtual function uvm_endianness_e get_endian(uvm_hier_e hier = UVM_HIER); return m_endian; endfunction
    virtual function uvm_sequencer_base get_sequencer(uvm_hier_e hier = UVM_HIER); return m_sequencer; endfunction
    virtual function uvm_reg_adapter get_adapter(uvm_hier_e hier = UVM_HIER); return m_adapter; endfunction
    virtual function void get_registers(ref uvm_reg regs[$], input uvm_hier_e hier = UVM_HIER); foreach (m_regs[i]) regs.push_back(m_regs[i]); endfunction
    virtual function void set_base_addr(uvm_reg_addr_t offset); m_base_addr = offset; if (m_parent.is_locked()) m_init(); endfunction

    virtual function uvm_reg get_reg_by_offset(uvm_reg_addr_t offset, bit read = 1); // the full address, base included
      if (!m_parent.is_locked()) begin uvm_report_error("RegModel", $sformatf("Cannot get register by offset: Block %s is not locked.", m_parent.get_full_name())); return null; end
      if (!read && m_by_addr_wo.exists(offset)) return m_by_addr_wo[offset];
      return m_by_addr.exists(offset) ? m_by_addr[offset] : null;
    endfunction

    function uvm_reg_map_info m_info(uvm_reg rg);
      foreach (m_regs[i]) if (m_regs[i] == rg) begin
        if (!m_infos[i].is_initialized) uvm_report_warning("RegModel", {"map '", get_full_name(), "' does not seem to be initialized correctly, check that the top register model is locked()"});
        return m_infos[i];
      end
      uvm_report_error("REG_NO_MAP", {"Register '", rg.get_name(), "' not in map '", get_full_name(), "'"});
      return null;
    endfunction

    function string m_describe(); return $sformatf("Mapped in '%s' -- %d bytes, %s, offset 'h%0h", get_full_name(), m_system_n_bytes, m_endian.name(), m_base_addr); endfunction

    // Work out every address once, when the model is locked.
    function void m_init();
      m_by_addr.delete();
      m_by_addr_wo.delete();
      m_system_n_bytes = m_n_bytes;
      foreach (m_regs[i]) begin
        uvm_reg rg = m_regs[i];
        uvm_reg_map_info info = m_infos[i];
        info.is_initialized = 1;
        m_place(rg, info);
        foreach (info.addr[k])
          if (!m_by_addr.exists(info.addr[k])) m_by_addr[info.addr[k]] = rg;
          else m_share(info.addr[k], m_by_addr[info.addr[k]], rg);
      end
    endfunction

    // Two registers may share an address only when one is read-only and the other write-only.
    local function void m_share(uvm_reg_addr_t a, uvm_reg first, uvm_reg second);
      string one = m_direction(first), two = m_direction(second);
      if ({one, two} inside {"ROWO", "WORO"}) begin
        m_by_addr[a] = one == "RO" ? first : second;
        m_by_addr_wo[a] = one == "RO" ? second : first;
        first.m_only = one;
        second.m_only = two;
      end
      else uvm_report_warning("RegModel", {"In map '", get_full_name(), "' register '", second.get_full_name(), "' maps to same address as register '", first.get_full_name(), "': 'h", $sformatf("%0h", a)});
    endfunction
    local function string m_direction(uvm_reg rg);
      uvm_reg_field fields[$];
      bit r, w;
      rg.get_fields(fields);
      foreach (fields[i]) case (fields[i].get_access(this))
        "RO", "RC", "RS": r = 1;
        "WO", "WOC", "WOS", "WO1": w = 1;
        default: return "RW";
      endcase
      return r == w ? "RW" : r ? "RO" : "WO";
    endfunction

    // One register access becomes one or more bus items:
    // reg2bus makes the item, your driver sends it, bus2reg reads the answer out of it.
    virtual task do_bus_access(uvm_reg_item rw);
      uvm_reg rg;
      uvm_reg_map_info info;
      uvm_reg_data_t got = 0;
      uvm_reg_seq_base proxy = new("default_parent_seq");
      uvm_sequence_base parent = rw.parent;
      int width = m_system_n_bytes; // still 0 if nobody called lock_model(), so no data gets through
      if (parent == null) parent = proxy;
      if (m_adapter == null) begin // no adapter: hand over the uvm_reg_item itself
        parent.start_item(rw, rw.prior, m_sequencer);
        parent.finish_item(rw);
        return;
      end
      void'($cast(rg, rw.element));
      info = m_info(rg);
      foreach (info.addr[i]) begin
        uvm_reg_bus_op op;
        uvm_sequence_item bus_item;
        int left = rg.get_n_bytes() - i * width; // bytes still to go
        if (left > width) left = width;
        op.kind = rw.kind;
        op.addr = info.addr[i];
        op.n_bits = 8 * left;
        op.byte_en = (1 << left) - 1;
        op.data = (rw.value[0] >> (8 * width * i)) & m_low_bytes(width);
        m_adapter.m_set_item(rw);
        bus_item = m_adapter.reg2bus(op);
        m_adapter.m_set_item(null);
        if (bus_item == null) begin uvm_report_fatal("RegMem", {"adapter [", m_adapter.get_name(), "] didnt return a bus transaction"}); return; end
        bus_item.set_sequencer(m_sequencer);
        parent.start_item(bus_item, rw.prior);
        if (m_adapter.provides_responses) begin proxy.m_parent_sequence = rw.parent; bus_item.m_parent_sequence = proxy; end
        parent.finish_item(bus_item);
        if (m_adapter.provides_responses) begin
          wait (proxy.m_answers.size() > 0);
          bus_item = proxy.m_answers.pop_front();
        end
        m_adapter.bus2reg(bus_item, op);
        rw.status = op.status;
        if (rw.status == UVM_NOT_OK) break;
        got |= (op.data & m_low_bytes(width)) << (8 * width * i);
      end
      if (rw.kind == UVM_READ) rw.value[0] = got & m_low_bytes(rg.get_n_bytes());
    endtask
    local function uvm_reg_data_t m_low_bytes(int n); return n >= 8 ? '1 : (64'h1 << (8 * n)) - 1; endfunction
  endclass

  function automatic string m_map_name(uvm_reg_map map); return map.get_full_name(); endfunction

  // ------------------------------------------------------------------ block

  // The whole register model. Your build() creates the registers and a map, then calls lock_model().
  class uvm_reg_block extends uvm_object;
    `uvm_object_utils(uvm_reg_block)
    uvm_reg_map default_map;
    uvm_door_e default_path = UVM_DEFAULT_DOOR;
    local uvm_reg m_regs[int];  // in the order they were created
    local uvm_reg_map m_maps[$];
    local bit m_locked;

    function new(string name = "", int has_coverage = UVM_NO_COVERAGE); super.new(name); endfunction
    function void configure(uvm_reg_block parent = null, string hdl_path = ""); if (parent != null) m_reg_missing("A block inside another block"); endfunction

    function void add_reg(uvm_reg rg);
      if (m_locked) begin uvm_report_error("RegModel", "Cannot add register to locked block model"); return; end
      if (m_regs.exists(rg.get_inst_id())) begin uvm_report_error("RegModel", {"Register '", rg.get_name(), "' has already been registered with block '", get_name(), "'"}); return; end
      m_regs[rg.get_inst_id()] = rg;
    endfunction

    virtual function uvm_reg_map create_map(string name, uvm_reg_addr_t base_addr, int unsigned n_bytes, uvm_endianness_e endian, bit byte_addressing = 1);
      uvm_reg_map map = new(name);
      map.configure(this, base_addr, n_bytes, endian, byte_addressing);
      if (m_locked) begin uvm_report_error("RegModel", "Cannot add map to locked model"); return map; end
      m_maps.push_back(map);
      if (m_maps.size() == 1) default_map = map; // the first one becomes the default
      return map;
    endfunction
    function void set_default_map(uvm_reg_map map); default_map = map; endfunction
    function uvm_reg_map get_default_map(); return default_map; endfunction
    virtual function void get_maps(ref uvm_reg_map maps[$]); foreach (m_maps[i]) maps.push_back(m_maps[i]); endfunction
    virtual function uvm_reg_map get_map_by_name(string name);
      foreach (m_maps[i]) if (m_maps[i].get_name() == name) return m_maps[i];
      uvm_report_warning("RegModel", {"Map with name '", name, "' does not exist in block"});
      return null;
    endfunction
    virtual function uvm_reg_block get_parent(); return null; endfunction
    virtual function uvm_door_e get_default_door(); return default_path == UVM_DEFAULT_DOOR ? UVM_FRONTDOOR : default_path; endfunction
    virtual function void set_default_door(uvm_door_e door); default_path = door; endfunction

    // After this the structure is fixed, the addresses are known, and the model can be used.
    virtual function void lock_model();
      if (m_locked) return;
      m_locked = 1;
      foreach (m_regs[i]) begin
        if (m_regs[i].get_n_bits() > 64) uvm_report_fatal("RegModel", $sformatf("Register model requires that UVM_REG_DATA_WIDTH be defined as %0d or greater. Currently defined as 64", m_regs[i].get_n_bits()));
        m_regs[i].m_locked = 1;
      end
      foreach (m_maps[i]) m_maps[i].m_init();
      foreach (m_regs[i]) $xray("reg", "model", m_regs[i].get_full_name(), default_map != null && m_regs[i].is_in_map(default_map) ? m_regs[i].get_address(default_map) : 0, m_regs[i].get_reset());
    endfunction
    function bit is_locked(); return m_locked; endfunction

    virtual function void get_registers(ref uvm_reg regs[$], input uvm_hier_e hier = UVM_HIER); foreach (m_regs[i]) regs.push_back(m_regs[i]); endfunction
    virtual function void get_fields(ref uvm_reg_field fields[$], input uvm_hier_e hier = UVM_HIER); foreach (m_regs[i]) m_regs[i].get_fields(fields); endfunction
    virtual function uvm_reg get_reg_by_name(string name);
      foreach (m_regs[i]) if (m_regs[i].get_name() == name) return m_regs[i];
      uvm_report_warning("RegModel", {"Unable to locate register '", name, "' in block '", get_full_name(), "'"});
      return null;
    endfunction
    virtual function uvm_reg_field get_field_by_name(string name);
      uvm_reg_field fields[$];
      get_fields(fields);
      foreach (fields[i]) if (fields[i].get_name() == name) return fields[i];
      uvm_report_warning("RegModel", {"Unable to locate field '", name, "' in block '", get_full_name(), "'"});
      return null;
    endfunction

    // The same calls as on a register, for all of them at once.
    virtual function void reset(string kind = "HARD"); foreach (m_regs[i]) m_regs[i].reset(kind); endfunction
    virtual function bit needs_update();
      foreach (m_regs[i]) if (m_regs[i].needs_update()) return 1;
      return 0;
    endfunction
    virtual task update(output uvm_status_e status, input uvm_door_e path = UVM_DEFAULT_DOOR, input uvm_sequence_base parent = null, input int prior = -1, input uvm_object extension = null, input string fname = "", input int lineno = 0);
      status = UVM_IS_OK;
      if (!needs_update()) begin uvm_report_info("RegModel", $sformatf("%s:%0d - RegModel block %s does not need updating", fname, lineno, get_name()), UVM_HIGH); return; end
      uvm_report_info("RegModel", $sformatf("%s:%0d - Updating model block %s with %s path", fname, lineno, get_name(), path.name()), UVM_HIGH);
      foreach (m_regs[i]) if (m_regs[i].needs_update()) begin
        m_regs[i].update(status, path, null, parent, prior, extension);
        if (status == UVM_NOT_OK) begin uvm_report_error("RegModel", $sformatf("Register \"%s\" could not be updated", m_regs[i].get_full_name())); return; end
      end
    endtask
    virtual task mirror(output uvm_status_e status, input uvm_check_e check = UVM_NO_CHECK, input uvm_door_e path = UVM_DEFAULT_DOOR, input uvm_sequence_base parent = null, input int prior = -1, input uvm_object extension = null, input string fname = "", input int lineno = 0);
      foreach (m_regs[i]) m_regs[i].mirror(status, check, path, null, parent, prior, extension, fname, lineno);
    endtask
  endclass

  // ------------------------------------------------------------------ predictor

  // Connect the bus monitor to bus_in. Every access on the bus then updates the mirror, whoever made it.
  class uvm_reg_predictor #(type BUSTYPE = int) extends uvm_component;
    `uvm_component_param_utils(uvm_reg_predictor #(BUSTYPE))
    uvm_analysis_imp #(BUSTYPE, uvm_reg_predictor #(BUSTYPE)) bus_in;
    uvm_analysis_port #(uvm_reg_item) reg_ap;
    uvm_reg_map map;
    uvm_reg_adapter adapter;
    local uvm_reg_item m_item[uvm_reg]; // registers wider than the bus, seen only in part so far
    local int m_seen[uvm_reg];          // which parts: one bit each

    function new(string name, uvm_component parent);
      super.new(name, parent);
      bus_in = new("bus_in", this);
      reg_ap = new("reg_ap", this);
    endfunction
    virtual function string get_type_name(); return "uvm_reg_predictor"; endfunction
    virtual function string m_kind(); return "predictor"; endfunction
    virtual function void pre_predict(uvm_reg_item rw); endfunction

    virtual function void write(BUSTYPE tr);
      uvm_reg rg;
      uvm_reg_bus_op rw;
      uvm_reg_item item;
      uvm_reg_map_info info;
      bit is_read;
      if (adapter == null) begin uvm_report_fatal("REG/WRITE/NULL", "write: adapter handle is null"); return; end
      rw.byte_en = -1;
      adapter.bus2reg(tr, rw);
      is_read = rw.kind == UVM_READ;
      rg = map.get_reg_by_offset(rw.addr, is_read);
      if (rg == null) begin uvm_report_info("REG_PREDICT_NOT_FOR_ME", {"Observed transaction does not target a register: ", $sformatf("%p", tr)}, UVM_FULL); return; end

      if (!m_item.exists(rg)) begin
        item = rg.m_new_item("", rw.kind, 0, UVM_PREDICT, map, null, -1, null);
        item.status = rw.status;
        m_item[rg] = item;
        m_seen[rg] = 0;
      end
      item = m_item[rg];
      info = map.m_info(rg);
      foreach (info.addr[i]) if (info.addr[i] == rw.addr) begin
        if (m_seen[rg][i]) uvm_report_error("REG_PREDICT_COLLISION", {"Collision detected for register '", rg.get_full_name(), "'"});
        m_seen[rg] |= 1 << i;
        item.value[0] |= rw.data << (8 * map.get_n_bytes() * i);
      end
      if (m_seen[rg] != (1 << info.addr.size()) - 1) return; // wait for the rest

      if (is_read && map.get_check_on_read() && item.status != UVM_NOT_OK) void'(rg.do_check(rg.get_mirrored_value(), item.value[0], map));
      pre_predict(item);
      rg.XsampleX(item.value[0], rw.byte_en, is_read, map);
      rg.do_predict(item, is_read ? UVM_PREDICT_READ : UVM_PREDICT_WRITE, rw.byte_en);
      if (is_read) uvm_report_info("REG_PREDICT", $sformatf("Observed READ transaction to register %s: value='h%0h", rg.get_full_name(), item.value[0]), UVM_HIGH);
      else uvm_report_info("REG_PREDICT", $sformatf("Observed WRITE transaction to register %s: value='h%0h : updated value = 'h%0h", rg.get_full_name(), item.value[0], rg.get()), UVM_HIGH);
      reg_ap.write(item);
      m_item.delete(rg);
      m_seen.delete(rg);
    endfunction

    virtual function void check_phase(uvm_phase phase);
      string names;
      super.check_phase(phase);
      foreach (m_item[rg]) names = {names, "\n", rg.get_full_name()};
      if (m_item.num() > 0) uvm_report_error("PENDING REG ITEMS", $sformatf("There are %0d incomplete register transactions still pending completion:%s", m_item.num(), names));
    endfunction
  endclass

  // ------------------------------------------------------------------ sequences

  // A sequence that knows the register model. These tasks pass the sequence itself along as the parent.
  class uvm_reg_sequence #(type BASE = uvm_sequence #(uvm_reg_item)) extends BASE;
    `uvm_object_param_utils(uvm_reg_sequence #(BASE))
    uvm_reg_block model;
    function new(string name = "uvm_reg_sequence_inst"); super.new(name); endfunction
    virtual task body(); m_reg_missing("The translation sequence (uvm_reg_sequence without your own body)"); endtask
    virtual function void put_response(uvm_sequence_item response_item); endfunction

    virtual task write_reg(input uvm_reg rg, output uvm_status_e status, input uvm_reg_data_t value, `m_uvm_access_args_no_parent);
      if (rg == null) uvm_report_error("NO_REG", "Register argument is null"); else rg.write(status, value, path, map, this, prior, extension, fname, lineno);
    endtask
    virtual task read_reg(input uvm_reg rg, output uvm_status_e status, output uvm_reg_data_t value, `m_uvm_access_args_no_parent);
      if (rg == null) uvm_report_error("NO_REG", "Register argument is null"); else rg.read(status, value, path, map, this, prior, extension, fname, lineno);
    endtask
    virtual task update_reg(input uvm_reg rg, output uvm_status_e status, `m_uvm_access_args_no_parent);
      if (rg == null) uvm_report_error("NO_REG", "Register argument is null"); else rg.update(status, path, map, this, prior, extension, fname, lineno);
    endtask
    virtual task mirror_reg(input uvm_reg rg, output uvm_status_e status, input uvm_check_e check = UVM_NO_CHECK, `m_uvm_access_args_no_parent);
      if (rg == null) uvm_report_error("NO_REG", "Register argument is null"); else rg.mirror(status, check, path, map, this, prior, extension, fname, lineno);
    endtask
  endclass

  // Does every register hold its reset value? Run it right after reset. Volatile fields are skipped.
  class uvm_reg_hw_reset_seq extends uvm_reg_sequence #(uvm_sequence #(uvm_reg_item));
    `uvm_object_utils(uvm_reg_hw_reset_seq)
    function new(string name = "uvm_reg_hw_reset_seq"); super.new(name); endfunction
    virtual task reset_blk(uvm_reg_block blk); endtask // yours to fill in, if the chip needs a reset first

    virtual task body();
      uvm_reg regs[$];
      if (model == null) begin uvm_report_error("uvm_reg_hw_reset_seq", "No block or system specified to run sequence on"); return; end
      uvm_report_info("STARTING_SEQ", {"\n\nStarting ", get_name(), " sequence...\n"}, UVM_LOW);
      reset_blk(model);
      model.reset();
      model.get_registers(regs);
      foreach (regs[r]) begin
        uvm_reg_map maps[$];
        uvm_reg_field fields[$];
        uvm_check_e old[$];
        int checked = 0;
        uvm_status_e status;
        if (!regs[r].has_reset()) continue;
        regs[r].get_maps(maps);
        regs[r].get_fields(fields);
        foreach (fields[f]) begin
          old.push_back(fields[f].get_compare());
          if (!fields[f].has_reset()) fields[f].set_compare(UVM_NO_CHECK);
          if (fields[f].get_compare() == UVM_CHECK) checked++;
        end
        if (checked > 0) foreach (maps[m]) begin
          uvm_report_info(get_type_name(), $sformatf("Verifying reset value of register %s in map \"%s\"...", regs[r].get_full_name(), maps[m].get_full_name()), UVM_LOW);
          regs[r].mirror(status, UVM_CHECK, UVM_FRONTDOOR, maps[m], this);
          if (status != UVM_IS_OK) uvm_report_error(get_type_name(), $sformatf("Status was %s when reading reset value of register \"%s\" through map \"%s\".", status.name(), regs[r].get_full_name(), maps[m].get_full_name()));
        end
        foreach (fields[f]) fields[f].set_compare(old[f]);
      end
    endtask
  endclass

  // Flips every bit of one register both ways, and checks that each does what its access policy says.
  class uvm_reg_single_bit_bash_seq extends uvm_reg_sequence #(uvm_sequence #(uvm_reg_item));
    `uvm_object_utils(uvm_reg_single_bit_bash_seq)
    uvm_reg rg;
    function new(string name = "uvm_reg_single_bit_bash_seq"); super.new(name); endfunction

    virtual task body();
      uvm_reg_field fields[$];
      uvm_reg_map maps[$];
      if (rg == null) begin uvm_report_error("uvm_reg_bit_bash_seq", "No register specified to run sequence on"); return; end
      rg.get_fields(fields);
      rg.get_maps(maps);
      foreach (maps[m]) begin
        string mode[64];
        uvm_reg_data_t skip = 0;
        foreach (mode[k]) mode[k] = "RO"; // bits without a field should ignore writes
        foreach (fields[f]) for (int k = fields[f].get_lsb_pos(); k < fields[f].get_lsb_pos() + fields[f].get_n_bits(); k++) begin
          mode[k] = fields[f].get_access(maps[m]);
          skip[k] = fields[f].get_compare() == UVM_NO_CHECK || mode[k] inside {"WO", "WOC", "WOS", "WO1", "NOACCESS"};
        end
        uvm_report_info("uvm_reg_bit_bash_seq", $sformatf("Verifying bits in register %s in map \"%s\"...", rg.get_full_name(), maps[m].get_full_name()), UVM_LOW);
        for (int k = 0; k < 8 * rg.get_n_bytes(); k++) if (!skip[k]) bash_kth_bit(rg, k, mode[k], maps[m], skip);
      end
    endtask

    task bash_kth_bit(uvm_reg rg, int k, string mode, uvm_reg_map map, uvm_reg_data_t dc_mask);
      uvm_status_e status;
      uvm_reg_data_t val, exp, v;
      bit bit_val;
      uvm_report_info("uvm_reg_bit_bash_seq", $sformatf("...Bashing %s bit #%0d", mode, k), UVM_HIGH);
      repeat (2) begin
        v = rg.get();
        val = v;
        val[k] = ~val[k];
        bit_val = val[k];
        rg.write(status, val, UVM_FRONTDOOR, map, this);
        if (status != UVM_IS_OK) uvm_report_error("uvm_reg_bit_bash_seq", $sformatf("Status was %s when writing to register \"%s\" through map \"%s\".", status.name(), rg.get_full_name(), map.get_full_name()));
        exp = rg.get() & ~dc_mask;
        rg.read(status, val, UVM_FRONTDOOR, map, this);
        if (status == UVM_NOT_OK) uvm_report_error("uvm_reg_bit_bash_seq", $sformatf("Status was %s when reading register \"%s\" through map \"%s\".", status.name(), rg.get_full_name(), map.get_full_name()));
        val &= ~dc_mask;
        if (val != exp) uvm_report_error("uvm_reg_bit_bash_seq", $sformatf("Writing a %b in bit #%0d of register \"%s\" with initial value 'h%h yielded 'h%h instead of 'h%h", bit_val, k, rg.get_full_name(), v, val, exp));
      end
    endtask
  endclass

  class uvm_reg_bit_bash_seq extends uvm_reg_sequence #(uvm_sequence #(uvm_reg_item));
    `uvm_object_utils(uvm_reg_bit_bash_seq)
    protected uvm_reg_single_bit_bash_seq reg_seq;
    function new(string name = "uvm_reg_bit_bash_seq"); super.new(name); endfunction
    virtual task reset_blk(uvm_reg_block blk); endtask

    virtual task body();
      uvm_reg regs[$];
      if (model == null) begin uvm_report_error("uvm_reg_bit_bash_seq", "No register model specified to run sequence on"); return; end
      uvm_report_info("STARTING_SEQ", {"\n\nStarting ", get_name(), " sequence...\n"}, UVM_LOW);
      reg_seq = uvm_reg_single_bit_bash_seq::type_id::create("reg_single_bit_bash_seq");
      reset_blk(model);
      model.reset();
      model.get_registers(regs);
      foreach (regs[i]) begin
        reg_seq.rg = regs[i];
        reg_seq.start(null, this);
      end
    endtask
  endclass
