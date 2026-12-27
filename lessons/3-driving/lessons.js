// Chapter 3: Driving. The handshake and the tape-out have folders of their own.
FS.lesson({
  id: 'items', ch: 3, n: 1, sub: 'Decide what the chip gets to see, and find out what rand doesn’t do', title: 'Items and sequences', kind: 'code', bench: 'alu', defines: { TIMEOUT: '3us' }, random: true,
  files: [{ name: 'alu_seq.sv', src: 'lessons/3-driving/1-seq.sv', edit: true }],
  given: ['chips/alu/alu_item.sv', 'chips/alu/alu_types.sv', 'chips/alu/alu_test.sv', 'chips/alu/alu_env.sv', 'chips/alu/alu_scoreboard.sv', 'chips/alu/alu.sv'],
  intro: `<p>Now there’s a chip: a small calculator, the ALU. Two kinds of objects decide what it gets to do.</p>
<ul><li>An <b>item</b> is one command, as plain data. Here it has <code>op</code>, <code>a</code> and <code>b</code>.</li><li>A <b>sequence</b> is the plan. Its <code>body()</code> makes items and sends them, one after the other.</li></ul>
<p>For each item, <code>start_item</code> waits for your turn. Then you fill the item in, and <code>finish_item</code> hands it over and waits until it’s been played. The <b>sequencer</b> in the picture passes it on to the driver.</p>
<p>This sequence sends 20 additions. It sets <code>op</code>, but not <code>a</code> and <code>b</code>. In <code>alu_item.sv</code>, both are marked <code>rand</code>.</p>`,
  spec: ['<b>ADD</b> a + b', '<b>SUB</b> a − b', '<b>MUL</b> a × b', '<b>SHL</b> a shifted left by the low 3 bits of b', '<b>XOR</b> a ^ b'],
  predict: { q: 'Which additions does the chip get?', a: ['20 different ones, because a and b are rand', 'One random addition, 20 times', 'ADD 0, 0, 20 times', 'None, because the items aren’t complete'], ok: 2,
    why: `<code>rand</code> only marks a field that <i>may</i> be random. Nobody rolls the dice until you call <code>randomize()</code>. Until then, <code>a</code> and <code>b</code> keep the value they start with, which is 0. The scoreboard is content: 0 + 0 is 0, all 20 times. The run is green, and the chip has hardly been tested.` },
  task: `<ol><li>Give the 20 additions random values for <code>a</code> and <code>b</code>, each from 1 to 99.</li><li>After them, send 10 shifts (<code>SHL</code>) with any <code>a</code> and with <code>b</code> from 1 to 7. The chip only looks at the low 3 bits of <code>b</code>, so with these values it really shifts.</li></ol>
<p>You can roll the dice and set rules in one call. For example, an XOR with a large <code>a</code>:</p>
<div class="hint"><pre>if (!req.randomize() with { op == XOR; a > 200; })
  \`uvm_error("SEQ", "randomize failed")</pre></div>
<p><code>randomize()</code> returns 0 if no values can follow all the rules, so always check it. <code>req</code> is a handle for the current item that every sequence has built in.</p>`,
  hints: ['The dice roll belongs between <code>start_item</code> and <code>finish_item</code>. For a range, use <code>a inside {[1:99]}</code>.', 'With <code>op == ADD</code> among the rules, you don’t need the line <code>req.op = ADD</code> any more. For the shifts, copy the whole <code>repeat</code> loop, then change the number and the rules.'],
  checks: ([r]) => {
    const all = FS.sent(r), say = f => `${f.op} ${f.a}, ${f.b}`, unset = f => f.op === 'x' ? ' The x means that nobody gave op a value.' : '', n = all.length, adds = all.slice(0, 20), rest = all.slice(20), in99 = v => +v >= 1 && +v <= 99, badA = adds.findIndex(f => f.op !== 'ADD' || !in99(f.a) || !in99(f.b)), badS = rest.findIndex(f => f.op !== 'SHL' || +f.b < 1 || +f.b > 7), kinds = new Set(adds.map(say)).size, late = FS.has(r, /\[PH_TIMEOUT\]/), got = FS.seen(r).length;
    return [
      ['First come 20 additions, with a and b from 1 to 99', adds.length === 20 && badA < 0, badA >= 0 ? `Item ${badA + 1} was ${say(adds[badA])}.${adds[badA].a === '0' && adds[badA].b === '0' ? ' Zeros in both usually mean that randomize() wasn’t called before finish_item, or that it failed.' : ''}${unset(adds[badA])}` : `Only ${n} item${n === 1 ? '' : 's'} reached the driver.`],
      ['The additions are random', kinds >= 10, adds.length ? `Among ${adds.length} additions, only ${kinds} ${kinds === 1 ? 'was' : 'were'} different. Call randomize() for every item, inside the loop.` : 'No item reached the driver.'],
      ['Then come 10 shifts, with b from 1 to 7', rest.length === 10 && badS < 0, badS >= 0 ? `Item ${badS + 21} was ${say(rest[badS])}.${unset(rest[badS])}` : `After the first 20 items came ${rest.length} more.`],
      ['The chip answers all 30, and UVM reports no errors', got === 30 && !r.error && FS.runErrors(r).length === 0, late ? 'The test hung until its timeout stopped it. Does every start_item have its finish_item?' : FS.has(r, /randomize failed/) ? 'randomize failed: no values can follow all your rules at once.' : `The chip gave ${got} answers. The log says whether UVM complained.`],
    ];
  },
  wrong: [
    { why: 'randomizes after finish_item', hit: 0, code: s => s.replace('      finish_item(req);\n', '      finish_item(req);\n      if (!req.randomize() with { a inside {[1:99]}; b inside {[1:99]}; }) `uvm_error("SEQ", "no")\n') },
    { why: 'no rules for b in the shifts', hit: 2, code: (s, a) => a.replace(' b inside {[1:7]};', ' b > 7;') },
    { why: 'only the additions', hit: 2, code: (s, a) => a.replace('repeat (10)', 'repeat (0)') },
    { why: 'fixed values', hit: 1, code: (s, a) => a.replace('a inside {[1:99]}; b inside {[1:99]};', 'a == 5; b == 7;') },
    { why: 'rules that contradict each other', hit: 3, code: (s, a) => a.replace('b inside {[1:7]};', 'b < 1; b > 7;') },
    { why: 'forgets finish_item', hit: 3, code: (s, a) => a.replace(/      finish_item\(req\);\n(?![\s\S]*finish_item)/, '') },
  ],
  done: `<p>Four steps per item: <b>create</b>, <b>start_item</b>, <b>randomize</b>, <b>finish_item</b>. Items and sequences aren’t components, so they have no parent and no place in the tree. They’re plain objects, registered with <code>\`uvm_object_utils</code>. You make them during the run, use them and forget them.</p>
<p>Who starts the sequence? Open <code>alu_test.sv</code>. The test creates it and calls <code>seq.start(env.agent.sequencer)</code>. The test’s objection stays up until the sequence has finished and the last answers are out.</p>
<p><b>At work</b>, look for <code>randomize()</code> calls that nobody checks. If the rules contradict each other, the call fails, the item keeps its old values and the run carries on. You’ll also meet <code>\`uvm_do(req)</code>, a macro that does all four steps in one line.</p>
<p><b>Break it on purpose:</b> give the shifts the rules <code>b &lt; 1; b > 7;</code> and read the log. Then see which items were sent anyway. (An x means that nobody ever gave <code>op</code> a value.)</p>`,
});
FS.lesson({
  id: 'driver', ch: 3, n: 2, sub: 'Turn an item into wires, without losing half of the commands', title: 'The driver', kind: 'code', bench: 'alu', defines: { TIMEOUT: '1us' },
  files: [{ name: 'alu_driver.sv', src: 'lessons/3-driving/2-driver.sv', edit: true }, { name: 'alu_seq.sv', src: 'lessons/3-driving/2-seq.sv' }],
  given: ['chips/alu/alu_if.sv', 'chips/alu/alu.sv', 'chips/alu/alu_item.sv', 'chips/alu/alu_env.sv', 'chips/alu/alu_test.sv', 'chips/alu/top.sv'],
  intro: `<p>The chip knows nothing about items. It only has wires. The <b>driver</b> takes one item after another and plays it on them. It reaches the wires through <code>vif</code>, a virtual interface. (Where <code>vif</code> comes from is the subject of lesson 4 in this chapter.)</p>
<p>Handing over a command takes two sides, so there are two wires for it. The driver sets <code>valid</code>: “here’s a command”. The chip sets <code>ready</code>: “I can take one”.</p>
<p>This driver sets <code>valid</code> and the command, waits for one clock edge and moves on. The sequence sends 8 commands: MUL, ADD, MUL, ADD and so on.</p>`,
  spec: ['The chip takes a command on a rising clock edge where <b>valid</b> and <b>ready</b> are both 1.', 'After it takes a <b>MUL</b>, <b>ready</b> is 0 for the next 2 clock edges.', 'After any other command, it’s ready for the next edge.'],
  predict: { q: 'How many of the 8 commands does the chip take?', a: ['All 8', 'All 8, but some answers are wrong', 'Only some of them, and there’s no error', 'Only some of them, and the scoreboard reports an error'], ok: 2,
    why: `After the first MUL, the chip is busy for two edges. The driver puts the next two commands on the wires during that time, one edge each, and nobody takes them. The chip gets 4 of the 8. The scoreboard only judges answers that came out, and those 4 are right. So the run is green, and half of the commands are gone.` },
  task: `<p>Change <code>drive</code> so that every command stays on the wires until the chip has taken it. All 8 should arrive, once each.</p>
<p>Open the <b>Waves</b> tab first. Find an edge where <code>valid</code> is 1 and <code>ready</code> is 0. That’s a lost command.</p>
<p>You don’t need to touch <code>run_phase</code>. It fetches the items, and the next lesson looks at its two calls.</p>`,
  hints: ['One edge isn’t always enough. After each edge, the driver has to look at <code>vif.ready</code> and decide whether to wait for another one.', 'At least one edge is always needed, so the check belongs at the end of the loop. <code>do ... while</code> does that. Go on waiting as long as <code>vif.ready</code> was 0 at the edge.'],
  checks: ([r]) => {
    const got = FS.seen(r).map(f => +f.a), lost = [1, 2, 3, 4, 5, 6, 7, 8].filter(i => !got.includes(i)), twice = [...new Set(got.filter((x, i) => got.indexOf(x) !== i))], name = i => `${i % 2 ? 'MUL' : 'ADD'} ${i}, 10`, late = FS.has(r, /\[PH_TIMEOUT\]/);
    return [
      ['No command is lost', lost.length === 0, got.length ? `The chip never took ${lost.map(name).join('; ')}. ready was 0 at the edges where ${lost.length > 1 ? 'they were' : 'it was'} on the wires, or valid was already back to 0.` : 'The chip took no command at all. valid has to be 1 at a clock edge.'],
      ['No command is taken twice', twice.length === 0 && got.length > 0, got.length ? `The chip took ${name(twice[0] ?? 1)} ${got.filter(x => x === twice[0]).length} times. It takes a command at every edge where valid and ready are both 1, so valid has to go away after the first one.` : 'The chip took no command at all.'],
      ['The test finishes without errors', !r.error && FS.runErrors(r).length === 0, late ? 'The test hung until its timeout stopped it. The driver is waiting for something that never comes.' : 'Open the log to see what UVM complained about.'],
    ];
  },
  wrong: [
    { why: 'looks at ready before the edge, then waits for one', hit: 0, code: s => s.replace('@(posedge vif.clk);   // one clock edge', 'wait (vif.ready);\n    @(posedge vif.clk);') },
    { why: 'waits three edges every time', hit: 1, code: s => s.replace('@(posedge vif.clk);   // one clock edge', 'repeat (3) @(posedge vif.clk);') },
    { why: 'checks at the start of the loop', hit: 0, code: s => s.replace('@(posedge vif.clk);   // one clock edge', 'while (!vif.ready) @(posedge vif.clk);') },
    { why: 'waits while ready is 1', hit: 0, code: (s, a) => a.replace('(!vif.ready)', '(vif.ready)') },
  ],
  done: `<p>The rest of the testbench thinks in items. Only the driver knows how they look on the wires. If the wires change one day, you change the driver, and every sequence keeps working.</p>
<p>Why does the check come after the edge? At that moment <code>vif.ready</code> still has the value from before the edge, because the chip changes its outputs a tiny step later. So the driver sees exactly what the chip saw. Many real benches make this timing explicit with a clocking block in the interface.</p>
<p><b>At work</b>, valid and ready are everywhere, for example in the AXI bus. Count what you sent and what the chip took, and report an error if the numbers differ. A driver that loses commands is easy to miss otherwise.</p>
<p><b>Break it on purpose:</b> replace your loop with <code>repeat (3) @(posedge vif.clk);</code>. No command is lost, but look at how often the chip takes each ADD.</p>`,
});
FS.lesson({
  id: 'broken-null-vif', ch: 3, n: 4, broken: true, sub: 'The driver has no wires. Read the message, then find out who put them where', title: 'Broken bench: no wires', kind: 'code', bench: 'alu', defines: { TIMEOUT: '1us' }, detail: ['config'],
  files: [{ name: 'top.sv', src: 'lessons/3-driving/4-top.sv', edit: true }, { name: 'alu_driver.sv', src: 'chips/alu/alu_driver.sv', edit: true }, { name: 'alu_monitor.sv', src: 'chips/alu/alu_monitor.sv', edit: true }, { name: 'alu_seq.sv', src: 'lessons/3-3-handshake/alu_seq.sv' }],
  given: ['chips/alu/alu_if.sv', 'chips/alu/alu_env.sv', 'chips/alu/alu_test.sv'],
  intro: `<p>The wires live in the module <code>top</code>. The driver and the monitor are objects that UVM creates later. So how do they get their <code>vif</code>? Through a notice board that the whole testbench shares, the <code>uvm_config_db</code>.</p>
<p><code>top</code> puts up a note with <code>set</code>. The driver and the monitor look for it with <code>get</code>. A note is only found if three things match:</p>
<ul><li>the <b>type</b>, in <code>#(...)</code></li><li>the <b>path</b> of who it’s for. <code>"*"</code> means everyone.</li><li>the <b>name</b>, a piece of text</li></ul>
<p>Yesterday this bench worked. Then somebody tidied up, and now they don’t match any more.</p>`,
  predict: { q: 'What happens now?', a: ['It doesn’t compile', 'UVM stops at time 0 with a message', 'The test runs, but the chip gets no commands', 'It works, because there’s only one interface to find'], ok: 1,
    why: `The compiler never compares what <code>set</code> and <code>get</code> are asked for. That happens during the run. <code>get</code> finds nothing, returns 0, and <code>vif</code> stays <code>null</code>: it points to no wires. This driver checks the answer and stops the test with <code>\`uvm_fatal</code>.` },
  task: `<p>Open the log and read the message from left to right: how bad (<code>UVM_FATAL</code>), file and line, the time (<code>0</code>, because building takes no time), the full path of <b>who</b> says it, and an id.</p>
<p>So you know who found nothing, but not why. Step through the replay. It shows every note that was put up and every one that was looked for. Compare them, then fix the bench so that all 8 commands reach the chip.</p>`,
  hints: ['Which of the three doesn’t match: the type, the path or the name? Put the <code>set</code> in <code>top.sv</code> next to the <code>get</code> in <code>alu_driver.sv</code>.', 'The note is up under one name, and the driver and the monitor ask for another. Changing one line in <code>top.sv</code> helps both of them.'],
  checks: ([r]) => {
    const cfg = r.trace.filter(e => e.k === 'config' && e.a[2] !== 'is_active').map(e => e.a), put = cfg.filter(a => a[0] === 'set').map(a => `“${a[2]}” for “${a[1]}”`), miss = cfg.find(a => a[0] === 'miss'), hit = p => cfg.some(a => a[0] === 'hit' && a[1].endsWith(p)), seen = FS.seen(r).map(f => +f.a), ok = seen.join() === '1,2,3,4,5,6,7,8';
    const nothing = miss ? `The ${miss[1].split('.').at(-1)} (${miss[1]}) looked for “${miss[2]}” and found nothing. ${put.length ? `On the board: ${put.join(' and ')}. If name and path match, compare the types.` : 'The board was empty. A set below run_test comes too late.'}` : '';
    return [
      ['The driver and the monitor find the interface', hit('.driver') && hit('.monitor'), nothing || (cfg.some(a => a[0] === 'hit') ? 'Only one of them found it. Both need a get.' : 'Nobody looked for it.')],
      ['The chip gets all 8 commands, once each', ok, r.error ? `The simulator stopped: ${r.error.msg} Without the check on get, a missing interface only shows up when somebody uses it.` : seen.length ? `The chip got: ${seen.join(', ')}.` : 'The run stopped before the chip got anything.'],
      ['UVM reports no errors', !r.error && FS.runErrors(r).length === 0, FS.runErrors(r).length ? `The log says: ${FS.reports(r).find(m => m.sev === 'UVM_FATAL' || m.sev === 'UVM_ERROR')?.msg ?? 'see the first red line'}.` : 'The simulator stopped the run. See the message above the editor.'],
    ];
  },
  wrong: [
    { why: 'fixes the driver but not the monitor', hit: 0, edits: s => ({ 'alu_driver.sv': s['alu_driver.sv'].replace('"vif", vif', '"alu_vif", vif') }) },
    { why: 'deletes the check in the driver and the monitor', hit: 1, edits: s => Object.fromEntries(['alu_driver.sv', 'alu_monitor.sv'].map(f => [f, s[f].replace('if (!uvm_config_db', 'void\'(uvm_config_db').replace('vif))\n', 'vif));\n').replace(/ *`uvm_fatal.*\n/, '')])) },
    { why: 'right name, but a path that only reaches the agent', hit: 0, edits: (s, a) => ({ 'top.sv': a['top.sv'].replace('"*"', '"uvm_test_top.env.agent"') }) },
    { why: 'right name, but set comes after run_test', hit: 0, edits: (s, a) => ({ 'top.sv': a['top.sv'].replace(/( *uvm_config_db.*\n)( *run_test.*\n)/, '$2$1') }) },
  ],
  done: `<p>Type, path and name have to match. The compiler checks none of the three for you, so every <code>get</code> needs its <code>if</code> and its <code>\`uvm_fatal</code>.</p>
<p>Without that check, the run goes on until somebody uses <code>vif</code>. Then the simulator itself stops with a null pointer or null object error, which doesn’t mention the <code>config_db</code>.</p>
<p><b>At work</b>, check in this order: does the name match, letter by letter? Does the path in <code>set</code> cover the path in the message? Is the type the same? Does <code>set</code> come before <code>run_test</code>? If you still can’t see it, add <code>+UVM_CONFIG_DB_TRACE</code> to the simulator’s command line. The log then shows every <code>set</code> and <code>get</code>, with the ids <code>CFGDB/SET</code> and <code>CFGDB/GET</code>. (That works on a real simulator, not here. The replay shows you the same thing.)</p>
<p><b>Break it on purpose:</b> move the <code>set</code> line below <code>run_test</code>. Everything matches, and still nobody finds the note.</p>`,
});
