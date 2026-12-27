// Chapter 1: plain SystemVerilog, no UVM. Each lesson ends with the place where UVM uses the idea.
{
  const dir = 'lessons/1-systemverilog/', file = (name, src, edit) => ({ name, src: dir + src, ...(edit && { edit }) });
  const grab = (r, re) => r.log.map(l => ({ t: l.t, m: l.text.match(re) })).filter(x => x.m).map(x => ({ t: x.t, a: x.m.slice(1) })); // the lines that match, as {time, captured parts}
  const stopped = r => !r.error ? null : r.error.build ? `The code didn’t compile: ${r.error.msg}` : `The run stopped at ${r.error.t} ns: ${r.error.msg}`;
  const and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1);

  FS.lesson({
    id: 'handles', ch: 1, n: 1, title: 'One packet or many?', sub: 'Find out why a list of packets holds the same one three times', kind: 'code', bench: 'plain',
    files: [file('tb.sv', '1-handles.sv', true)],
    runs: [{ name: '3 packets', defines: { COUNT: '3' } }, { name: '5 packets', defines: { COUNT: '5' } }],
    quiz: { q: '<code>a</code> and <code>b</code> are handles of the same class. This code runs: <code>a = new; a.data = 1; b = a; b.data = 2;</code> What is <code>a.data</code> now?', a: ['1', '2', '0', 'Nothing: after <code>b = a</code>, <code>a</code> is null'], ok: 1 },
    intro: `<p>A <b>class</b> describes a kind of thing, here a packet with an <code>id</code> and some <code>data</code>. An <b>object</b> is one real packet, made with <code>new</code>.</p>
<p>The variable <code>p</code> isn’t the packet itself. It’s a <b>handle</b>: it points at a packet. Before the first <code>new</code> it points at nothing, which is written <code>null</code>.</p>
<p>A testbench often remembers what it sent, so it can check the answers later. This one sends 3 packets and puts each one in the list <code>sent</code>. At the end it prints the list.</p>`,
    predict: { q: 'What will the list show at the end?', a: ['Packets 1, 2 and 3', 'Packet 1, three times', 'Packet 3, three times', 'Packet 3 and two empty places'], ok: 2,
      why: `<code>new</code> runs once, so there is only one packet. <code>push_back(p)</code> copies the handle, not the packet. The list ends up with three handles to that one packet, and each turn of the loop wrote over its <code>id</code> and <code>data</code>.` },
    task: `<p>Change the code so that the list remembers every packet as it was sent. The name <code>\`COUNT</code> stands for a number that is set from outside: 3 in the first run and 5 in the second. It has to work for both.</p>`,
    hints: ['How many packets does this code make? Count how often <code>new</code> runs.', 'Each turn of the loop needs an object of its own. Move <code>p = new;</code> to a place where it runs once per packet, before the values are filled in.'],
    checks: rs => {
      const got = rs.map(r => grab(r, /^sent\[\d+\] is packet (-?\d+) with data (-?\d+)/).map(x => x.a.map(Number))), n = [3, 5];
      const say = i => { const ids = got[i].map(x => x[0]); return stopped(rs[i]) ?? (!ids.length ? 'The list was never printed, or it was empty.' : new Set(ids).size === 1 && ids.length > 1 ? `All ${ids.length} places in the list show packet ${ids[0]}. They are handles to the same object.` : `The list shows packets ${and(got[i].map(x => `${x[0]} (data ${x[1]})`))}. It should show 1 to ${n[i]}, with data 10 to ${n[i]}0.`); };
      return n.map((c, i) => [`The list remembers ${c} different packets`, !rs[i].error && got[i].length === c && got[i].every((x, k) => x[0] === k + 1 && x[1] === (k + 1) * 10), say(i)]);
    },
    wrong: [
      { why: 'copies the handle into a second variable', hit: 0, code: s => s.replace('packet p; ', 'packet q;\n  packet p; ').replace('sent.push_back(p);', 'q = p;\n      sent.push_back(q);') },
      { why: 'removes new', hit: 0, code: s => s.replace('    p = new;\n', '') },
      { why: 'sets the handle to null after storing it', hit: 0, code: s => s.replace('sent.push_back(p);', 'sent.push_back(p);\n      p = null;') },
      { why: 'makes the new packet after filling in the values', hit: 0, code: s => s.replace('sent.push_back(p);', 'p = new;\n      sent.push_back(p);') },
    ],
    done: `<p>A class variable is a handle. <code>new</code> makes an object, and <code>b = a</code> gives you a second handle to the same object. If you want a second object, call <code>new</code> again.</p>
<p>Using a handle that is <code>null</code> stops the simulation. An object goes away by itself when no handle points at it any more.</p>
<p><b>In UVM</b>, every item you send and every item a monitor sees is an object, and what travels between the parts is handles. A monitor that makes one item and reuses it fills the scoreboard’s list with the same item again and again.</p>
<p><b>At work</b>, suspect this when all entries of a list look like the last one. The habit: <code>new</code> goes inside the loop.</p>
<p><b>Break it on purpose:</b> add <code>p = null;</code> right before <code>p.id = i;</code> and read the message. You’ll meet it again.</p>`,
  });

  FS.lesson({
    id: 'virtual', ch: 1, n: 2, title: 'Whose version runs?', sub: 'Make a loop that has never heard of your class call your code', kind: 'code', bench: 'plain',
    files: [file('parts.sv', '2-parts.sv', true), file('tb.sv', '2-tb.sv')],
    runs: [{ name: 'Two parts' }, { name: 'With a scoreboard', defines: { SCOREBOARD: true } }],
    quiz: { q: 'The class <code>part</code> has a function <code>report()</code> that is not virtual. <code>driver</code> extends <code>part</code> and has a <code>report()</code> of its own. A handle of type <code>part</code> points at a driver object. Which one does <code>handle.report()</code> run?', a: ['The driver’s, because the object is a driver', 'The part’s, because the handle has type part', 'Both, the part’s first', 'Neither. A part handle can’t point at a driver'], ok: 1 },
    intro: `<p>The class <code>part</code> comes from a library. <code>driver</code> and <code>monitor</code> are yours. They <b>extend</b> <code>part</code>: they have everything it has, and each brings its own version of <code>report()</code>.</p>
<p>A driver is a kind of part, so a handle of type <code>part</code> may point at a driver. That lets the library keep all parts in one list. It doesn’t need to know your class names.</p>
<p>The loop in <code>tb.sv</code> goes through that list and calls <code>report()</code> on each one.</p>`,
    predict: { q: 'The list holds a driver and a monitor. What does the loop print?', a: ['The driver’s report, then the monitor’s', '“part: nothing to report”, twice', '“part: nothing to report”, then each one’s own report', 'It doesn’t compile, because the list is for parts only'], ok: 1,
      why: `For a normal function, the type of the <b>handle</b> decides which version runs. The list holds handles of type <code>part</code>, so <code>part</code>’s own version runs, whatever object is behind the handle.` },
    task: `<p>Change <code>parts.sv</code> so that the loop runs each object’s own <code>report()</code>. You can’t change the loop. The second run adds a scoreboard that your file has never heard of, and that has to work too.</p>`,
    hints: ['The object knows what it is. The call has to ask the object instead of the handle, and the place to say so is where <code>report()</code> is first declared.', 'There is a keyword that goes in front of <code>function</code>, in the class <code>part</code>. You’ll see it in front of most methods in UVM: <code>virtual</code>.'],
    checks: rs => {
      const want = ['driver: sent 12 items', 'monitor: saw 11 items', 'scoreboard: checked 10 items'], has = (r, w) => r.log.some(l => l.text === w), base = r => FS.lines(r, /^part:/).length;
      const say = (r, w) => stopped(r) ?? (base(r) ? `The loop still ran the version in part, ${base(r)} time${base(r) === 1 ? '' : 's'}.` : `The log should have the line “${w.find(x => !has(r, x))}”.`), ok = (r, w) => !r.error && !base(r) && w.every(x => has(r, x));
      return [
        ['The driver and the monitor give their own reports', ok(rs[0], want.slice(0, 2)), say(rs[0], want.slice(0, 2))],
        ['So does a class that was added later', ok(rs[1], want), say(rs[1], want)],
      ];
    },
    wrong: [
      { why: 'virtual only in the classes that extend part', hit: 0, code: s => s.replace(/(extends part;\n\s+)function/g, '$1virtual function') },
      { why: 'calls super.report() from the children', hit: 0, code: s => s.replace('$display("driver', 'super.report();\n      $display("driver').replace('$display("monitor', 'super.report();\n      $display("monitor') },
      { why: 'removes report() from part', build: true, code: s => s.replace(/    function void report\(\);\n\s+\$display\("part[^\n]*\n    endfunction\n/, '') },
      { why: 'empties the version in part', hit: 0, code: s => s.replace('$display("part: nothing to report");', '') },
    ],
    done: `<p>With <code>virtual</code>, the <b>object</b> decides which version runs. Without it, the type of the handle decides. You write <code>virtual</code> in the base class, and every version below it is virtual too. Most people repeat the word there, so the reader can see it.</p>
<p>Your version can still run the one it replaces: <code>super.report()</code> calls the version of the class above.</p>
<p><b>This is how UVM calls your code.</b> The library was finished years before you wrote your driver. It has a loop over all parts that calls <code>build_phase</code>, <code>run_phase</code> and so on. Those methods are virtual, so your versions run.</p>
<p><b>At work</b>, “my method never runs” is often a spelling mistake: <code>biuld_phase</code> is a new method that nobody calls, and no tool complains.</p>
<p><b>Break it on purpose:</b> rename <code>report</code> to <code>reprot</code> in the driver only, and run again.</p>`,
  });

  const wanted = [10, 50, 100, 20];
  FS.lesson({
    id: 'constraints', ch: 1, n: 3, title: 'Random, within reason', sub: 'Ask for random values with rules, and notice when the rules can’t be met', kind: 'code', bench: 'plain', random: true,
    files: [file('tb.sv', '3-constraints.sv', true)],
    runs: [{ name: 'Up to 64 bytes', defines: { MAX_LEN: '64' } }, { name: 'Up to 32 bytes', defines: { MAX_LEN: '32' } }],
    quiz: { q: 'The packet <code>p</code> has <code>len</code> 5, and a constraint that keeps <code>len</code> below 10. What is <code>p.len</code> after <code>void\'(p.randomize() with { len == 20; });</code>?', a: ['5', '20', 'A random value below 10', '0'], ok: 0 },
    intro: `<p>Fields marked <code>rand</code> get a new random value each time you call <code>p.randomize()</code>. A <b>constraint</b> is a rule those values have to follow. Here the chip takes packets of 1 to 64 bytes, so the class says so.</p>
<p>For one call you can add extra rules with <code>with { ... }</code>. This test uses that to ask for four lengths: 10, 50, 100 and 20. The address stays random.</p>
<p>100 breaks the rule in the class. Both rules can’t be true at once.</p>`,
    predict: { q: 'What goes out as the third packet?', a: ['A packet with len 100. The rule in the call wins', 'A packet with len 64, the closest legal value', 'The second packet again, with len 50', 'Nothing. The simulation stops with an error'], ok: 2,
      why: `When no values fit all the rules, <code>randomize()</code> changes nothing and returns 0. The packet still holds the values from last time. <code>void'(...)</code> throws the returned 0 away, so the test sends the old packet again and carries on. The simulator may print a message about it, but it doesn’t stop.` },
    task: `<p>Check what <code>randomize()</code> returns. When it fails, report it with <code>$error(...)</code> and don’t send anything. When it works, send the packet as before.</p><p>The second run is for a smaller chip, where 50 is too long as well.</p>`,
    hints: ['<code>randomize()</code> returns 1 when it worked and 0 when it didn’t. The code should do one of two things, depending on that.', 'Put the whole call, with its <code>with { ... }</code>, inside <code>if (!p.randomize() with { ... })</code>. The error goes there, and <code>send(p)</code> goes in the <code>else</code>.'],
    checks: rs => {
      const max = [64, 32], sent = rs.map(r => grab(r, /^sent: addr -?\w+, len (-?\d+)/).map(x => +x.a[0])), legal = max.map(m => wanted.filter(w => w <= m));
      const first = i => { const s = sent[i], big = s.find(x => x > max[i]), k = s.findIndex((x, j) => x !== wanted[j]); return stopped(rs[i]) ?? (big ? `A packet with len ${big} was sent, but this chip takes at most ${max[i]}. The limit in the class has to stay.` : !s.length ? 'No packet was sent at all.' : s.length === wanted.length && k > 0 && s[k] === s[k - 1] ? `The test asked for len ${wanted[k]} and sent len ${s[k]} again, the values from the time before.` : `Lengths that were sent: ${and(s)}. It should be ${and(legal[i])}.`); };
      const due = max.map(m => wanted.map((w, k) => [w, (k + 1) * 10]).filter(([w]) => w > m)), errs = rs.map(r => FS.runErrors(r).map(l => l.t)), quiet = due.map((d, i) => d.filter(([, t]) => !errs[i].includes(t))), noisy = errs.map((e, i) => e.filter(t => !due[i].some(([, d]) => d === t))), b = quiet.findIndex(q => q.length), z = noisy.findIndex(q => q.length), bad = rs.find(r => r.error);
      return [
        ['With a limit of 64, only the packets you asked for are sent', !rs[0].error && sent[0].join() === legal[0].join(), first(0)],
        ['With a limit of 32 as well', !rs[1].error && sent[1].join() === legal[1].join(), first(1)],
        ['Every failed randomize() is reported, and nothing else is', !bad && b < 0 && z < 0, bad ? stopped(bad) : b >= 0 ? `With a limit of ${max[b]}, randomize() failed at ${quiet[b][0][1]} ns for len ${quiet[b][0][0]}, and there was no $error.` : z >= 0 ? `With a limit of ${max[z]}, there was an $error at ${noisy[z][0]} ns, although randomize() worked.` : ''],
      ];
    },
    wrong: [
      { why: 'skips the packet but says nothing', hit: 2, code: s => s.replace("void'(p.randomize() with { len == wanted[i]; });\n      send(p);", 'if (p.randomize() with { len == wanted[i]; }) send(p);') },
      { why: 'reports the failure but sends anyway', hit: 0, code: s => s.replace("void'(p.randomize() with { len == wanted[i]; });", 'if (!p.randomize() with { len == wanted[i]; }) $error("failed");') },
      { why: 'loosens the rule in the class', hit: 0, code: s => s.replace('[1:`MAX_LEN]', '[1:200]') },
      { why: 'checks for the number 100', hit: 1, code: s => s.replace("void'(p.randomize() with { len == wanted[i]; });\n      send(p);", "void'(p.randomize() with { len == wanted[i]; });\n      if (wanted[i] == 100) $error(\"too long\"); else send(p);") },
      { why: 'has the test the wrong way round', hit: 2, code: s => s.replace("void'(p.randomize() with { len == wanted[i]; });\n      send(p);", 'if (p.randomize() with { len == wanted[i]; }) $error("failed"); else send(p);') },
    ],
    done: `<p><code>rand</code> says which fields get random values. Constraints say what is legal. <code>with</code> adds rules for one call. All rules have to hold together, and if they can’t, <code>randomize()</code> returns 0 and leaves the old values in place.</p>
<p><b>In UVM</b>, this is how a sequence fills in each item. You’ll see <code>if (!req.randomize() with { ... })</code> followed by an error message in every good sequence.</p>
<p><b>At work</b>, never throw the result away with <code>void'</code>. And don’t put the call inside <code>assert(...)</code>: when somebody turns assertions off, <code>randomize()</code> is no longer called at all.</p>
<p><b>Break it on purpose:</b> inside the loop, write <code>automatic int len = wanted[i];</code> and ask for <code>with { len == len; }</code>. Inside <code>with</code>, a name means the packet’s field first, so your rule now says that len equals itself. Any legal length will do.</p>`,
  });

  FS.lesson({
    id: 'interfaces', ch: 1, n: 4, title: 'A handle to the wires', sub: 'Connect an object to real wires, and see what happens when you forget', kind: 'code', bench: 'plain', realStart: true,
    files: [file('tb.sv', '4-interfaces.sv', true), file('bus.sv', '4-bus.sv')],
    runs: [{ name: 'From 10', defines: { FIRST: '10' } }, { name: 'From 40', defines: { FIRST: '40' } }],
    quiz: { q: 'A class has the field <code>virtual bus_if vif;</code>. The design has exactly one <code>bus_if</code>, and nobody ever assigns <code>vif</code>. What is <code>vif</code> when the test starts?', a: ['The one bus_if in the design', 'A new bus_if with all wires at x', 'null, and using it stops the simulation', 'The code doesn’t compile until it’s assigned'], ok: 2 },
    intro: `<p>An <b>interface</b> bundles the wires of a bus. Modules and interfaces are the hardware side: they exist from the start and are wired together in the code.</p>
<p>Your driver is an object. It’s made while the test runs, so it can’t have pins that are wired up beforehand. Instead it holds a <b>virtual interface</b>: a handle to a bundle of wires. Through <code>vif.data</code> it can read and move them.</p>
<p>Here are two chips, each with its own bus, and two drivers. Only the left driver was told which bus to use.</p>`,
    predict: { q: 'The left driver sends first, then the right one, three times each. What happens?', a: ['Both chips get their values. Only one bus is free, so the right driver gets that one', 'The left chip gets all its values, and the right chip gets nothing', 'The left chip gets one value, then the run stops', 'It doesn’t compile, because one driver isn’t connected'], ok: 2,
      why: `A virtual interface starts as <code>null</code>, like any other handle, and nobody looks for a free bus for you. The left driver’s first <code>send</code> works. Then the right driver uses <code>vif.clk</code>, there are no wires behind it, and the simulation stops. The compiler can’t warn you, because it doesn’t know what the handle will hold.` },
    task: `<p>Connect the right driver, so each chip gets the values from its own driver.</p>`,
    hints: ['Look at how the left driver was told about its bus. That happens after <code>new</code> and before the first <code>send</code>.', 'Assign <code>right_bus</code> to the <code>vif</code> field of <code>right_driver</code>. It’s an ordinary assignment with <code>=</code>.'],
    checks: rs => {
      const first = [10, 40], got = (r, who) => grab(r, new RegExp(`^${who} chip got (\\w+)`)).map(x => +x.a[0]), want = (i, plus) => [0, 1, 2].map(k => first[i] + plus + k);
      const ok = (who, plus) => rs.every((r, i) => !r.error && got(r, who).join() === want(i, plus).join()), say = (who, plus) => { const i = rs.findIndex((r, i) => r.error || got(r, who).join() !== want(i, plus).join()); if (i < 0) return ''; const g = got(rs[i], who); return stopped(rs[i]) ?? (g.length ? `The ${who} chip got ${and(g)}. It should get ${and(want(i, plus))}.` : `The ${who} chip got nothing.`); };
      return [['The right chip gets the values from the right driver', ok('right', 100), say('right', 100)], ['The left chip gets the values from the left driver, and no others', ok('left', 0), say('left', 0)]];
    },
    wrong: [
      { why: 'connects both drivers to the left bus', hit: 1, code: s => s.replace('left_driver.vif = left_bus;', 'left_driver.vif = left_bus;\n    right_driver.vif = left_bus;') },
      { why: 'connects the driver to the chip instead of the bus', build: true, code: s => s.replace('left_driver.vif = left_bus;', 'left_driver.vif = left_bus;\n    right_driver.vif = right;') },
      { why: 'uses the left driver for both', hit: 0, code: s => s.replace('left_driver.vif = left_bus;', 'left_driver.vif = left_bus;\n    right_driver = left_driver;') },
      { why: 'connects the driver after sending', hit: 0, code: s => s.replace('    repeat (2) @(posedge clk);', '    right_driver.vif = right_bus;\n    repeat (2) @(posedge clk);') },
    ],
    done: `<p>An interface is a bundle of real wires. A virtual interface is a handle to one. One driver class can serve any number of buses, because each object gets its own handle.</p>
<p>This <code>virtual</code> has nothing to do with virtual methods. It’s the same word for a different idea.</p>
<p><b>In UVM</b>, drivers and monitors reach the chip through a field called <code>vif</code>. They’re created deep inside the testbench, so you can’t assign it from outside as you did here. The module puts the handle into a shared table, <code>uvm_config_db</code>, and the driver looks it up. Chapter 5 is about that table.</p>
<p><b>At work</b>, a run that dies at the first line that touches <code>vif</code> nearly always means that nobody set it. Simulators word it differently: look for “null object”, “null pointer” or “bad handle”.</p>
<p><b>Break it on purpose:</b> remove the word <code>virtual</code> from the driver, and read what the compiler says.</p>`,
  });

  FS.lesson({
    id: 'fork', ch: 1, n: 5, title: 'Don’t wait forever', sub: 'Run two things at once and build a timeout from them', kind: 'code', bench: 'plain',
    files: [file('tb.sv', '5-fork.sv', true)],
    runs: [{ name: 'Answers after 30 ns', defines: { DELAY: '30' } }, { name: 'Dead chip', defines: { DELAY: '0' } }],
    quiz: { q: 'A <code>fork</code> starts two blocks. A takes 30 ns, B takes 100 ns. It ends with <code>join_any</code>, and there is no <code>disable</code> anywhere. What is B doing at 50 ns?', a: ['It was stopped at 30 ns, when A finished', 'It’s still running', 'It hasn’t started. It was waiting for A', 'It’s paused until the code after the fork is finished'], ok: 1 },
    intro: `<p>Waiting for a chip is risky: a broken one may never answer. So you wait for two things at once, the answer and a timer that runs out.</p>
<p><code>fork</code> starts several blocks side by side, here the two <code>begin ... end</code> blocks. The word at the end says how long to wait for them:</p>
<ul><li><code>join</code>: until all of them are finished</li><li><code>join_any</code>: until the first one is finished</li><li><code>join_none</code>: not at all</li></ul>
<p>This test uses <code>join</code>.</p>`,
    predict: { q: 'The chip answers at 30 ns. When does the test go on?', a: ['At 0 ns. The blocks run in the background', 'At 30 ns, when the answer arrives', 'At 100 ns, after a false timeout', 'Never'], ok: 2,
      why: `<code>join</code> waits for both blocks. The answer arrives at 30 ns, but the other block doesn’t know that and keeps counting to 100. With the dead chip it’s worse: the first block never finishes, so the test never goes on.` },
    task: `<p>Make the test go on as soon as one of the two is finished, and stop the other one. A chip that answers in time must not get a timeout message, not even later.</p>`,
    hints: ['Which of the three words waits for the first one? Then look at the log at 100 ns. Is the loser of the race still running?', 'End the fork with <code>join_any</code>. On the next line, <code>disable fork;</code> stops every block that this code started and that is still running.'],
    checks: rs => {
      const on = rs.map(r => grab(r, /the test goes on/)[0]?.t), late = rs.map(r => grab(r, /TIMEOUT/)[0]?.t), ans = grab(rs[0], /got the answer/)[0]?.t;
      return [
        ['With the answer at 30 ns, the test goes on at 30 ns', !rs[0].error && on[0] === 30 && ans === 30, stopped(rs[0]) ?? (on[0] === undefined ? 'The test never went on.' : on[0] !== 30 ? `The test went on at ${on[0]} ns.` : 'The answer was never printed. Its block was stopped before it could finish.')],
        ['A chip that answered in time gets no timeout', !rs[0].error && late[0] === undefined, stopped(rs[0]) ?? `The answer came at 30 ns, and at ${late[0]} ns there was a timeout message anyway. That block was still running.`],
        ['With a dead chip, the timeout comes at 100 ns and the test goes on', !rs[1].error && late[1] === 100 && on[1] === 100, stopped(rs[1]) ?? (late[1] === undefined ? 'There was no timeout message for the dead chip.' : late[1] !== 100 ? `The timeout came at ${late[1]} ns.` : on[1] === undefined ? 'The timeout came, but the test never went on. It’s still waiting for the answer.' : `The timeout came at 100 ns, but the test had gone on at ${on[1]} ns.`)],
      ];
    },
    wrong: [
      { why: 'join_any without stopping the other block', hit: 1, code: s => s.replace('    join\n', '    join_any\n') },
      { why: 'join_none, which waits for nothing', hit: 0, code: s => s.replace('    join\n', '    join_none\n    disable fork;\n') },
      { why: 'keeps join and adds disable fork', hit: 2, code: s => s.replace('    join\n', '    join\n    disable fork;\n') },
      { why: 'removes the timeout block', hit: 2, code: s => s.replace(/      begin\n        #100;[\s\S]*?      end\n/, '') },
    ],
    done: `<p><code>join_any</code> waits for the first block and leaves the others running. <code>disable fork</code> stops them. Together they make a timeout.</p>
<p>There’s one more trap: a loop has a single <code>i</code>, and all the blocks it starts share it.</p>
<div class="hint"><pre>for (int i = 0; i &lt; 3; i++)
  fork
    automatic int k = i;
    $display("i=%0d k=%0d", i, k);
  join_none
#1;</pre></div>
<p>The blocks only start when the main code waits, at <code>#1</code>. By then the loop is over, so every block sees <code>i=3</code>. <code>automatic int k = i;</code> gives each block a copy of its own, made on its turn of the loop.</p>
<p><b>In UVM</b>, the <code>run_phase</code> of all your parts runs side by side, as if started with <code>join_none</code>. When the test is over, UVM stops the ones that are still running, so a driver may loop forever.</p>
<p><b>At work</b>, know that <code>disable fork</code> stops <b>everything</b> the current process has started, also in earlier forks. People put the whole timeout inside its own <code>fork begin ... end join</code> to limit the damage.</p>
<p><b>Break it on purpose:</b> paste the loop above after the line that prints “the test goes on”, and run it. Then make <code>#100</code> shorter than the chip’s 30 ns.</p>`,
  });

  FS.lesson({
    id: 'param', ch: 1, n: 6, title: 'What’s in the box?', sub: 'Write one class that works for any type, and see where #( ) comes from', kind: 'code', bench: 'plain',
    files: [file('tb.sv', '6-param.sv', true)],
    runs: [{ name: '40-bit keys', defines: { KEY_BITS: '40' } }, { name: '128-bit keys', defines: { KEY_BITS: '128' } }],
    quiz: { q: 'The class <code>box #(type T = int)</code> has a <code>static int made</code> that <code>new</code> counts up. The test makes two <code>box #(int)</code> and one <code>box #(string)</code>. What is <code>box #(int)::made</code>?', a: ['3, because a static field exists once per class', '2, because each kind of box has its own count', '1, because the last one made starts again', 'It doesn’t compile, because a static field can’t be in a class with parameters'], ok: 1 },
    intro: `<p>The class <code>box</code> is a waiting line: <code>put</code> adds a value, <code>get</code> takes out the oldest one. It was written for temperatures, which are of type <code>int</code>.</p>
<p>Now the test also needs a waiting line for secret keys. A key is 40 bits wide, and the test uses a second <code>box</code> for them. An <code>int</code> has 32 bits.</p>`,
    predict: { q: 'The first key that goes in is <code>8000000001</code> in hex. What comes out?', a: ['<code>8000000001</code>. A box gives back what you put in', '<code>1</code>', '<code>xxxxxxxxxx</code>, because the type is wrong', 'Nothing. The code doesn’t compile'], ok: 1,
      why: `<code>put</code> takes an <code>int</code>, so the key is cut to its lowest 32 bits on the way in. The top digit is gone. SystemVerilog allows this. Many tools print a warning at most, and it gets lost among hundreds of others.` },
    task: `<p>Turn <code>box</code> into one class that works for any type. Give it a <b>type parameter</b>:</p><div class="hint"><pre>class box #(type T = int);</pre></div><p>Inside the class, <code>T</code> stands for the type of the values. Whoever uses the class picks the type: <code>box #(string)</code> is a box for strings. Then use it for the temperatures and the keys. The second run has keys of 128 bits.</p>`,
    hints: ['Two things have to change: the class itself, and the two lines that say what kind of box <code>temps</code> and <code>keys</code> are.', 'In the class, write <code>T</code> in the three places where a value’s type is <code>int</code>: the list, <code>put</code> and <code>get</code>. In the module, use <code>box #(int)</code> and <code>box #(key_t)</code>.'],
    checks: rs => {
      const go = rs.map(r => ({ in: grab(r, /^in: +temperature (\S+), key (\S+)/).map(x => x.a), out: grab(r, /^out: +temperature (\S+), key (\S+)/).map(x => x.a) })), miss = (g, k) => g.in.findIndex((x, i) => g.out[i]?.[k] !== x[k]);
      const say = k => { const i = go.findIndex((g, i) => rs[i].error || !g.in.length || miss(g, k) >= 0); if (i < 0) return ''; const g = go[i], m = miss(g, k); return stopped(rs[i]) ?? (m < 0 ? 'Nothing was put in a box.' : `${['Temperature', 'Key'][k]} ${g.in[m][k]} went in, and ${g.out[m]?.[k] ?? 'nothing'} came out.`); }, ok = k => rs.every((r, i) => !r.error && go[i].in.length === 3 && miss(go[i], k) < 0);
      return [['Every key comes out as it went in', ok(1), say(1)], ['Every temperature does too', ok(0), say(0)]];
    },
    wrong: [
      { why: 'forgets to say which type the key box holds', hit: 0, code: (s, sol) => sol.replace('box #(key_t) keys;', 'box keys;') },
      { why: 'adds T but the list still holds int', hit: 0, code: (s, sol) => sol.replace('T items[$];', 'int items[$];') },
      { why: 'makes every box a key box', hit: 1, code: s => s.replace('int items', 'key_t items').replace('put(int item)', 'put(key_t item)').replace('function int get', 'function key_t get') },
      { why: 'uses the type parameter without declaring it', build: true, code: s => s.replace('int items', 'T items') },
    ],
    done: `<p><code>class box #(type T = int)</code> is a pattern for classes. Each type you fill in gives you a separate class. If you write only <code>box</code>, you get the default, here <code>int</code>.</p>
<p>So <code>box #(int)</code> and <code>box #(string)</code> are different types. You can’t assign a handle of one to the other, and each has its own copy of any <code>static</code> field. (A <code>static</code> field belongs to the class, so all its objects share it.)</p>
<p><b>In UVM</b>, you’ll write <code>class alu_seq extends uvm_sequence #(alu_item);</code>. The library’s sequence works for any item type, and you say that yours sends <code>alu_item</code>. That’s where its field <code>req</code> gets its type.</p>
<p><b>At work</b>, when the compiler says that <code>a</code> isn’t a member of <code>uvm_sequence_item</code>, look for a missing <code>#(alu_item)</code>. Without it you get the default type, which has none of your fields.</p>
<p><b>Break it on purpose:</b> add <code>keys = temps;</code> after the two <code>new</code> lines and read the message.</p>`,
  });
}
