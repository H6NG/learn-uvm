// Chapter 9: Registers. The chip is a timer that lies about its own registers.
{
  const chip = ['chips/timer/timer_if.sv', 'chips/timer/timer.sv', 'chips/timer/top.sv'], bus = ['chips/timer/timer_item.sv', 'chips/timer/timer_driver.sv', 'chips/timer/timer_monitor.sv'];
  const REGS = [
    '<b>0x00 CTRL</b>: bit 0 <code>enable</code>, bit 1 <code>periodic</code>, bit 2 <code>irq_en</code>. Reset value 0.',
    '<b>0x04 LOAD</b>: how many clocks a round lasts, 16 bits. Reset value 0x64, which is 100.',
    '<b>0x08 COUNT</b>: clocks left in this round, 16 bits, read-only. Reset value 0.',
    '<b>0x0c STATUS</b>: bit 0 <code>expired</code>. The chip sets it when a round ends. Software clears it by writing a 1. Writing a 0 does nothing. Reset value 0.',
    '<b>0x10 SCRATCH</b>: 32 bits for software to use as a notepad. Reset value 0.',
    'Setting <code>enable</code> from 0 to 1 starts a round: COUNT gets the value of LOAD and goes down by 1 on each clock. The round ends after exactly LOAD clocks.',
    'With <code>periodic</code>, the next round starts at once, and it also takes exactly LOAD clocks. Without it, COUNT stays at 0. With <code>enable</code> at 0, COUNT stands still.',
    'The wire <b>irq</b> is 1 while <code>expired</code> and <code>irq_en</code> are both 1.',
  ];
  const hex = v => '0x' + (+v).toString(16), show = f => `${f.write === '1' ? 'write' : 'read'} 0x${(+f.addr).toString(16).padStart(2, '0')}${f.write === '1' ? ` = ${hex(f.data)}` : ''}`, clean = r => !r.error && FS.runErrors(r).length === 0;
  const first = r => FS.reports(r).find(m => m.sev === 'UVM_ERROR' || m.sev === 'UVM_FATAL')?.msg.trim();

  FS.lesson({
    id: 'bus-agent', ch: 9, n: 1, sub: 'Translate between register names and bus traffic', title: 'Magic numbers and the adapter', kind: 'code', bench: 'timer', defines: { TIMEOUT: '20us' },
    files: [{ name: 'timer_adapter.sv', src: 'lessons/9-registers/1-timer_adapter.sv', edit: true }, { name: 'timer_seq.sv', src: 'lessons/9-registers/1-timer_seq.sv' }, { name: 'timer_env.sv', src: 'lessons/9-registers/1-timer_env.sv' }, { name: 'timer_test.sv', src: 'lessons/9-registers/1-timer_test.sv' }],
    given: [...bus, 'chips/timer/timer_regs.sv', 'chips/timer/timer_base_seq.sv', ...chip], spec: REGS,
    intro: `<p>This timer is controlled through <b>registers</b>: small stores inside the chip, each with an address. An agent like the ones you know reads and writes them over a bus.</p>
<p>In <code>timer_seq.sv</code>, the first half works by hand. <code>access(1, 'h00, 'b101)</code> means “write CTRL: switch on, with interrupts”, but you have to look that up. In a chip with 500 registers, nobody can read such tests.</p>
<p>The second half uses a <b>register model</b>, a copy of the registers in the testbench. There you write <code>regs.load.write(bus_status, 30)</code>. An <b>adapter</b> turns that into a bus item. This one creates the item but doesn’t fill it in.</p>`,
    predict: { q: 'What does the chip get for <code>regs.load.write(bus_status, 30)</code>?', a: ['A write of 30 to LOAD', 'Nothing, because the item is empty', 'A read of address 0', 'Nothing, UVM stops with an error'], ok: 2,
      why: `An item can’t be empty. Its fields start at 0, and <code>write</code> = 0 means read, <code>addr</code> = 0 means CTRL. So the driver plays a perfectly normal read of CTRL. The model can’t tell either: it handed over a write, got an item back, and thinks LOAD is 30 now.` },
    task: `<p>Fill in both functions of the adapter.</p>
<ul><li><code>reg2bus</code> gets a register operation <code>rw</code> and returns a bus item.</li><li><code>bus2reg</code> gets a bus item that has been played, and fills in <code>rw</code>. That’s how the answer to a read gets back.</li></ul>
<p><code>rw</code> has four parts that matter here: <code>kind</code> (<code>UVM_READ</code> or <code>UVM_WRITE</code>), <code>addr</code>, <code>data</code> and <code>status</code> (<code>UVM_IS_OK</code> or <code>UVM_NOT_OK</code>).</p>
<p>At the end, the test sends two operations through your adapter and back without the chip. What comes out has to be what went in.</p>`,
    hints: ['The item says “write or read” with one bit, <code>rw</code> says it with a name. Everything else is a copy, in one function from <code>rw</code> to <code>item</code>, in the other from <code>item</code> to <code>rw</code>.', 'One way: <code>item.write = (rw.kind == UVM_WRITE);</code> and back with <code>rw.kind = item.write ? UVM_WRITE : UVM_READ;</code>. This bus has no error signal, so <code>rw.status</code> is always <code>UVM_IS_OK</code>.'],
    checks: ([r]) => {
      const want = ['write 0x04 = 0x1e', 'write 0x10 = 0xcafe', 'read 0x04', 'read 0x10'], got = FS.seen(r, /monitor/).slice(3).map(show), i = want.findIndex((w, k) => got[k] !== w), m = FS.reports(r, 'MODEL').map(x => x.msg), back = FS.reports(r, 'BACK').map(x => x.msg.match(/in: (.*), out: (.*)/)), odd = back.find(b => b?.[1] !== b?.[2]);
      const [a, b] = odd ? [odd[1].split(' '), odd[2].split(' ')] : [[], []], lost = ['kind', 'addr', 'data', 'status'].filter((_, k) => a[k] !== b[k]);
      return [
        ['The model’s four accesses reach the right registers', i < 0 && got.length === 4, i >= 0 ? `Access ${i + 1} through the model should be “${want[i]}”. The bus saw ${got[i] ? `“${got[i]}”` : 'nothing'}. That item came out of reg2bus.` : `The model makes 4 accesses, but the bus saw ${got.length}.`],
        ['The values read from the chip come back', m[0] === 'LOAD reads 0x1e' && m[1] === 'SCRATCH reads 0xcafe', m.length ? `The sequence was told: ${m.join(', ')}. The chip should have 0x1e in LOAD and 0xcafe in SCRATCH. The driver puts the answer into item.data, and bus2reg has to pass it on.` : 'The sequence never got to its reads.'],
        ['An operation survives the way there and back', back.length === 2 && !odd, odd ? `In went ${odd[1]}, out came ${odd[2]}. Different: ${lost.join(', ')}. bus2reg has to set all four parts. For this chip’s reads, data alone would do, but a predictor (lesson 3) needs the others.` : 'The test didn’t get that far.'],
        ['UVM reports no errors', clean(r), r.error ? `The simulator stopped: ${r.error.msg}` : `The log says: ${first(r)}`],
      ];
    },
    wrong: [
      { why: 'read and write swapped', hit: 0, code: (s, a) => a.replace('rw.kind == UVM_WRITE', 'rw.kind == UVM_READ') },
      { why: 'forgets the address', hit: 0, code: (s, a) => a.replace('    item.addr  = rw.addr;\n', '') },
      { why: 'only reg2bus', hit: 1, code: (s, a) => a.replace(/    rw\.\w+ +=.*\n/g, '') },
      { why: 'bus2reg only passes the data on', hit: 2, code: (s, a) => a.replace(/    rw\.(kind|addr|status) +=.*\n/g, '') },
    ],
    done: `<p>The adapter is the only place that knows both worlds. If the chip moves to another bus, you write a new adapter, and every register test keeps working.</p>
<p>Follow one read through the replay: the model calls <code>reg2bus</code>, your driver plays the item, the driver writes the answer into it, and <code>bus2reg</code> takes the answer out.</p>
<p><b>At work</b>, every read returning 0 is the classic sign of a problem here. Either <code>bus2reg</code> doesn’t copy the data, or the driver sends its answer in a separate response item. For that kind of driver, set <code>provides_responses = 1</code> in the adapter’s constructor. If you set it and the driver sends no response, the first access hangs forever.</p>
<p>Most company buses come with a ready-made agent and adapter. You’ll read adapters more often than write them.</p>
<p><b>Break it on purpose:</b> swap <code>UVM_WRITE</code> and <code>UVM_READ</code> in <code>reg2bus</code> only. Which of the messages in the log still look right?</p>`,
  });

  FS.lesson({
    id: 'reg-model', ch: 9, n: 2, sub: 'Give the registers names, fields and addresses, and tell wishes from facts', title: 'The register model', kind: 'code', bench: 'timer', defines: { TIMEOUT: '20us' },
    files: [{ name: 'timer_regs.sv', src: 'lessons/9-registers/2-timer_regs.sv', edit: true }, { name: 'timer_seq.sv', src: 'lessons/9-registers/2-timer_seq.sv', edit: true }, { name: 'timer_test.sv', src: 'lessons/9-registers/2-timer_test.sv' }, { name: 'timer_env.sv', src: 'lessons/9-registers/1-timer_env.sv' }],
    given: ['chips/timer/timer_adapter.sv', 'chips/timer/timer_base_seq.sv', ...bus, ...chip], spec: REGS,
    intro: `<p>In <code>timer_regs.sv</code> you find the model. Each register is a class with <b>fields</b>, which are bits that belong together. A <b>block</b> holds all the registers, and its <b>map</b> knows their addresses.</p>
<p>For every field, the model remembers two values:</p>
<ul><li><b>mirrored</b>: what we believe is in the chip now.</li><li><b>desired</b>: what we’d like to have there.</li></ul>
<p>The sequence calls <code>regs.load.write(bus_status, 20)</code>, then <code>regs.ctrl.enable.set(1)</code>. After that it waits for the timer’s interrupt.</p>`,
    predict: { q: 'What does the chip see of <code>enable.set(1)</code>?', a: ['A write of 1 to CTRL', 'A read of CTRL, then a write with bit 0 changed', 'Nothing'], ok: 2,
      why: `<code>set</code> only changes the desired value in the model. It takes no time, and nothing goes over the bus. Open the <b>Registers</b> tab and step to the end: for CTRL, desired is 1 and mirrored is still 0. The timer never starts, so the interrupt never comes.` },
    task: `<ol><li>In <code>ctrl_reg</code>, create and configure the fields <code>periodic</code> and <code>irq_en</code>, like <code>enable</code>.</li>
<li>In the block, give <code>ctrl</code> its address: one more <code>add_reg</code> for the map.</li>
<li>In <code>timer_seq.sv</code>, set all three fields to 1. Then send CTRL to the chip with <code>regs.ctrl.update(bus_status)</code>. It writes the desired values in a single bus access, if they differ from the mirrored ones.</li></ol>
<p>These are the arguments of <code>configure</code>, in order:</p>
<ol><li>the register it belongs to: <code>this</code></li><li><b>size</b>: how many bits</li><li><b>lsb</b>: the position of its lowest bit</li>
<li><b>access</b>: <code>"RW"</code> can be read and written, <code>"RO"</code> only read, <code>"W1C"</code> is cleared by writing a 1</li><li><b>volatile</b>: 1 if the chip changes it on its own</li>
<li>the <b>reset value</b></li><li>1 if it has a reset value</li><li>1 if <code>randomize()</code> may change it</li><li>1 if it can be accessed without its neighbours. That needs a bus that can write single bytes, so here it’s 0.</li></ol>`,
    hints: ['Where are the three fields? The chip’s description says which bit each one has. For the map, look at how <code>load</code> gets its address. CTRL is at 0x00.', 'Copy the two lines of <code>enable</code> for each new field, then change the name and the third argument: 1 for <code>periodic</code>, 2 for <code>irq_en</code>. In the sequence, the <code>update</code> comes after the last <code>set</code>.'],
    checks: ([r]) => {
      const f = Object.fromEntries(FS.reports(r, 'FIELD').map(m => m.msg.match(/^ctrl\.(\S+): (.*)$/)).filter(Boolean).map(m => [m[1], m[2]])), want = { enable: 0, periodic: 1, irq_en: 2 }, text = b => `1 bit at bit ${b}, RW, reset value 0`, off = Object.keys(want).find(k => f[k] !== text(want[k]));
      const w = FS.seen(r, /monitor/).filter(x => x.write === '1' && x.addr === '0').map(x => +x.data & 7), last = w.at(-1), nomap = FS.has(r, /ctrl' is not registered with any map/), names = ['enable', 'periodic', 'irq_en'], miss = names.filter((_, i) => !(last >> i & 1)), t = FS.reports(r, 'TICK').map(m => m.t), gaps = t.slice(1).map((x, i) => (x - t[i]) / 10), none = FS.has(r, /\[NO_IRQ\]/), at = r.trace.find(e => e.k === 'reg' && e.a[0] === 'model' && /ctrl$/.test(e.a[1]))?.a[2];
      return [
        ['CTRL has its three fields in the right places', !off && Object.keys(f).length === 3, r.error ? `The simulator stopped: ${r.error.msg} A field has to be created before it can be configured or set.` : off ? f[off] ? `${off} is ${f[off]}. It should be ${text(want[off])}.` : `The model’s CTRL has no field with the name ${off}. It has: ${Object.keys(f).join(', ') || 'none'}.` : 'CTRL has more fields than the chip.'],
        ['The chip gets a CTRL with all three bits set', last === 7, r.error ? 'The run stopped before that.' : w.length ? `The last write to CTRL was ${last}. Not set: ${miss.join(', ')}.` : nomap ? 'Nothing was written to CTRL. The log says why: the register isn’t registered with any map, so the model doesn’t know its address.' : +at ? `Nothing was written to CTRL, because the model thinks that it’s at 0x${(+at).toString(16).padStart(2, '0')}. CTRL is at 0x00.` : 'Nothing was written to CTRL. set() only changes the desired value. Something has to send it.'],
        ['An interrupt comes every 20 clocks, three times', !none && t.length === 3 && gaps.every(g => g === 20), r.error ? 'The run stopped before that.' : none ? 'The sequence waited 100 clocks for an interrupt that didn’t come. The timer needs enable for its first round, periodic for the next ones, and irq_en for the wire.' : t.length === 3 ? `The rounds took ${gaps.join(' and ')} clocks.` : `${t.length} of 3 rounds ended.`],
        ['UVM reports no errors', clean(r) && !nomap, r.error ? `The simulator stopped: ${r.error.msg}` : nomap ? 'The log warns that ctrl isn’t in any map.' : `The log says: ${first(r)}`],
      ];
    },
    wrong: [
      { why: 'forgets the update', hit: 1, edits: (s, a) => ({ ...a, 'timer_seq.sv': a['timer_seq.sv'].replace('    regs.ctrl.update(bus_status);\n', '') }) },
      { why: 'forgets the address', hit: 1, edits: (s, a) => ({ ...a, 'timer_regs.sv': a['timer_regs.sv'].replace('    default_map.add_reg(ctrl,    \'h00, "RW");\n', '') }) },
      { why: 'the wrong address', hit: 1, edits: (s, a) => ({ ...a, 'timer_regs.sv': a['timer_regs.sv'].replace('add_reg(ctrl,    \'h00', 'add_reg(ctrl,    \'h14') }) },
      { why: 'periodic and irq_en swapped', hit: 0, edits: (s, a) => ({ ...a, 'timer_regs.sv': a['timer_regs.sv'].replace('periodic.configure(this, 1,  1,', 'periodic.configure(this, 1,  2,').replace('irq_en.configure  (this, 1,  2,', 'irq_en.configure  (this, 1,  1,') }) },
      { why: 'configures a field that was never created', hit: 0, edits: (s, a) => ({ ...a, 'timer_regs.sv': a['timer_regs.sv'].replace('    irq_en   = uvm_reg_field::type_id::create("irq_en");\n', '') }) },
      { why: 'only sets enable and periodic', hit: 1, edits: (s, a) => ({ ...a, 'timer_seq.sv': a['timer_seq.sv'].replace('    regs.ctrl.irq_en.set(1);\n', '') }) },
    ],
    done: `<p>What each call does:</p>
<ul><li><code>set</code>: changes the desired value. No bus traffic.</li><li><code>update</code>: writes the desired value to the chip if it differs from the mirrored one.</li><li><code>write</code>: sends a value for the whole register, even if nothing changes, and sets the desired value too.</li><li><code>read</code>: asks the chip and gives you the answer.</li><li><code>mirror</code> with <code>UVM_CHECK</code>: reads, and reports an error if the chip’s answer differs from the mirrored value. The sequence did that at the end, so it was your first register check.</li></ul>
<p>The block’s last line is <code>lock_model()</code>. It works out all addresses, and from then on nothing can be added. In <code>timer_env.sv</code>, <code>set_sequencer</code> tells the map which sequencer and which adapter lead to the bus.</p>
<p><b>At work</b>, nobody types a model for 500 registers. A script generates it from the same table that the chip’s designers use. If accesses do nothing or addresses look wrong, check that <code>build()</code> was called and ends with <code>lock_model()</code>. The library never calls <code>build()</code> of a block or a register for you.</p>
<p><b>Break it on purpose:</b> write <code>regs.ctrl.write(bus_status, 7)</code> instead of the three <code>set</code> calls and the update. It does the same here. When would you prefer the named fields?</p>`,
  });

  FS.lesson({
    id: 'broken-mirror', ch: 9, n: 3, broken: true, sub: 'The register test complains about a chip that’s fine. Find out who’s wrong', title: 'Broken bench: the stale mirror', kind: 'code', bench: 'timer', defines: { TIMEOUT: '20us' },
    files: [{ name: 'timer_env.sv', src: 'lessons/9-registers/3-timer_env.sv', edit: true }, { name: 'timer_seq.sv', src: 'lessons/9-registers/3-timer_seq.sv' }],
    given: ['chips/timer/timer_adapter.sv', 'chips/timer/timer_regs.sv', 'chips/timer/timer_base_seq.sv', 'chips/timer/timer_test.sv', ...bus, ...chip], spec: REGS,
    runs: [{ name: 'Good chip' }, { name: 'Chip with a bug in LOAD', defines: { BUG_NARROW: true } }],
    intro: `<p>This register test was green for weeks. It writes registers through the model, then calls <code>mirror(bus_status, UVM_CHECK)</code> on each: read the chip, and compare with what the model believes.</p>
<p>Now the firmware team has added its start-up code, <code>boot_seq</code>. It sets up LOAD and CTRL with plain bus items, like you did by hand in lesson 1.</p>
<p>The boot code is right, and so is the chip in the first run.</p>`,
    predict: { q: 'What does the test say about the good chip?', a: ['Nothing, everything is as it should be', 'There are errors for LOAD and CTRL', 'There’s an error for every register', 'Nothing, because mirror first takes over the value from the chip'], ok: 1,
      why: `The model is told to update itself after each access (<code>set_auto_predict(1)</code>). But that only covers accesses that go <i>through the model</i>. The boot code went straight to the bus, so the model still believes in the reset values. <code>mirror</code> compares first and takes over the new value afterwards. SCRATCH was written through the model, so it’s fine.` },
    task: `<p>Read the first error in the log. It has the value from the chip and the value from the model. Which one is right? The <b>Registers</b> tab shows when the model last heard about LOAD.</p>
<p>Somebody does see every access: the monitor. The library has a part that listens to it and updates the model, the <code>uvm_reg_predictor</code>. Put one into the environment:</p>
<ol><li>Declare and create a <code>uvm_reg_predictor #(timer_item)</code>. It’s a component, so its parent is <code>this</code>.</li>
<li>Set its two variables: <code>map</code> (whose registers?) and <code>adapter</code> (how to read a bus item?).</li>
<li>Connect the monitor’s <code>ap</code> to its <code>bus_in</code>.</li>
<li>Switch auto-predict off. Otherwise the model’s own accesses are counted twice.</li></ol>
<p>The second run has a chip with a real bug: LOAD loses its top bit. That error has to stay.</p>`,
    hints: ['Everything happens in <code>timer_env.sv</code>. Create the predictor in <code>build_phase</code>. The other three steps belong in <code>connect_phase</code>, where the agent and its monitor exist.', 'The map is <code>regs.default_map</code>, and the adapter is the one the environment already has. The connection is <code>agent.monitor.ap.connect(predictor.bus_in);</code>, and auto-predict goes off with <code>set_auto_predict(0)</code>.'],
    checks: ([r, b]) => {
      const bad = q => q.trace.filter(e => e.k === 'reg' && e.a[0] === 'mirror_error').map(e => ({ reg: String(e.a[1]).split('.').at(-1), chip: hex(e.a[2]), model: hex(e.a[3]) })), e = bad(r)[0], told = r.trace.filter(e => e.k === 'reg' && e.a[0] === 'predict').length, acc = FS.seen(r, /monitor/).length, comp = [...FS.comps(r)].find(([, c]) => c.kind === 'predictor'), fed = FS.wired(r, /monitor/, /bus_in/), load = bad(b).some(x => x.reg === 'load'), dead = q => q.error?.msg ?? FS.reports(q).find(m => m.sev === 'UVM_FATAL')?.msg, stop = dead(r), many = n => n === 1 ? 'was 1 access' : `were ${n} accesses`, times = told === 1 ? 'once' : `${told} times`;
      const why = !comp ? 'There’s no predictor in the testbench yet.' : !fed ? 'There’s a predictor, but the monitor isn’t connected to it, so it hears nothing.' : 'The predictor is connected, so look at its map and its adapter.';
      return [
        ['The good chip isn’t blamed', !e && clean(r), r.error ? `The simulator stopped: ${stop} A predictor without a map can’t find any register.` : FS.has(r, /REG\/WRITE\/NULL/) ? 'The predictor has no adapter, so it can’t read the monitor’s items.' : e ? `${e.reg.toUpperCase()}: the chip says ${e.chip}, but the model still believed ${e.model}. The chip is right. ${why}` : `The log says: ${first(r)}`],
        ['The model is told about every access, once', told === acc && acc > 0, stop ? 'The run stopped early.' : told > acc ? `There ${many(acc)} on the bus, but the model was updated ${times}. Auto-predict and the predictor both report the model’s own accesses. That goes wrong for fields that change with every write or read, so use only one of them.` : `There ${many(acc)} on the bus, and the model was updated ${times}. ${why}`],
        ['The real bug in LOAD still gets reported', load && !dead(b), dead(b) ? 'The second run stopped early.' : 'In the second run, LOAD lost its top bit, and nobody complained. The chip’s value still has to be compared with the model’s.'],
      ];
    },
    wrong: [
      { why: 'only switches auto-predict off', hit: 0, code: s => s.replace('set_auto_predict(1)', 'set_auto_predict(0)') },
      { why: 'forgets to connect the monitor', hit: 0, code: (s, a) => a.replace('    agent.monitor.ap.connect(predictor.bus_in);\n', '') },
      { why: 'leaves auto-predict on', hit: 1, code: (s, a) => a.replace('set_auto_predict(0)', 'set_auto_predict(1)') },
      { why: 'forgets the adapter', hit: 0, code: (s, a) => a.replace('    predictor.adapter = adapter;\n', '') },
      { why: 'forgets the map', hit: 0, code: (s, a) => a.replace('    predictor.map     = regs.default_map;\n', '') },
    ],
    done: `<p>There are two ways to keep the model up to date:</p>
<ul><li><b>Auto-predict</b>: after each of its own accesses, the model assumes that the chip did what it was told. That’s one line, but it misses all other traffic.</li><li><b>A predictor</b> on the monitor: it sees every access, whoever made it. Use this one when more than your register test can reach the bus.</li></ul>
<p>Both apply the field’s access policy. After a write of 1 to a <code>W1C</code> field, the model expects 0 there.</p>
<p><b>At work</b>, look for this line: <code>value read from DUT (...) does not match mirrored value (...)</code>. DUT means “device under test”, the chip. If the mirrored value is still the reset value, suspect the testbench first. If you have switched auto-predict off and there’s no predictor, or it isn’t connected, every register you’ve written looks wrong.</p>
<p>Some people get rid of the message by calling <code>mirror</code> without <code>UVM_CHECK</code>. Then the model believes whatever the chip says, and the test can never fail again.</p>
<p><b>Break it on purpose:</b> delete the <code>connect</code> line and see how many registers are wrong now, and why SCRATCH is among them.</p>`,
  });

  FS.lesson({
    id: 'timer-tapeout', ch: 9, n: 4, sub: 'Some of these timers lie about their registers. Write the test that finds out', title: 'Tape-out: the timer', kind: 'tapeout', bench: 'timer', bugs: ['HEX_SLIP', 'NARROW', 'ALIAS', 'OPEN_COUNT', 'WIPER', 'ACK_OFF', 'LATE_LAP'],
    files: [{ name: 'timer_seq.sv', src: 'lessons/9-registers/4-timer_seq.sv', edit: true }],
    given: ['chips/timer/timer_regs.sv', 'chips/timer/timer_base_seq.sv', 'chips/timer/timer_env.sv', 'chips/timer/timer_adapter.sv', 'chips/timer/timer_test.sv', ...bus, 'chips/timer/timer_if.sv', 'chips/timer/top.sv'], spec: REGS,
    intro: `<p>This time there are timers on the tray, and some are broken. The testbench is complete, with a model and a predictor. The test sequence is up to you: what to access, and what to check.</p>
<p><b>Every <code>UVM_ERROR</code> or <code>UVM_FATAL</code> counts as “this chip is broken”</b>, no matter where it comes from: <code>mirror</code> with <code>UVM_CHECK</code>, a ready-made sequence, or your own <code>\`uvm_error</code>. So a mistake in your test can cost you a good chip.</p>
<p>The library brings two register tests along. <code>uvm_reg_hw_reset_seq</code> reads every register and compares it with its reset value. The starting code runs it. <code>uvm_reg_bit_bash_seq</code> flips every bit both ways. You start it the same way. Both expect a chip fresh out of reset, so run them before you write anything yourself.</p>`,
    task: `<p>Write a sequence that catches every broken timer and accepts every good one.</p>
<p>COUNT and STATUS need care. The chip changes them on its own, so the model marks them as <b>volatile</b>, and <code>mirror</code> and the ready-made sequences never compare them. (The library also prints a warning that their mirrored value may be old. That’s fine.) To check them, read them yourself with <code>regs.count.read(bus_status, value)</code> at a moment when you know what they must be. <code>value</code> is a <code>uvm_reg_data_t</code>.</p>
<p>From <code>timer_base_seq.sv</code> you have <code>wait_clocks(n)</code>, <code>wait_irq()</code>, which reports an error if no interrupt comes, and the wires as <code>vif</code>. One clock is 10 ns, and <code>$time</code> gives the time in ns. If you look at <code>vif.irq</code> yourself, call <code>wait_clocks(1)</code> after the last access, because the wires change a moment after the clock edge.</p>`,
    hints: ['Start with the two ready-made sequences and see what gets through. They write a register and read back the same one. What if a write also changes a <i>different</i> register? Write different values to several registers, then compare all of them with <code>regs.mirror(bus_status, UVM_CHECK)</code>.',
      'Test what must <i>not</i> happen. Writing to COUNT while the timer is off must not change it. Writing 0 to STATUS must not clear <code>expired</code>. Clearing <code>expired</code> must leave CTRL alone, but for that, <code>expired</code> has to be 1 first, and <code>irq_en</code> too.',
      'Some bugs aren’t in any register. Run the timer in periodic mode for several rounds. After an interrupt, note <code>$time</code>, clear <code>expired</code>, wait for the next interrupt and compare the difference with LOAD times 10 ns.'],
    done: `<p>The two ready-made sequences find two of the seven bugs. They only take a few lines, so run them on every chip, first thing. They can’t find the rest, because they look at one register at a time and skip everything volatile.</p>
<p>The other five needed questions of your own:</p><ul><li>Did anything change that I <b>didn’t</b> write?</li><li>Does it also stay the same when it <b>should</b>?</li><li>Does the chip <b>do</b> what its registers say?</li></ul>
<p><b>At work</b>, <code>uvm_reg_bit_bash_seq</code> really writes to the registers. It switches this timer on for a moment. On other chips it might start a transfer or lock a register for good, so teams exclude such registers from it. Search for <code>NO_REG_TESTS</code>, and for <code>NO_REG_BIT_BASH_TEST</code>. (That works with the real library, not here.)</p>
<p><b>Break it on purpose:</b> run only the bit bash on a new tray, and see which chips it can’t tell from a good one.</p>`,
  });

  FS.FREE.push({ id: 'timer', title: 'Timer with registers', chip: 'Timer', bench: 'timer', files: [{ name: 'timer_seq.sv', src: 'chips/timer/timer_seq.sv' }, { name: 'timer_test.sv', src: 'chips/timer/timer_test.sv' }] });
}
