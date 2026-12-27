// Chapter 2: Hello, UVM. No chip yet, only the library itself.
FS.lesson({
  id: 'first-test', ch: 2, n: 1, sub: 'Get UVM to find your class, then print a message only curious people see', title: 'The smallest test', kind: 'code', bench: 'hello',
  files: [{ name: 'hello_test.sv', src: 'lessons/2-hello/1-first-test.sv', edit: true }], given: ['chips/hello/hello_pkg.sv', 'chips/hello/top.sv'],
  runs: [{ name: 'Normal run' }, { name: 'With +UVM_VERBOSITY=UVM_HIGH', plus: { UVM_VERBOSITY: 'UVM_HIGH' } }],
  intro: `<p>A UVM test is a class. The simulator starts it with <code>run_test("hello_test")</code>. That’s only a name in quotes, so UVM has to find the class that belongs to it.</p>
<p>This test prints one message with <code>\`uvm_info</code>, which takes three things: an <b>id</b> to search for, the text, and a <b>verbosity</b>, which says how detailed the message is. Detailed ones can be hidden.</p>
<p>The code compiles. But one line is missing.</p>`,
  predict: { q: 'What will the log say?', a: ['My first UVM test is running', 'Nothing at all', 'That UVM can’t find hello_test'], ok: 2,
    why: `The compiler knows the class, but a running program can’t look up a class by its name. So UVM keeps its own list of names and classes, called the <b>factory</b>. This class was never added to it. UVM stops with <code>UVM_FATAL</code>, the message type for “I can’t go on”.` },
  task: `<ol><li>Add the class to the factory. The first line inside it should be <code>\`uvm_component_utils(hello_test)</code>, without a semicolon. That’s a macro: the compiler replaces it with the code that does the job. (A test is one kind of component. The next lesson explains the word.)</li>
<li>Below the first message, add a second one with the id <code>DETAIL</code>. Choose its verbosity so that it’s hidden in a normal run and shows up when you ask for more.</li></ol>
<p>From important to chatty, the levels are <code>UVM_NONE</code>, <code>UVM_LOW</code>, <code>UVM_MEDIUM</code>, <code>UVM_HIGH</code>, <code>UVM_FULL</code> and <code>UVM_DEBUG</code>. A normal run shows everything up to <code>UVM_MEDIUM</code>.</p>
<p>You get two runs: a normal one, and one with <code>+UVM_VERBOSITY=UVM_HIGH</code> on the simulator’s command line. Switch between them below the picture.</p>`,
  hints: ['The second run shows everything up to <code>UVM_HIGH</code>. Which level is above <code>UVM_MEDIUM</code>, but not above <code>UVM_HIGH</code>?', 'Copy the <code>`uvm_info</code> line. Change the id to <code>"DETAIL"</code>, the text to what you like, and the last part to <code>UVM_HIGH</code>.'],
  checks: ([a, b]) => {
    const n = (r, id) => FS.reports(r, id).length, lost = FS.has(a, /\[INVTST\]/), da = n(a, 'DETAIL'), db = n(b, 'DETAIL');
    return [
      ['UVM finds the test and it says hello', n(a, 'HELLO') > 0 && n(b, 'HELLO') > 0, lost ? 'UVM still can’t find hello_test, so the class isn’t in the factory. The macro has to be inside the class, with the name of the class in brackets.' : 'The test ran, but there is no message with the id HELLO. Put the first message back.'],
      ['DETAIL shows up with +UVM_VERBOSITY=UVM_HIGH', db > 0, lost ? 'The test never ran, so it couldn’t print anything.' : 'There is no message with the id DETAIL, not even with UVM_HIGH. Either it’s missing, its id is spelled differently, or its level is above UVM_HIGH.'],
      ['DETAIL is hidden in a normal run', db > 0 && da === 0, da ? 'The normal run prints DETAIL too. It shows everything up to UVM_MEDIUM, so your message needs a level above that.' : 'First get DETAIL to show up in the second run.'],
      ['UVM reports no errors', ![a, b].some(r => r.error || FS.runErrors(r).length), 'Open the log to see what UVM complained about.'],
    ];
  },
  wrong: [
    { why: 'adds the message but not the macro', hit: 0, code: s => s.replace('UVM_LOW)\n', 'UVM_LOW)\n    `uvm_info("DETAIL", "more", UVM_HIGH)\n') },
    { why: 'DETAIL at UVM_LOW', hit: 2, code: (s, a) => a.replace('UVM_HIGH)', 'UVM_LOW)') },
    { why: 'DETAIL at UVM_FULL', hit: 1, code: (s, a) => a.replace('UVM_HIGH)', 'UVM_FULL)') },
    { why: 'the macro only', hit: 1, code: s => s.replace('// one line is missing here', '`uvm_component_utils(hello_test)') },
    { why: 'a macro with the wrong name in it', build: true, code: s => s.replace('// one line is missing here', '`uvm_component_utils(hello)') },
  ],
  done: `<p>A test is a class that extends <code>uvm_test</code>, is in the factory, and gets started by name. Every message carries an id and a level, so you can search the log and turn the detail up or down without touching the code.</p>
<p>Read a log line from left to right: how serious, which file and line, when, who, <code>[id]</code>, text.</p>
<p><b>At work</b>, look for <code>[INVTST] Requested test from ... not found</code>. The warning above it, <code>[BDTYP]</code>, says why: the name isn’t registered with the factory. The name is misspelled, the macro is missing, or the file with the class was never compiled. The name can also come from the command line, as in <code>+UVM_TESTNAME=hello_test</code>. So one compiled testbench can run hundreds of different tests.</p>
<p><b>Break it on purpose:</b> give the second message the level <code>UVM_DEBUG</code>. Now even the second run doesn’t show it.</p>
<p>The replay also talks about phases and objections. They come in lesson 3 of this chapter.</p>`,
});
FS.lesson({
  id: 'tree', ch: 2, n: 2, sub: 'Build a testbench part by part, and find the two that aren’t where they belong', title: 'The tree', kind: 'code', bench: 'hello', detail: ['build'],
  files: [{ name: 'hello_env.sv', src: 'lessons/2-hello/2-env.sv', edit: true }, { name: 'hello_parts.sv', src: 'lessons/2-hello/2-parts.sv' }, { name: 'hello_test.sv', src: 'lessons/2-hello/2-test.sv' }], compile: ['lessons/2-hello/tree/hello_pkg.sv', 'chips/hello/top.sv'], given: ['lessons/2-hello/tree/hello_pkg.sv', 'chips/hello/top.sv'],
  intro: `<p>A testbench is made of parts, called <b>components</b>. Each one sits inside another: the driver in an agent, the agent in the environment, the environment in the test. That makes a tree.</p>
<p>Every component has a <code>build_phase</code>. UVM calls it, from the top of the tree down, and there the component creates its children:</p>
<p><code>agent = hello_agent::type_id::create("agent", this);</code></p>
<p>That asks the factory for a new agent. <code>"agent"</code> is its name, and <code>this</code> is its <b>parent</b>: the component it sits in.</p>
<p>This environment declares a scoreboard, the part that checks the answers. But it never creates one.</p>`,
  predict: { q: 'What does UVM do about the missing scoreboard?', a: ['It stops with an error', 'It prints a warning at the end', 'It creates one, because it’s declared', 'It says nothing, and the run looks fine'], ok: 3,
    why: `<code>hello_scoreboard scoreboard;</code> only makes a handle, a variable that can point to a scoreboard. Until you create one, it points to nothing (<code>null</code>). UVM only knows about components that were created, so it can’t miss this one. In a real testbench that means nobody checks the answers, and every run looks fine.` },
  task: `<p>Press Play and watch the tree grow. Two things are wrong:</p><ol><li>The scoreboard is missing. Create it in the environment, with the name <code>"scoreboard"</code>.</li><li>The monitor sits outside the test. It belongs in the agent, next to the driver.</li></ol>`,
  hints: ['Compare the line that creates the driver with the line that creates the monitor. Who is the parent of each?', 'For the scoreboard, copy the line that creates the agent, and change the variable, the class and the name. The parent is <code>this</code> for both, because the code that runs belongs to the component that should hold them.'],
  checks: ([r]) => {
    const c = FS.comps(r), T = 'uvm_test_top.env', at = t => [...c].filter(([, v]) => v.type === t).map(([p]) => p), place = (t, want) => { const p = at(t); return [p.length === 1 && p[0] === want, p]; };
    const [sOk, s] = place('hello_scoreboard', T + '.scoreboard'), [mOk, m] = place('hello_monitor', T + '.agent.monitor'), rest = c.has(T + '.agent.driver') && c.has(T);
    const where = p => p.includes('.') ? `at ${p}` : `at ${p}, outside the test`;
    return [
      ['The scoreboard is in the environment', sOk, s.length > 1 ? `There are ${s.length} scoreboards: ${s.join(' and ')}.` : s.length ? `There is a scoreboard ${where(s[0])}. It should be at ${T}.scoreboard. The path comes from the parent and the name.` : 'No scoreboard was created. Declaring the variable doesn’t create anything.'],
      ['The monitor is in the agent', mOk, m.length > 1 ? `There are ${m.length} monitors: ${m.join(' and ')}.` : m.length ? `The monitor is ${where(m[0])}. It should be at ${T}.agent.monitor.${m[0] === 'monitor' ? ' With null as its parent, a component goes to the very top of the tree.' : ''}` : 'No monitor was created.'],
      ['Everything else is still there, and UVM reports no errors', rest && !r.error && FS.runErrors(r).length === 0, FS.has(r, /\[CLDEXT\]/) ? 'Two components have the same parent and the same name. UVM doesn’t allow that, because they would have the same path.' : rest ? 'Open the log to see what UVM complained about.' : 'The driver, the agent or the environment is gone.'],
    ];
  },
  wrong: [
    { why: 'only the scoreboard', hit: 1, code: s => s.replace('"agent", this);\n', '"agent", this);\n    scoreboard = hello_scoreboard::type_id::create("scoreboard", this);\n') },
    { why: 'scoreboard with null as its parent', hit: 0, code: (s, a) => a.replace('"scoreboard", this', '"scoreboard", null') },
    { why: 'scoreboard with another name', hit: 0, code: (s, a) => a.replace('"scoreboard"', '"sb"') },
    { why: 'the monitor gets the driver’s name', hit: 2, code: (s, a) => a.replace('"monitor"', '"driver"') },
  ],
  done: `<p>Look at the names in the log. <code>uvm_test_top.env.agent.monitor</code> is the monitor’s full path: every parent’s name from the top down, then its own. UVM always calls the test itself <code>uvm_test_top</code>.</p>
<p>The path is how you talk about a component from the outside. Later you’ll give settings to everything under <code>uvm_test_top.env.agent</code>. A monitor with the wrong parent would never get them.</p>
<p><b>At work</b>, call <code>uvm_top.print_topology()</code> in the test’s <code>end_of_elaboration_phase</code>, which runs when the tree is finished. It prints the whole tree. Do it once for every new testbench, and check that the scoreboard is really there.</p>
<p><b>Break it on purpose:</b> give the monitor the name <code>"driver"</code> and read what UVM says about two children with one name.</p>`,
});
FS.lesson({
  id: 'phases', ch: 2, n: 3, sub: 'Why did my test end at time 0?', title: 'Phases and objections', kind: 'code', bench: 'hello',
  files: [{ name: 'hello_test.sv', src: 'lessons/2-hello/3-phases.sv', edit: true }], given: ['chips/hello/hello_pkg.sv', 'chips/hello/top.sv'],
  intro: `<p>UVM takes every test through the same steps, called <b>phases</b>. You fill in the ones you need. Four you’ll meet all the time:</p>
<ul><li><code>build_phase</code>: create the parts.</li><li><code>connect_phase</code>: connect them.</li><li><code>run_phase</code>: do the work. It’s a task, so it can wait. In the other three, no time passes.</li><li><code>report_phase</code>: sum up.</li></ul>
<p>This test sends 5 greetings in its <code>run_phase</code>. Before each one it waits 10 ns. The <code>report_phase</code> says how many were sent.</p>`,
  predict: { q: 'How many greetings does it send?', a: ['All 5, and it ends at 50 ns', '1, and it ends at 10 ns', 'None, and it ends at time 0', 'All 5, but then it never ends'], ok: 2,
    why: `Many components can be busy in the run phase, and UVM can’t tell when they’re finished. So it asks: does anyone object to stopping now? Nobody did. UVM ended the run phase at time 0 and stopped every <code>run_phase</code> that was still waiting, even in the middle of a loop. Then the report phase counted 0 greetings.` },
  task: `<p>Tell UVM to wait for your work. An <b>objection</b> is like a raised hand that says “don’t stop yet”. Raise one before the work starts, and drop it when the work is done. The run phase ends when the last hand goes down.</p><p>All 5 greetings should arrive, and the test should end at 50 ns.</p>`,
  hints: ['UVM gives your task a <code>phase</code>, and that’s where you object. When does the hand have to be up? Before the first moment that takes time.', 'Call <code>phase.raise_objection(this);</code> above the loop and <code>phase.drop_objection(this);</code> below it. <code>this</code> says who objects.'],
  checks: ([r]) => {
    const g = FS.reports(r, 'GREET'), n = g.length, ob = r.trace.filter(e => e.k === 'objection'), up = ob.some(e => e.a[0] === 'raise'), late = FS.has(r, /\[PH_TIMEOUT\]/);
    return [
      ['All 5 greetings are sent', n === 5, up ? `${n ? `Only ${n} of 5 came through` : 'None came through'}. The last objection was dropped at ${ob.filter(e => e.a[0] === 'drop').at(-1)?.t ?? 0} ns, before the work was done.` : n ? `Only ${n} of 5 came through.` : 'The run phase ended at time 0, before the first greeting. No objection was raised up to then.'],
      ['The test ends when the work is done, at 50 ns', !late && r.time === 50, late ? 'An objection was raised and never dropped, so the test hung until its timeout stopped it at 1,000 ns.' : `The test ended at ${r.time} ns.`],
      ['UVM reports no errors', !r.error && FS.runErrors(r).length === 0, late ? 'PH_TIMEOUT means: somebody still objects, long after the test should have ended.' : FS.has(r, /OBJTN_ZERO/) ? 'An objection was dropped more often than it was raised.' : 'Open the log to see what UVM complained about.'],
    ];
  },
  wrong: [
    { why: 'raises after the first wait', hit: 0, code: (s, a) => a.replace('    phase.raise_objection(this);\n', '').replace('#10;', '#10;\n      if (i == 1) phase.raise_objection(this);') },
    { why: 'never drops', hit: 1, code: (s, a) => a.replace('    phase.drop_objection(this);\n', '') },
    { why: 'raises and drops before the loop', hit: 0, code: (s, a) => a.replace('    phase.drop_objection(this);\n', '').replace('raise_objection(this);', 'raise_objection(this);\n    phase.drop_objection(this);') },
    { why: 'drops in every round', hit: 0, code: (s, a) => a.replace('    phase.drop_objection(this);\n', '').replace('UVM_LOW)\n    end', 'UVM_LOW)\n      phase.drop_objection(this);\n    end') },
    { why: 'waits less instead', hit: 0, code: s => s.replace('#10;', '#1;') },
  ],
  done: `<p>The run phase lasts as long as somebody objects. UVM counts the raised hands, and at zero it stops everyone who is still running and moves on.</p>
<p>Usually only the test objects, around the traffic it starts. The driver and the monitor loop forever, and it’s fine that they get stopped.</p>
<p><b>At work</b>, “my test ends at time 0 and there’s no error” nearly always means that nobody raised an objection in time. If a test never ends, somebody forgot to drop one. Add <code>+UVM_OBJECTION_TRACE</code> to the simulator’s command line, and the log shows every raise and drop with its name. (That one works on a real simulator, not here. The replay shows you the same thing.)</p>
<p><b>Break it on purpose:</b> delete the drop and see how the timeout ends the test.</p>`,
});
FS.lesson({
  id: 'broken-hello', ch: 2, n: 4, broken: true, sub: 'A bench that worked for months. Now half its work is gone, and nothing is red', title: 'Broken bench: the lost reads', kind: 'code', bench: 'hello',
  files: [{ name: 'hello_reader.sv', src: 'lessons/2-hello/4-reader.sv', edit: true }, { name: 'hello_writer.sv', src: 'lessons/2-hello/4-writer.sv' }, { name: 'hello_test.sv', src: 'lessons/2-hello/4-test.sv' }], compile: ['lessons/2-hello/lost-reads/hello_pkg.sv', 'chips/hello/top.sv'], given: ['lessons/2-hello/lost-reads/hello_pkg.sv', 'chips/hello/top.sv'],
  intro: `<p>Two components work side by side in this bench:</p>
<ul><li>The <b>writer</b> writes 3 values.</li><li>The <b>reader</b> waits 20 ns, because the chip is still in reset. Then it reads 5 values.</li></ul>
<p>(There’s no real chip here, only the timing.) Each one raises an objection and drops it when it’s done.</p>
<p>The bench worked for months. Yesterday somebody made the writer faster: it used to need 100 ns, now it needs 15. The reader wasn’t touched.</p>`,
  predict: { q: 'How many of the 5 reads still happen?', a: ['All 5, because the reader has its own objection', '1 or 2, as many as fit', 'None, and UVM reports an error', 'None, and there’s no error'], ok: 3,
    why: `The run stops at 15 ns with no error at all. The only trace is one quiet line in the log: “0 of 5 reads done”. You know the rule that ends the run phase. Now find out why the reader’s objection didn’t help.` },
  task: `<p>Get all 5 reads back. The reader still has to wait 20 ns before it starts, and the faster writer is fine as it is.</p><p>Step through the replay and count who objects at 15 ns.</p>`,
  hints: ['An objection only counts from the moment the line runs. At what time does the reader get to its <code>raise_objection</code>?', 'The writer drops the only objection at 15 ns. The reader is still in its <code>#20</code>. Its hand has to be up before that wait begins.'],
  checks: ([r]) => {
    const rd = FS.reports(r, 'READ'), n = rd.length, wr = FS.reports(r, 'WRITE').length, t = rd[0]?.t, up = r.trace.find(e => e.k === 'objection' && e.a[0] === 'raise' && /reader/.test(e.a[1])), late = FS.has(r, /\[PH_TIMEOUT\]/), end = r.trace.find(e => e.k === 'run_end')?.t;
    return [
      ['All 5 reads happen', n === 5, `${n ? `Only ${n} of 5 reads happened` : 'No read happened'}. The run phase ended at ${end ?? r.time} ns, and ${up ? `the reader’s first objection went up at ${up.t} ns but didn’t last until its work was done` : 'the reader hadn’t raised an objection by then'}.`],
      ['The reader waits until the chip is out of reset', n > 0 && t >= 30, n ? `The first read is done at ${t} ns, so it began while the chip was in reset. Each read takes 10 ns, and reset ends at 20 ns.` : 'There was no read to look at.'],
      ['The writer still works, and UVM reports no errors', wr === 3 && !r.error && FS.runErrors(r).length === 0, late ? 'Somebody never dropped an objection, so the timeout stopped the test at 1,000 ns.' : FS.has(r, /OBJTN_ZERO/) ? 'An objection was dropped more often than it was raised.' : 'Open the log to see what UVM complained about.'],
    ];
  },
  wrong: [
    { why: 'deletes the wait', hit: 1, code: s => s.replace(/    #20;.*\n/, '') },
    { why: 'raises twice, drops once', hit: 2, code: (s, a) => a.replace('    repeat (5)', '    phase.raise_objection(this);\n    repeat (5)') },
    { why: 'a shorter wait that still comes first', hit: 0, code: s => s.replace('#20; ', '#18; ') },
    { why: 'deletes the objection', hit: 0, code: s => s.replace(/ *phase\.(raise|drop)_objection\(this\);\n/g, '') },
  ],
  done: `<p>Raise first, then wait. The reader’s objection was in the code all along, but 5 ns after the end of the test. For months the slow writer had kept the run alive long enough by accident.</p>
<p><b>At work</b>, the classic version is a <code>run_phase</code> that begins with a wait for reset and raises its objection afterwards. Search for a wait or a <code>#</code> above a <code>raise_objection</code>. If a run gets shorter after a change that has nothing to do with it, look there too.</p>
<p>Nobody reads a quiet line like “0 of 5 reads done”. Have each component compare what it did with what it planned in its <code>check_phase</code>, which comes after the run phase, and call <code>\`uvm_error</code> if they differ. An unfinished test then turns red by itself.</p>
<p><b>Break it on purpose:</b> move the drop above the loop and see how many reads survive.</p>`,
});
