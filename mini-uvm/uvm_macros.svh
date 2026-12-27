// The common UVM macros, written the short way.
// `uvm_*_utils does one job: it registers the class with the factory under its own name.
`define uvm_object_utils(T) \
  typedef uvm_object_registry #(T, `"T`") type_id; \
  static function type_id get_type(); return type_id::get(); endfunction \
  virtual function uvm_object_wrapper get_object_type(); return type_id::get(); endfunction \
  virtual function string get_type_name(); return `"T`"; endfunction

`define uvm_object_param_utils(T) \
  typedef uvm_object_registry #(T) type_id; \
  static function type_id get_type(); return type_id::get(); endfunction \
  virtual function uvm_object_wrapper get_object_type(); return type_id::get(); endfunction

`define uvm_component_utils(T) \
  typedef uvm_component_registry #(T, `"T`") type_id; \
  static function type_id get_type(); return type_id::get(); endfunction \
  virtual function uvm_object_wrapper get_object_type(); return type_id::get(); endfunction \
  virtual function string get_type_name(); return `"T`"; endfunction

`define uvm_component_param_utils(T) \
  typedef uvm_component_registry #(T) type_id; \
  static function type_id get_type(); return type_id::get(); endfunction \
  virtual function uvm_object_wrapper get_object_type(); return type_id::get(); endfunction

`define uvm_declare_p_sequencer(SEQUENCER) \
  SEQUENCER p_sequencer; \
  virtual function void m_set_p_sequencer(); \
    super.m_set_p_sequencer(); \
    if (!$cast(p_sequencer, m_sequencer)) \
      `uvm_fatal("DCLPSQ", $sformatf("%m %s Error casting p_sequencer, please verify that this sequence/sequence item is intended to execute on this type of sequencer", get_full_name())) \
  endfunction

`define uvm_info(ID, MSG, VERBOSITY) \
  begin if (uvm_report_enabled(VERBOSITY, UVM_INFO, ID)) uvm_report_info(ID, MSG, VERBOSITY, `__FILE__, `__LINE__); end
`define uvm_warning(ID, MSG) \
  begin if (uvm_report_enabled(UVM_NONE, UVM_WARNING, ID)) uvm_report_warning(ID, MSG, UVM_NONE, `__FILE__, `__LINE__); end
`define uvm_error(ID, MSG) \
  begin if (uvm_report_enabled(UVM_NONE, UVM_ERROR, ID)) uvm_report_error(ID, MSG, UVM_NONE, `__FILE__, `__LINE__); end
`define uvm_fatal(ID, MSG) \
  begin if (uvm_report_enabled(UVM_NONE, UVM_FATAL, ID)) uvm_report_fatal(ID, MSG, UVM_NONE, `__FILE__, `__LINE__); end

// `uvm_do(req) is create + start_item + randomize + finish_item in one line.
`define uvm_create(ITEM) \
  begin $cast(ITEM, create_item(ITEM.get_type(), m_sequencer, `"ITEM`")); end
`define uvm_do(ITEM) `uvm_do_with(ITEM, {})
`define uvm_do_with(ITEM, CONSTRAINTS) \
  begin \
    `uvm_create(ITEM) \
    start_item(ITEM); \
    if (!ITEM.randomize() with CONSTRAINTS) `uvm_warning("RNDFLD", "Randomization failed in uvm_rand_send action") \
    finish_item(ITEM); \
  end

// A second write() for a component that listens to two analysis ports.
`define uvm_analysis_imp_decl(SFX) \
  class uvm_analysis_imp``SFX #(type T = int, type IMP = int) extends uvm_analysis_if #(T); \
    local IMP m_imp; \
    function new(string name, IMP imp); super.new(name, imp); m_imp = imp; endfunction \
    virtual function void write(T t); m_note(t); m_imp.write``SFX(t); endfunction \
    virtual function bit m_is_imp(); return 1; endfunction \
  endclass
