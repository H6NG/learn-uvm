{
  const D = 'lessons/4-watching/', C = 'chips/fifo_uvm/', given = (...f) => f.map(x => `${C}${x}.sv`), n = x => +x;
  const list = a => a.length ? a.slice(0, 10).join(', ') + (a.length > 10 ? ' ...' : '') : 'nothing', first = r => FS.reports(r).find(m => m.sev === 'UVM_ERROR' || m.sev === 'UVM_FATAL'), quote = r => { const e = first(r); return e ? `At ${e.t} ns it said: “${e.msg}”.` : r.error ? `The run stopped: ${r.error.msg}` : ''; };
  const pushes = r => FS.seen(r).filter(f => f.push === '1').map(f => f.din), pops = r => FS.seen(r).filter(f => f.pop === '1').map(f => f.dout);

  FS.lesson({
    id: 'monitor', ch: 4, n: 1, title: 'The monitor', sub: 'Turn moving wires back into items, and find out why the moment matters', kind: 'code', bench: 'fifo_uvm', defines: { TIMEOUT: '1us' },
    files: [{ name: 'fifo_monitor.sv', src: D + '1-monitor.sv', edit: true }, { name: 'fifo_seq.sv', src: D + '1-seq.sv' }, { name: 'fifo_scoreboard.sv', src: D + '1-scoreboard.sv' }],
    given: given('fifo_if', 'fifo_item', 'fifo_driver', 'fifo_agent', 'fifo_env', 'fifo_test', 'top', 'fifo'),
    runs: [{ name: 'Driver 2 ns after the edge', defines: { DRIVE_DELAY: 2 } }, { name: 'Driver 8 ns after the edge', defines: { DRIVE_DELAY: 8 } }],
    intro: `<p>The FIFO is back, the queue that holds 4 values. Now it has a UVM testbench.</p>
<p>A checker can’t work with wires. It wants items, such as “push 11”. The <b>monitor</b> makes them: it looks at the wires and writes down what happened in a new item. It’s the driver’s job backwards.</p>
<p>This sequence pushes 11, 12 and 13, then pops three times. The chip is good, but the scoreboard complains. The monitor waits 1 ns after each clock edge, to let the chip react, and then reads the wires.</p>`,
    predict: { q: 'Which values will this monitor report for the three pops?', a: ['11, 12, 13', '12, 13, 0', '11, 11, 11', 'It sees no pops at all'], ok: 1,
      why: `<code>dout</code> shows the oldest value inside. At the clock edge the chip performs the pop, and right after it <code>dout</code> already shows the next value. The monitor looks 1 ns too late, so it pairs this pop with the next value. After the third pop nothing is left inside, and the unused place happens to show 0.` },
    task: `<p>Make the monitor read the wires as they were <b>at</b> the clock edge, which is what the chip saw.</p><p>There’s a tool for it in <code>fifo_if.sv</code>: the clocking block <code>mon_cb</code>. A <b>clocking block</b> is a list of wires that are all sampled at one clock edge, with the values from right before it.</p><p>Your monitor runs twice. The second time the driver is slower, so a lucky delay won’t do.</p>`,
    hints: ['The chip reads its inputs at the rising clock edge. Any other moment shows you a different picture. What does the <code>#1</code> do here?', 'Wait with <code>@(vif.mon_cb);</code> and read every wire through the clocking block, for example <code>vif.mon_cb.dout</code>. Mixing <code>@(vif.mon_cb)</code> with plain <code>vif.dout</code> brings the problem back.'],
    checks: rs => {
      const bad = (get, want) => rs.findIndex(r => get(r).join() !== want), when = i => i ? 'When the driver is 8 ns late, the' : 'The', p = bad(pops, '11,12,13'), q = bad(pushes, '11,12,13'), e = rs.findIndex(r => r.error || FS.runErrors(r).length);
      return [
        ['The monitor reports the pushes 11, 12, 13', q < 0, q < 0 ? '' : `${when(q)} monitor reported these pushes: ${list(pushes(rs[q]))}. ${pushes(rs[q]).length < 3 ? 'Three pushes in a row keep push high for three clock edges, so every edge counts, not only a change of the wire.' : 'Each clock edge with push = 1 is one push.'}`],
        ['The monitor reports the pops 11, 12, 13', p < 0, p < 0 ? '' : `${when(p)} monitor reported these values for the pops: ${list(pops(rs[p]))}. ${pops(rs[p]).join().startsWith('12,13') ? 'Every value is one too late, because dout was read after the chip had done the pop.' : 'Read all wires at the same clock edge.'}`],
        ['The scoreboard has nothing to complain about', e < 0, e < 0 ? '' : `The chip is good, but the scoreboard doesn’t agree. ${quote(rs[e])}`],
      ];
    },
    wrong: [
      { why: 'waits for mon_cb, but reads the raw wires', hit: 1, code: s => s.replace('@(posedge vif.clk);', '@(vif.mon_cb);').replace(/ +#1; .*\n/, '') },
      { why: 'waits for push or pop to rise', hit: 0, code: s => s.replace('@(posedge vif.clk);', '@(posedge vif.push or posedge vif.pop);') },
      { why: 'a longer delay, which works by luck with the fast driver', hit: 1, code: s => s.replace('#1; ', '#4; ') },
      { why: 'takes the inputs at the edge, but dout after it', hit: 1, code: (s, a) => a.replace('seen.dout  = vif.mon_cb.dout', 'seen.dout  = vif.dout') },
    ],
    done: `<p>A monitor turns pins back into items, one per clock edge where something happens. Every wire in an item must come from the same moment, the clock edge, because that’s when the chip decides. Reading straight after <code>@(posedge vif.clk)</code> also works here, because the chip’s registers use <code>&lt;=</code> and change a moment later. The clocking block does it without relying on that.</p>
<p>A monitor <b>never drives a wire</b>, so you can leave it in place when someone else does the driving. And it <b>never asks the driver</b> what was sent. If the driver has a bug, its story and the wires differ, and the wires are what the chip got.</p>
<p><b>At work</b>, when every value in a report is right but one step late, check the sampling moment first.</p>
<p><b>Break it on purpose:</b> read only <code>dout</code> without the clocking block. The pushes stay right and the pops go wrong again.</p>`,
  });

  FS.lesson({
    id: 'scoreboard', ch: 4, n: 2, title: 'The scoreboard', sub: 'Connect a listener, build a model of the chip, and let your code catch the bug from chapter 0', kind: 'code', bench: 'fifo_uvm', random: true,
    files: [{ name: 'fifo_scoreboard.sv', src: D + '2-scoreboard.sv', edit: true }, { name: 'fifo_env.sv', src: D + '2-env.sv', edit: true }, { name: 'fifo_seq.sv', src: D + '2-seq.sv' }],
    given: given('fifo_item', 'fifo_monitor', 'fifo_agent', 'fifo_test', 'fifo_if', 'top', 'fifo'),
    runs: [{ name: 'Good chip' }, { name: 'Broken chip 1', defines: { BUG_OVERWRITE: true } }, { name: 'Broken chip 2', defines: { BUG_EMPTY_STEP: true } }],
    intro: `<p>The monitor sees everything, but it doesn’t judge. That’s the <b>scoreboard’s</b> job: it knows what the chip should do, and compares.</p>
<p>They talk through an <b>analysis port</b>. The monitor calls <code>ap.write(item)</code>, and everyone connected to that port gets the item. On the other end, the scoreboard has an <b>imp</b>, short for implementation. For each item that arrives, the imp calls the scoreboard’s <code>write</code> function.</p>
<p>In this testbench, nobody has connected the two yet.</p>`,
    predict: { q: 'The monitor writes about 80 items to a port with nothing on the other end. What happens?', a: ['UVM reports an error, because the port isn’t connected', 'The monitor waits until someone listens', 'The items go nowhere, and nobody says a word'], ok: 2,
      why: `An analysis port is a broadcast. Zero listeners is allowed, so <code>write</code> returns at once and the item is lost. The run looks clean. The only clue is the last line: 0 pops checked.` },
    spec: ['<b>Push</b> adds <code>din</code> at the back. When 4 values are inside, a push is ignored, even if there’s a pop at the same clock edge.', '<b>Pop</b> removes the oldest value. When the FIFO is empty, a pop is ignored, even if there’s a push at the same clock edge.', '<b>dout</b> shows the oldest value inside. In an item with a pop, <code>t.dout</code> is the value that was popped.'],
    task: `<p>Do two things:</p><ol><li>In <code>fifo_env.sv</code>, connect the monitor’s port <code>ap</code> to the scoreboard’s <code>imp</code>.</li><li>In <code>fifo_scoreboard.sv</code>, fill in <code>write</code>. Keep the queue <code>expected</code> in step with what the chip should do. That queue is your <b>reference model</b>. On each pop that counts, compare <code>t.dout</code> with the oldest value and report a difference with <code>\`uvm_error</code>.</li></ol><p>Your scoreboard then meets one good chip and two broken ones.</p>`,
    hints: ['Connections go from the one who calls to the one who is called: port first, then imp. The path to the port starts at <code>agent.monitor</code>. For the model, think about which pushes and pops the chip ignores.', 'In <code>connect_phase</code>: <code>agent.monitor.ap.connect(scoreboard.imp);</code>. In <code>write</code>: <code>expected.push_back(...)</code>, <code>expected.pop_front()</code> and <code>expected.size()</code>. Work out whether the push and the pop count <b>before</b> you change the queue.'],
    checks: rs => {
      const got = r => r.trace.filter(e => e.k === 'receive' && /scoreboard/.test(e.a[0])).length, ok = r => !r.error && !FS.runErrors(r).length, caught = r => FS.reports(r).some(m => m.sev === 'UVM_ERROR'), miss = (i, what) => rs[i].error ? `The run stopped: ${rs[i].error.msg}` : `${what} Your scoreboard reported nothing.`;
      return [
        ['The scoreboard receives the monitor’s items', got(rs[0]) > 0, `The monitor sent ${FS.seen(rs[0]).length} items and the scoreboard got none. Nothing connects them.`],
        ['It stays quiet on the good chip', got(rs[0]) > 0 && ok(rs[0]), got(rs[0]) ? `The chip is right, so your model isn’t. ${quote(rs[0])} Read the rules for push and pop again, above all for both at once.` : 'It hasn’t judged anything yet.'],
        ['It catches a chip that overwrites a value when it’s full', caught(rs[1]), miss(1, 'This chip accepted a push while it was full, and lost the oldest value.')],
        ['It catches a chip that goes wrong after a pop while empty', caught(rs[2]), miss(2, 'This chip gave wrong values after somebody popped it while it was empty.')],
      ];
    },
    wrong: [
      { why: 'writes the model but forgets to connect', hit: 0, edits: (s, a) => ({ 'fifo_scoreboard.sv': a['fifo_scoreboard.sv'] }) },
      { why: 'connects but doesn’t compare', hit: 2, edits: (s, a) => ({ 'fifo_env.sv': a['fifo_env.sv'] }) },
      { why: 'forgets that a full FIFO ignores a push', hit: 1, edits: (s, a) => ({ ...a, 'fifo_scoreboard.sv': a['fifo_scoreboard.sv'].replace(' && expected.size() < 4', '') }) },
      { why: 'pops first, then asks if there is room', hit: 1, edits: (s, a) => ({ ...a, 'fifo_scoreboard.sv': a['fifo_scoreboard.sv'].replace('if (can_push) expected', 'if (t.push && expected.size() < 4) expected') }) },
      { why: 'compares with the value after the popped one', hit: 1, edits: (s, a) => ({ ...a, 'fifo_scoreboard.sv': a['fifo_scoreboard.sv'].replace('t.dout !== oldest', 'expected.size() > 0 && t.dout !== expected[0]') }) },
    ],
    done: `<p>The first broken chip is the one you caught by hand in chapter 0. Now it takes no patience at all.</p>
<p>A <b>reference model</b> does what the chip should do, in the most direct code you can write. It comes from the spec, never from the RTL. Copy the RTL and you copy its bugs.</p>
<p>An <b>analysis port</b> doesn’t know who listens. You can add a second listener, such as a coverage collector, without touching the monitor.</p>
<p><b>At work</b>, have every scoreboard print how much it compared. “0 checked” with 0 errors is the most dangerous pass there is.</p>
<p><b>Break it on purpose:</b> delete the connection again and look for a complaint in the log. There isn’t one.</p>`,
  });

  FS.lesson({
    id: 'same-object', ch: 4, n: 3, broken: true, title: 'Broken bench: the changing past', sub: 'The chip is good, the monitor sees the right values, and every pop is reported wrong', kind: 'code', bench: 'fifo_uvm', defines: { TIMEOUT: '1us' },
    files: [{ name: 'fifo_monitor.sv', src: D + '3-monitor.sv', edit: true }, { name: 'fifo_scoreboard.sv', src: D + '3-scoreboard.sv' }, { name: 'fifo_seq.sv', src: D + '3-seq.sv' }],
    given: given('fifo_item', 'fifo_if', 'fifo_driver', 'fifo_agent', 'fifo_env', 'fifo_test', 'top', 'fifo'),
    runs: [{ name: 'Good chip' }, { name: 'Broken chip', defines: { BUG_OVERWRITE: true } }],
    intro: `<p>A colleague changed this testbench, and now it blames a good chip. The sequence pushes 11, 12, 13, 14 and 15, where 15 doesn’t fit, and then pops four times. The log says:</p>
<div class="hint"><pre>UVM_ERROR ... pop gave 11, expected 0
UVM_ERROR ... pop gave 12, expected 0
UVM_ERROR ... pop gave 13, expected 0
UVM_ERROR ... pop gave 14, expected 0</pre></div>
<p>The pops are right. It’s the <b>expected</b> value that’s nonsense: nobody ever pushed a 0. The scoreboard keeps every pushed item in a queue, and its code is fine. You can read it, but you can’t change it.</p>`,
    task: `<p>Run it and step through the pushes. Then find out why the scoreboard’s memory changes, and fix the monitor.</p>`,
    hints: ['A class variable in SystemVerilog holds a <b>handle</b>: it points to an object. <code>push_back(t)</code> stores the handle, not a copy of what’s inside. How many item objects does this monitor ever make?', 'Every call of <code>ap.write</code> needs an object of its own. Where in the loop does <code>type_id::create</code> belong?'],
    checks: ([g, b]) => {
      const ev = g.trace.filter(e => e.k === 'broadcast'), ids = new Set(ev.map(e => e.a[1].id)).size, e = FS.runErrors(g), all = pushes(g).join() === '11,12,13,14,15' && pops(g).length === 4;
      return [
        ['The good chip gets no errors', !g.error && !e.length && all, g.error ? `The run stopped: ${g.error.msg}` : e.length ? `There are still ${e.length} false alarms. ${quote(g)}` : `The monitor no longer reports everything. Pushes: ${list(pushes(g))}. Pops: ${list(pops(g))}.`],
        ['Every item the monitor sends is an object of its own', ev.length > 1 && ids === ev.length, `The monitor sent ${ev.length} items, but they were only ${ids} different object${ids === 1 ? '' : 's'}. Everyone who kept an earlier one sees it change.`],
        ['The broken chip is still caught', FS.reports(b).some(m => m.sev === 'UVM_ERROR'), 'The other chip loses a value, and now nobody reports it.'],
      ];
    },
    wrong: [
      { why: 'makes a copy but sends the original', hit: 0, code: s => s.replace('ap.write(seen);', 'void\'(seen.clone());\n        ap.write(seen);') },
      { why: 'a new object for pushes only', hit: 1, code: s => s.replace('        seen.rst ', '        if (vif.mon_cb.push) seen = fifo_item::type_id::create("seen");\n        seen.rst ') },
      { why: 'creates the object in build_phase', hit: 1, code: s => s.replace('fifo_item seen = fifo_item::type_id::create("seen");', '').replace('uvm_analysis_port #(fifo_item) ap;', 'uvm_analysis_port #(fifo_item) ap;\n  fifo_item seen;').replace('super.build_phase(phase);', 'super.build_phase(phase);\n    seen = fifo_item::type_id::create("seen");') },
      { why: 'stops sending the pops', hit: 0, code: s => s.replace('ap.write(seen);', 'if (!seen.pop) ap.write(seen);') },
    ],
    done: `<p>The monitor made one object and filled it in again and again. The scoreboard’s queue held several handles to that one object, so all its entries showed whatever came last. Here that was a pop, with 0 on <code>din</code>.</p>
<p>An analysis port passes the handle, not a copy. So the rule has two sides. The <b>sender</b> creates a new item for each write and doesn’t touch it afterwards. The <b>listener</b> never changes an item it receives, because other listeners hold the same one.</p>
<p><b>At work</b>, you’ll recognise it by this: all entries of a list are equal, and they equal the newest one. Some teams create one item and send <code>clone()</code> of it. That works too, as long as the item class has a correct <code>do_copy</code>.</p>
<p><b>Break it on purpose:</b> create a new item only when <code>push</code> is 1. How many errors do you expect?</p>`,
  });

  FS.lesson({
    id: 'fifo-tapeout', ch: 4, n: 4, title: 'Tape-out: the FIFO', sub: 'The traffic is given. Write the checker, then decide what to ship', kind: 'tapeout', bench: 'fifo_uvm',
    bugs: ['EMPTY_STEP', 'EARLY_FULL', 'LAZY_EMPTY', 'SHORT_COUNT', 'SNEAK_IN', 'SHY_DOUT', 'HALF_RESET'],
    files: [{ name: 'fifo_scoreboard.sv', src: D + '4-scoreboard.sv', edit: true }], given: given('fifo_seq', 'fifo_item', 'fifo_monitor', 'fifo_driver', 'fifo_agent', 'fifo_env', 'fifo_test', 'fifo_if', 'top'),
    intro: `<p>In chapter 3 you had a checker and wrote the traffic. This time it’s the other way round. The sequence visits every corner of the FIFO: full, empty, both at once, resets in the middle of work.</p>
<p>Several chips are on the tray, and at least one is good. <b>Every <code>UVM_ERROR</code> from your scoreboard is a verdict</b>: this chip doesn’t ship. Stay silent on a broken chip and customers get it. Blame a good one and you throw it away.</p>
<p>The monitor sends one item for each clock edge where <code>rst</code>, <code>push</code> or <code>pop</code> is 1. The item holds all pins as they were right <b>before</b> that edge. So the outputs show the FIFO before this push or pop has any effect.</p>`,
    spec: ['<b>Reset:</b> a clock edge with <code>rst</code> = 1 empties the FIFO. Push and pop don’t count at that edge. In an item with <code>rst</code> = 1, don’t judge the outputs: before the very first reset they can be anything.',
      '<b>Push</b> adds <code>din</code> at the back. With 4 values inside, a push is ignored, even if there’s a pop at the same edge.', '<b>Pop</b> removes the oldest value. With nothing inside, a pop is ignored, even if there’s a push at the same edge.', '<b>Both at once</b>, with 1 to 3 values inside: both happen, so the number of values stays the same.',
      '<b>dout</b> shows the oldest value whenever there is one, with or without a pop. When the FIFO is empty, dout can be anything.', '<b>count</b> is the number of values inside, 0 to 4.', '<b>full</b> is 1 when 4 values are inside, otherwise 0.', '<b>empty</b> is 1 when nothing is inside, otherwise 0.'],
    task: `<p>You start with the scoreboard from two lessons ago. It has two gaps: it has never heard of a reset, and it only looks at <code>dout</code>, and only when there’s a pop. Go through the rules one by one and ask: would my scoreboard notice if a chip broke this one?</p>`,
    hints: ['If <b>every</b> chip on the tray fails, suspect your scoreboard first. This one ignores <code>t.rst</code>, so its queue still holds old values after a reset. What should the queue look like then?', 'Before you update the queue, it says what the pins should show in this item. Compare <code>t.count</code>, <code>t.full</code> and <code>t.empty</code> with <code>expected.size()</code>, in every item without a reset.', '<code>dout</code> has a rule for every item, not only for pops. Compare it with <code>expected[0]</code> whenever the queue isn’t empty.'],
    done: `<p>A scoreboard that compares only the data would have shipped four of these seven bugs. Values came out right while <code>full</code>, <code>empty</code>, <code>count</code> or <code>dout</code> between pops told the reader something false.</p>
<p>The method that works on any chip: take the spec, and for <b>each sentence</b> write down which line of your checker would notice if it weren’t true. A sentence without a line is a hole.</p>
<p>One worry remains. You trusted the traffic here. How would you know that it really visited every corner? That’s chapter 7.</p>`,
  });

  FS.FREE.push({ id: 'fifo', title: 'FIFO', chip: 'FIFO', bench: 'fifo_uvm', files: ['fifo_seq', 'fifo_scoreboard', 'fifo_monitor', 'fifo_driver', 'fifo_test'].map(f => ({ name: f + '.sv', src: `${C}${f}.sv` })) });
}
