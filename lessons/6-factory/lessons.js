{
  const F = 'lessons/6-factory/', alu = l => l.map(f => `chips/alu/${f}.sv`);
  const got = r => r.trace.filter(e => e.k === 'got').map(e => e.a[1]), say = i => `${i.f.op} ${i.f.a}, ${i.f.b}`;
  const driver = r => [...FS.comps(r).values()].find(c => c.kind === 'driver')?.type, first = r => r.error?.msg ?? FS.runErrors(r)[0]?.text ?? '';
  const an = t => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`, quiet = r => !r.error && FS.runErrors(r).length === 0;

  FS.lesson({
    id: 'override', ch: 6, n: 1, title: 'The factory', sub: 'Change what a sequence sends without touching the sequence', kind: 'code', bench: 'alu', random: true,
    runs: [{ name: 'Broken chip', defines: { BUG_FAR_CORNER: true } }, { name: 'Good chip', defines: {} }],
    files: [{ name: 'alu_test.sv', src: F + '1-alu_test.sv', edit: true }, { name: 'corner_item.sv', src: F + '1-corner_item.sv', edit: true }, { name: 'alu_seq.sv', src: F + '1-alu_seq.sv' }, { name: 'alu_pkg.sv', src: F + '1-alu_pkg.sv' }],
    given: alu(['alu_item', 'alu_driver', 'alu_monitor', 'alu_scoreboard', 'alu_env', 'top']),
    intro: `<p>This ALU gets 255 × 255 wrong. The sequence sends 40 random commands, and random numbers almost never hit that pair. You could change the sequence, but three other teams use it and want it as it is.</p>
<p>You’ve typed <code>alu_item::type_id::create("req")</code> many times. It doesn’t call <code>new</code> directly. It asks the <b>factory</b>, one shared object in UVM that makes things on request. You can tell the factory: when someone asks for this type, make that type instead. This is called an <b>override</b>.</p>
<p>The file <code>corner_item.sv</code> holds a class that extends <code>alu_item</code>. It’s compiled into the package.</p>`,
    predict: { q: 'Run it as it is. What does the sequence send?', a: ['corner_items, because that class is newer and more specific', 'Plain alu_items', 'Some of each', 'Nothing. Two item classes in one package don’t compile'], ok: 1,
      why: `The factory makes exactly what it’s asked for, unless someone has registered an override. The macro <code>uvm_object_utils</code> only makes <code>corner_item</code> known to the factory. Nobody has asked for one yet.` },
    task: `<p>Catch the broken chip. You don’t need the sequence or the environment for that.</p><ol><li>In <code>corner_item.sv</code>, add a constraint: the operation is MUL, and both a and b are 0 or 255.</li><li>In <code>build_phase</code> of <code>alu_test.sv</code>, tell the factory to make a <code>corner_item</code> whenever someone asks for an <code>alu_item</code>.</li></ol>`,
    hints: ['A class that extends another keeps all its fields, so your constraint can use <code>op</code>, <code>a</code> and <code>b</code>. For the test, you need one call. It starts with the type that gets replaced.', 'The constraint has the form <code>constraint corners { ...; ...; ...; }</code> with <code>inside {0, 255}</code> in it. The override has the form <code>old_type::type_id::set_type_override(new_type::get_type());</code>'],
    checks: ([r, good]) => {
      const items = got(r), plain = items.filter(i => i.type !== 'corner_item'), off = items.find(i => !(i.f.op === 'MUL' && ['0', '255'].includes(i.f.a) && ['0', '255'].includes(i.f.b)));
      return [
        ['The sequence gets corner_items from the factory', items.length > 0 && !plain.length, items.length ? `The driver got ${plain.length} items of type ${plain[0]?.type}. The test’s build_phase needs an override, with the type to replace first and the new type in the brackets.` : `The driver got no items at all. ${first(r)}`],
        ['Every command is a MUL of 0s and 255s', items.length > 0 && !off, FS.has(r, /randomize failed/) ? 'randomize failed, so the rule in corner_item can’t be met. Do two parts of it contradict each other?' : off ? `The driver got ${say(off)}, for example.` : 'The driver got no items at all.'],
        ['The scoreboard catches the broken chip', FS.reports(r, 'WRONG').length > 0, `${FS.seen(r).length} answers were checked, and all of them were right. 255 × 255 was never sent.`],
        ['The good chip passes', quiet(good), `The run on the good chip had a problem: ${first(good)}`],
      ];
    },
    wrong: [
      { why: 'the override the wrong way round', hit: 0, edits: (s, a) => ({ ...a, 'alu_test.sv': a['alu_test.sv'].replace('alu_item::type_id::set_type_override(corner_item::get_type())', 'corner_item::type_id::set_type_override(alu_item::get_type())') }) },
      { why: 'an override, but no rule in corner_item', hit: 1, edits: (s, a) => ({ 'alu_test.sv': a['alu_test.sv'] }) },
      { why: 'a rule, but no override', hit: 0, edits: (s, a) => ({ 'corner_item.sv': a['corner_item.sv'] }) },
      { why: 'a rule that contradicts itself', hit: 3, edits: (s, a) => ({ ...a, 'corner_item.sv': a['corner_item.sv'].replace('a inside {0, 255};', 'a == 0; a == 255;') }) },
    ],
    done: `<p>One line in the test changed what the whole testbench sends. This works because the sequence asked the factory with <code>type_id::create</code>, and because a <code>corner_item</code> is an <code>alu_item</code>: everything that handles the parent class can handle the child.</p>
<p>The new type has to extend the old one. The override applies wherever that type is created, so here the monitor’s items are <code>corner_item</code>s too. That does no harm, because the monitor copies its values from the wires and never calls <code>randomize</code>.</p>
<p>For a component, you can also replace only the one at a certain place. In a test, that’s <code>set_inst_override_by_type("env.agent.driver", alu_driver::get_type(), my_driver::get_type())</code>.</p>
<p><b>At work</b>, you often get environments that you’re not allowed to change. Overrides in your own test are the normal way to adapt them. To see which ones are active, call <code>uvm_factory::get().print()</code>.</p>
<p><b>Break it on purpose:</b> make <code>corner_item</code> extend <code>uvm_sequence_item</code> instead of <code>alu_item</code>, with its own fields, and read what the factory says.</p>`,
  });

  FS.lesson({
    id: 'test-library', ch: 6, n: 2, title: 'Many tests, one environment', sub: 'Pick a test by name, and use a rude driver to prove that a check works', kind: 'code', bench: 'alu',
    runs: ['alu_test', 'long_test', 'rude_test'].map(t => ({ name: t, plus: { UVM_TESTNAME: t } })),
    files: [{ name: 'alu_test.sv', src: F + '2-alu_test.sv', edit: true }, { name: 'rude_driver.sv', src: F + '2-rude_driver.sv', edit: true }, { name: 'alu_monitor.sv', src: F + '2-alu_monitor.sv' }, { name: 'alu_seq.sv', src: F + '2-alu_seq.sv' }, { name: 'alu_pkg.sv', src: F + '2-alu_pkg.sv' }],
    given: alu(['alu_driver', 'alu_item', 'alu_scoreboard', 'alu_env', 'top']),
    intro: `<p>A real project has hundreds of tests and one environment. Each test is a small class that extends a base test and changes one thing. You choose one when you start the simulator, with <code>+UVM_TESTNAME=long_test</code>. Nothing is compiled again.</p>
<p>This monitor has a new check. While the chip is busy, a command must stay on the wires, unchanged, until <code>ready</code> is 1. When a driver breaks that rule, the monitor reports an error with the id <code>HOLD</code>. So far it has never reported anything. Maybe every driver behaves, or maybe the check doesn’t work.</p>
<p>To find out, you break the rule on purpose. This is called <b>error injection</b>.</p>`,
    predict: { q: 'The page runs this code three times: with +UVM_TESTNAME=alu_test, then long_test, then rude_test. Nobody has written rude_test yet. What happens in the third run?', a: ['The code doesn’t compile', 'UVM runs alu_test, because top.sv says run_test("alu_test")', 'UVM stops with a fatal error at time 0'], ok: 2,
      why: `The name on the command line wins over the name in <code>run_test</code>. It’s only a piece of text, so the compiler can’t check it. UVM asks the factory for a class with that name when the run starts, and the factory doesn’t know one.` },
    task: `<ol><li>In <code>alu_test.sv</code>, write <code>rude_test</code>. It works like <code>long_test</code>, but it replaces <code>alu_driver</code> with <code>rude_driver</code>.</li><li>In <code>rude_driver.sv</code>, make the driver rude: it puts the command on the wires, waits for one clock edge, and moves on, whether the chip was ready or not.</li></ol><p>The other two tests must stay clean.</p>`,
    hints: ['Copy <code>long_test</code> and change four things: the class name, the name in <code>uvm_component_utils</code>, and the two types in the override. For the driver, look at how <code>drive</code> in <code>alu_driver.sv</code> waits for the chip.', 'The polite driver has <code>do @(posedge vif.clk); while (!vif.ready);</code>. The rude one has only <code>@(posedge vif.clk);</code>. Write the whole <code>drive</code> again, without calling <code>super.drive</code>.'],
    checks: ([a, l, r]) => {
      const missing = FS.has(r, /\[INVTST\]/), d = driver(r), bad = [a, l].find(x => !quiet(x)), n = [a, l].map(x => FS.seen(x).length), changed = [a, l].find(x => driver(x) !== 'alu_driver');
      return [
        ['UVM finds rude_test by its name', !missing && FS.comps(r).get('uvm_test_top')?.type === 'rude_test', missing ? 'UVM stopped: the factory doesn’t know a class called rude_test. The class needs its uvm_component_utils line, with its own name in it.' : `The third run started ${FS.comps(r).get('uvm_test_top')?.type ?? 'nothing'}. ${first(r)}`],
        ['rude_test uses the rude driver', d === 'rude_driver', d ? `In rude_test, the agent’s driver is still ${an(d)}.` : 'The third run stopped before it had a driver.'],
        ['The monitor catches the rude driver', FS.reports(r, 'HOLD').length > 0, d === 'rude_driver' ? 'The rude driver kept to the rule, so the monitor had nothing to report. It has to move on after one clock edge, even when ready is 0.' : 'Nobody broke the rule in the third run, so the monitor had nothing to report.'],
        ['alu_test and long_test still run clean', !bad && !changed && n[0] === 8 && n[1] === 40, changed ? `One of the other tests now uses ${an(driver(changed))}. Only rude_test should.` : bad ? `One of them reported: ${first(bad)}` : `alu_test sent ${n[0]} commands and long_test ${n[1]}. It should be 8 and 40.`],
      ];
    },
    wrong: [
      { why: 'forgot the utils macro', hit: 0, edits: (s, a) => ({ ...a, 'alu_test.sv': a['alu_test.sv'].replace('  `uvm_component_utils(rude_test)\n', '') }) },
      { why: 'the test is there, but the driver is still polite', hit: 2, edits: (s, a) => ({ 'alu_test.sv': a['alu_test.sv'] }) },
      { why: 'the driver is rude, but nothing overrides', hit: 1, edits: (s, a) => ({ ...a, 'alu_test.sv': a['alu_test.sv'].replace('    alu_driver::type_id::set_type_override(rude_driver::get_type());\n', '') }) },
      { why: 'the override went into the base test', hit: 3, edits: (s, a) => ({ ...a, 'alu_test.sv': a['alu_test.sv'].replace('    super.build_phase(phase);\n    env', '    alu_driver::type_id::set_type_override(rude_driver::get_type());\n    super.build_phase(phase);\n    env') }) },
    ],
    done: `<p>Three tests, one environment. Each new test is a class of about ten lines that says only what is different.</p>
<p>In <code>rude_test</code>, an error is good news. The <code>HOLD</code> check has now been seen working, so when it stays silent in the other tests, that means something. The scoreboard noticed nothing, although some commands never reached the chip. It judges only the commands that the chip took, and those were answered correctly.</p>
<p><b>At work</b>, a script runs every test each night and counts a run with a <code>UVM_ERROR</code> as failed. Tests that inject errors therefore turn the expected message into an info, for example with <code>set_report_severity_id_override</code> on the component that reports it, and fail when the message doesn’t come. If a run dies with <code>[INVTST]</code>, look for a typing mistake in the test name, or a test file that nobody included.</p>
<p><b>Break it on purpose:</b> in the rude driver, keep the command on the wires but change <code>vif.a</code> while the chip is busy.</p>`,
  });

  FS.lesson({
    id: 'broken-factory', ch: 6, n: 3, broken: true, title: 'Broken bench: the override that does nothing', sub: 'The test asks for a slow driver and gets the normal one, without a single error', kind: 'code', bench: 'alu', detail: ['build'],
    runs: ['slow_test', 'alu_test'].map(t => ({ name: t, plus: { UVM_TESTNAME: t } })),
    files: [{ name: 'alu_test.sv', src: F + '3-alu_test.sv', edit: true }, { name: 'alu_env.sv', src: F + '3-alu_env.sv', edit: true }, { name: 'slow_driver.sv', src: F + '3-slow_driver.sv', edit: true }, { name: 'alu_seq.sv', src: F + '3-alu_seq.sv' }, { name: 'alu_pkg.sv', src: F + '3-alu_pkg.sv' }],
    given: alu(['alu_driver', 'alu_item', 'alu_monitor', 'alu_scoreboard', 'top']),
    intro: `<p>A colleague wants to see how the ALU behaves when commands come slowly. She wrote <code>slow_driver</code>, which waits 3 clock cycles after each command, and <code>slow_test</code>, which overrides the driver.</p>
<p>The test passes. But the waves show one command after the other, with no pauses. She has read her test ten times and it looks right.</p>`,
    predict: { q: 'An override is registered, but nothing gets replaced. What will UVM say about it?', a: ['An error: the override was never used', 'A warning at the end of the run', 'Nothing'], ok: 2,
      why: `An override that is never used is allowed, because many tests set overrides that only matter in some environments. So UVM stays silent. You have to look at what was really built. This base test prints the driver’s type in the log, under the id <code>BUILT</code>.` },
    task: `<p>Find out why the override does nothing, and fix the cause. <code>slow_test</code> has to use the <code>slow_driver</code>, and <code>alu_test</code> has to keep the normal one.</p>`,
    hints: ['An override changes the answer when someone asks the factory. Step through the build phase in the picture, then find the line that makes the driver. Does it ask?', 'In <code>alu_env.sv</code>, compare the three lines in the agent’s <code>build_phase</code> that make the sequencer, the driver and the monitor.'],
    checks: ([s, a]) => {
      const d = driver(s), e = driver(a), n = [s, a].map(r => new Set(FS.seen(r).map(f => f.a)).size), bad = [s, a].find(r => !quiet(r));
      return [
        ['slow_test uses the slow driver', d === 'slow_driver', d ? `The driver in slow_test is still ${an(d)}. The factory can only replace what it’s asked to make.` : `slow_test stopped before it had a driver. ${first(s)}`],
        ['alu_test still uses the normal driver', e === 'alu_driver', e ? `The driver in alu_test is now ${an(e)}. The environment has to work for every test, so the choice belongs in slow_test.` : `alu_test stopped before it had a driver. ${first(a)}`],
        ['Both tests send all 8 commands without errors', !bad && n[0] === 8 && n[1] === 8, bad ? `One of them reported: ${first(bad)}` : `slow_test sent ${n[0]} different commands and alu_test ${n[1]}.`],
      ];
    },
    wrong: [
      { why: 'puts the slow driver into the agent', hit: 1, edits: s => ({ 'alu_env.sv': s['alu_env.sv'].replace('driver    = new("driver", this);', 'driver    = slow_driver::type_id::create("driver", this);') }) },
      { why: 'moves the override below super.build_phase', hit: 0, edits: s => ({ 'alu_test.sv': s['alu_test.sv'].replace(/(    alu_driver::type_id::set_type_override.*\n)(    super\.build_phase.*\n)/, '$2$1') }) },
      { why: 'uses an instance override, but the agent still calls new', hit: 0, edits: s => ({ 'alu_test.sv': s['alu_test.sv'].replace('alu_driver::type_id::set_type_override(slow_driver::get_type());', 'set_inst_override_by_type("env.agent.driver", alu_driver::get_type(), slow_driver::get_type());') }) },
    ],
    done: `<p>The agent made its driver with <code>new</code>. That builds exactly an <code>alu_driver</code>, and the factory never hears about it. With <code>type_id::create</code>, the agent asks, and the override gets its chance.</p>
<p>There’s a second way to end up with an override that does nothing: it comes too late. An override only affects objects that are made after it. Set it in <code>connect_phase</code>, and the driver has long been built. The safe place is the test’s <code>build_phase</code>, before <code>super.build_phase</code> or whatever line creates the environment.</p>
<p><b>At work</b>, check what was built before you doubt your override. <code>uvm_top.print_topology()</code> lists every component with its type, and <code>uvm_factory::get().print()</code> lists the overrides. If the override is in the second list but the type is wrong in the first, search the environment for <code>= new(</code>. Use <code>type_id::create</code> for every component and every item, even when you see no reason to replace it today. Ports and covergroups are the exception: they’re made with <code>new</code>.</p>
<p><b>Break it on purpose:</b> now that the agent is right, move the override in <code>slow_test</code> to a <code>connect_phase</code> and look at the <code>BUILT</code> line again.</p>`,
  });
}
