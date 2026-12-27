{
  const D = 'lessons/5-boxing/', C = 'chips/fifo_uvm/', own = (...f) => f.map(x => `${C}${x}.sv`), pair = (...f) => f.map(x => `${C}pair/${x}.sv`);
  const has = (r, p) => FS.comps(r).has('uvm_test_top.env.' + p), quote = r => { const e = FS.reports(r).find(m => m.sev === 'UVM_FATAL' || m.sev === 'UVM_ERROR'); return e ? `At ${e.t} ns: “${e.msg}”.` : r.error ? `The run stopped: ${r.error.msg}` : ''; };
  const saw = (r, agent) => r.trace.filter(e => e.k === 'broadcast' && e.a[0].includes(`.${agent}.`)).map(e => ({ t: e.t, ...e.a[1].f })), pushed = l => l.filter(f => f.push === '1').map(f => f.din).join(', '), clean = r => !r.error && !FS.runErrors(r).length;
  const flags = (r, s) => FS.reports(r, 'SCORE').some(m => m.path.endsWith('.' + s) && /flags too/.test(m.msg));

  FS.lesson({
    id: 'agent', ch: 5, n: 1, title: 'The agent', sub: 'One box for driver, sequencer and monitor, and a second one that may only watch', kind: 'code', bench: 'fifo_pair', detail: ['config'], defines: { TIMEOUT: '1us' },
    files: [{ name: 'fifo_agent.sv', src: D + '1-agent.sv', edit: true }], given: [...pair('fifo_env', 'fifo_test', 'fifo_seq', 'top', 'fifo_scoreboard'), ...own('fifo_driver', 'fifo_monitor', 'fifo_if')],
    runs: [{ name: 'Our testbench drives' }, { name: 'Full chip, we only watch', defines: { CHIP_LEVEL: true } }],
    intro: `<p>Driver, sequencer and monitor always come together: one set for each group of wires. An <b>agent</b> is the box you put them in, so you can use the whole set again with one line.</p>
<p>Now you need a second one. This chip has two FIFOs in a row, and each gets an agent. We drive the first FIFO. But the second gets its inputs from the chip itself, so nobody else may touch those wires. There we only want to look.</p>
<p>UVM has a word for this. An <b>active</b> agent drives and watches. A <b>passive</b> agent only watches. The test has already set <code>is_active</code> to <code>UVM_PASSIVE</code> for <code>out_agent</code>.</p>`,
    predict: { q: 'Your agent creates all three parts without looking at is_active. What gets built inside out_agent?', a: ['Only the monitor. UVM leaves out the rest in a passive agent', 'All three parts, as in in_agent', 'Nothing. UVM stops, because a passive agent has a driver'], ok: 1,
      why: `<code>is_active</code> is only a variable. <code>uvm_agent</code> reads it from the <code>config_db</code> in its build phase, and that’s all UVM does with it. Leaving out the driver is up to the code you write.` },
    task: `<p>Make the agent obey the setting. A passive agent has a monitor and nothing else. An active agent has all three parts, with driver and sequencer connected.</p><p>The same class is used in a second run. There another block of the full chip fills the first FIFO, and both agents are passive.</p>`,
    hints: ['Ask with <code>get_is_active()</code>. It returns <code>UVM_ACTIVE</code> or <code>UVM_PASSIVE</code>. Which of the three parts does a passive agent still need?', 'Put the driver and the sequencer inside <code>if (get_is_active() == UVM_ACTIVE)</code>. Then look at <code>connect_phase</code>: what happens there when the driver was never created?'],
    checks: ([a, b]) => {
      const lines = ['driver', 'sequencer'], still = (r, g) => lines.filter(x => has(r, `${g}.${x}`)), s1 = still(a, 'out_agent'), s2 = [...still(b, 'in_agent').map(x => 'in_agent.' + x), ...still(b, 'out_agent').map(x => 'out_agent.' + x)], ran = r => r.trace.some(e => e.k === 'component' && e.a[0].includes('_agent')), v1 = pushed(saw(a, 'out_agent')), v2 = pushed(saw(b, 'out_agent'));
      const act = [...lines, 'monitor'].filter(x => !has(a, 'in_agent.' + x));
      return [
        ['in_agent is active: driver, sequencer and monitor', !act.length && FS.wired(a, /in_agent\.driver/, /in_agent\.sequencer/), act.length ? `in_agent has no ${act.join(' and no ')}. It’s the one that has to drive the first FIFO.` : 'The driver of in_agent isn’t connected to its sequencer, so it can’t get any items.'],
        ['out_agent is passive: no driver and no sequencer', ran(a) && !s1.length, s1.length ? `out_agent still has a ${s1.join(' and a ')}. ${s1.includes('driver') ? 'That driver writes to rst, a wire of the second FIFO that only the chip should drive.' : 'Without a driver, nobody ever asks that sequencer for an item.'}` : 'The agents were never built.'],
        ['On the full chip, both agents only watch', ran(b) && !s2.length, s2.length ? `Both agents were set to passive, but these parts were built: ${s2.join(', ')}. Ask is_active, not the name of the agent.` : 'The agents were never built.'],
        ['Both monitors see every value, without errors', clean(a) && clean(b) && v1 === '11, 12, 13, 14' && v2 === '1, 2, 3', !clean(a) || !clean(b) ? quote(clean(a) ? b : a) : `The monitor of out_agent should see 11, 12, 13, 14 in the first run and 1, 2, 3 in the second. It saw ${v1 || 'nothing'} and ${v2 || 'nothing'}. A passive agent still needs its monitor.`],
      ];
    },
    wrong: [
      { why: 'builds conditionally but still connects', hit: 3, code: (s, a) => a.replace('    if (get_is_active() == UVM_ACTIVE)\n      driver', '    driver') },
      { why: 'decides by the name of the agent', hit: 2, code: (s, a) => a.replaceAll('get_is_active() == UVM_ACTIVE', 'get_name() == "in_agent"') },
      { why: 'forgets super.build_phase, so is_active is never read', hit: 1, code: (s, a) => a.replace(/ +super\.build_phase\(phase\);.*\n/, '') },
      { why: 'puts the monitor inside the if as well', hit: 3, code: (s, a) => a.replace(/ +monitor = .*\n/, '').replace('      sequencer = ', '      monitor = fifo_monitor::type_id::create("monitor", this);\n      sequencer = ') },
    ],
    done: `<p>The same class now sits in two places and behaves differently in each, without a changed line. That’s why teams build agents: write one for a kind of interface, and use it in every project that has that interface.</p>
<p>Passive agents matter most when small testbenches grow into a big one. A block you used to drive is now driven by its real neighbour. You switch its agent to passive, and its monitor and scoreboard keep working.</p>
<p><b>At work</b>, if a passive agent has a driver anyway, look for a missing <code>super.build_phase(phase)</code> in the agent. That call reads <code>is_active</code>. Without it, every agent stays active and nothing complains.</p>
<p><b>Break it on purpose:</b> remove the <code>if</code> from <code>connect_phase</code> only, and look at the error for a driver that was never created.</p>`,
  });

  FS.lesson({
    id: 'paths', ch: 5, n: 2, title: 'Who does a path reach?', sub: 'Two agents, two sets of wires: aim each config_db setting at the right parts', kind: 'code', bench: 'fifo_pair', detail: ['config'], defines: { TIMEOUT: '1us' }, realStart: true, // the driver and always @(*) both write to b, and Verilator runs that block more often than the standard says
    files: [{ name: 'top.sv', src: D + '2-top.sv', edit: true }], given: [...pair('fifo_env', 'fifo_test', 'fifo_scoreboard', 'fifo_seq'), ...own('fifo_agent', 'fifo_driver', 'fifo_monitor', 'fifo_if')],
    intro: `<p>With one agent, the path <code>"*"</code> was good enough: everyone who asks gets the same wires. With two agents it isn’t. <code>in_agent</code> needs the wires <code>a</code> of the first FIFO, and <code>out_agent</code> the wires <code>b</code> of the second.</p>
<p>A setting in the <code>config_db</code> has a <b>path</b>: a pattern for the full names of the parts that may find it. Full names start at the top, such as <code>uvm_test_top.env.in_agent.driver</code>. In the pattern, <code>*</code> stands for any text, dots included, or for nothing at all.</p>
<p>There’s a third setting. The scoreboards check <code>full</code> and <code>empty</code> only when they find <code>check_flags</code> = 1.</p>`,
    predict: { q: 'Both sets of wires are set for "*", first a, then b. What does the driver of in_agent get?', a: ['a, because the first setting stays', 'b, because the last setting wins', 'UVM reports an error, because two settings match', 'Either one, by chance'], ok: 1,
      why: `Both patterns match every part. When several settings match, the last one made here wins, so everybody gets <code>b</code> and nobody looks at the first FIFO. UVM sees nothing wrong with that.` },
    task: `<p>Correct the three paths in <code>top.sv</code>:</p><ul><li>The wires <code>a</code> reach the driver and the monitor in <code>in_agent</code>.</li><li>The wires <code>b</code> reach the monitor in <code>out_agent</code>.</li><li><code>check_flags</code> reaches both scoreboards, <code>in_score</code> and <code>out_score</code>.</li></ul><p>In the replay, the text under each part says what it found.</p>`,
    hints: ['The first argument is <code>null</code>, so there’s no starting point and the path has to be complete. In UVM, the test is always called <code>uvm_test_top</code>, whatever its class is. What are the full names of the parts you want to reach?', 'One pattern can reach a whole box: <code>"uvm_test_top.env.in_agent*"</code> matches the agent and everything inside it. For the scoreboards, use what their two names have in common, <code>"uvm_test_top.env.*_score"</code>.'],
    checks: ([r]) => {
      const i = saw(r, 'in_agent'), o = saw(r, 'out_agent'), sig = r.waves?.sigs.findIndex(s => s.path === 'top.a.push') ?? -1, used = sig >= 0 && r.waves.ch.some(c => c[1] === sig && c[2] === '1'), nov = FS.reports(r, 'NOVIF')[0], who = nov && nov.path.split('.').slice(-2).join('.'), same = i.length > 0 && JSON.stringify(i) === JSON.stringify(o), fi = flags(r, 'in_score'), fo = flags(r, 'out_score'), miss = [!fi && 'in_score', !fo && 'out_score'].filter(Boolean);
      return [
        ['in_agent works with the first FIFO', used && !nov && pushed(i) === '11, 12, 13, 14', nov ? `${who} found no virtual interface at all, so the run stopped. Its full name is ${nov.path}. Which of your patterns should match that?` : !used ? 'The first FIFO never got a push. The driver of in_agent was given the wires of the second one.' : `The driver pushed into the first FIFO, but the monitor of in_agent saw these pushes: ${pushed(i) || 'none'}. It looks at the wrong wires.`],
        ['out_agent watches the second FIFO', !nov && used && !same && pushed(o) === '11, 12, 13, 14', nov ? 'The run stopped before anything happened.' : same ? 'Both monitors reported exactly the same, at the same times. They look at the same wires.' : `The monitor of out_agent saw these pushes: ${pushed(o) || 'none'}. It should see 11, 12, 13, 14 arrive in the second FIFO.`],
        ['Both scoreboards check the flags', fi && fo, nov ? 'The run stopped before the scoreboards could report.' : `${miss.join(' and ')} didn’t find check_flags, so full and empty go unchecked there. Nobody complained about that. Compare your pattern with the full name uvm_test_top.env.${miss[0]}.`],
        ['UVM reports no errors', clean(r), quote(r)],
      ];
    },
    wrong: [
      { why: 'leaves out uvm_test_top', hit: 0, code: (s, a) => a.replaceAll('uvm_test_top.', '') },
      { why: 'aims at the agent, but not at what is inside', hit: 0, code: (s, a) => a.replaceAll('_agent*', '_agent') },
      { why: 'only turns the two lines around', hit: 1, code: s => s.replace('"vif", a', '"vif", Q').replace('"vif", b', '"vif", a').replace('"vif", Q', '"vif", b') },
      { why: 'check_flags reaches only one scoreboard', hit: 2, code: (s, a) => a.replace('*_score', 'in_score') },
    ],
    done: `<p>Under this test, these patterns reach:</p>
<table><thead><tr><th>Pattern, with <code>null</code> in front</th><th>Reaches</th></tr></thead><tbody>
<tr><td><code>uvm_test_top.env.in_agent</code></td><td>the agent only, nothing inside it</td></tr><tr><td><code>uvm_test_top.env.in_agent.*</code></td><td>everything inside the agent, not the agent</td></tr><tr><td><code>uvm_test_top.env.in_agent*</code></td><td>both, and also an <code>in_agent2</code> if there is one</td></tr><tr><td><code>*.monitor</code></td><td>every monitor, however deep</td></tr><tr><td><code>env.in_agent*</code></td><td>nobody, because every full name starts with <code>uvm_test_top</code></td></tr></tbody></table>
<p>Inside a component you write <code>this</code> instead of <code>null</code>, and the path starts there. In the test, <code>set(this, "env.out_agent", ...)</code> means <code>uvm_test_top.env.out_agent</code>.</p>
<p>When several patterns match, the more exact one does <b>not</b> win. During the build phase, a setting from higher up in the tree beats one from lower down. Otherwise the last one wins.</p>
<p><b>At work</b>, avoid <code>"*"</code> for anything that a second agent may need its own copy of.</p>
<p><b>Break it on purpose:</b> keep your exact paths, and add a line with <code>"*"</code> and the wires <code>b</code> after them. Who wins?</p>`,
  });

  FS.lesson({
    id: 'broken-path', ch: 5, n: 3, broken: true, title: 'Broken bench: the setting nobody got', sub: 'A check was switched on, the chip is broken, and the run is green', kind: 'code', bench: 'fifo_pair', detail: ['config'], defines: { TIMEOUT: '1us' },
    files: [{ name: 'fifo_env.sv', src: D + '3-env.sv', edit: true }], given: [...pair('fifo_scoreboard', 'fifo_test', 'top', 'fifo_seq'), ...own('fifo_agent', 'fifo_monitor', 'fifo')],
    runs: [{ name: 'Broken chip', defines: { BUG_EARLY_FULL: true } }, { name: 'Good chip' }],
    intro: `<p>A customer sent a chip back: <code>full</code> goes to 1 with only 3 values inside. The team remembers that the scoreboards can check <code>full</code> and <code>empty</code>. It’s an option, <code>check_flags</code>, and it’s normally off.</p>
<p>So a colleague switched it on in the environment, ran the same broken chip again, and got this:</p>
<div class="hint"><pre>UVM_ERROR :    0
UVM_FATAL :    0</pre></div>
<p>The scoreboard’s code for checking the flags is right, and the sequence does fill the first FIFO.</p>`,
    predict: { q: 'Suppose a component asks the config_db for an optional setting and nothing matches. What does UVM print?', a: ['A UVM_ERROR', 'A UVM_WARNING', 'Nothing'], ok: 2,
      why: `<code>get</code> returns 0 and leaves the variable as it was. Whether that’s a problem is for the caller to decide. This scoreboard throws the answer away with <code>void'(...)</code>, because the setting is optional, and carries on with its default.` },
    task: `<p>Find out why the scoreboards never get the setting, and fix the environment. The broken chip has to fail, and the good one has to pass.</p>`,
    hints: ['Step through the build phase. For every <code>set</code> and <code>get</code>, the caption shows the full path. Compare the path of the <code>set</code> with the place where <code>in_score</code> looks.', 'With <code>this</code> as the first argument, the path starts at the component that runs the line. This line runs in the environment. What does that make of <code>"env.*_score"</code>?'],
    checks: ([bad, good]) => {
      const s = FS.reports(bad, 'SCORE'), set = bad.trace.find(e => e.k === 'config' && e.a[0] === 'set' && e.a[2] === 'check_flags'), fi = flags(bad, 'in_score'), fo = flags(bad, 'out_score');
      return [
        ['Both scoreboards got the setting', fi && fo, !s.length ? `The run didn’t reach its end. ${quote(bad)}` : fi !== fo ? `Only ${fi ? 'in_score' : 'out_score'} got it. ${fi ? 'out_score' : 'in_score'} still says “flags not checked”.` : !set ? 'Both scoreboards say “flags not checked”. Nobody sets check_flags any more.' : `Both scoreboards say “flags not checked”. check_flags was set for “${set.a[1]}”, and in_score looks for it at “uvm_test_top.env.in_score”${/^uvm_test_top\.env\.(\*|in_|\*_)/.test(set.a[1]) ? '. The path fits, so look at the type between #( and ), and at the moment: a value must be there before the scoreboard’s build phase asks for it' : ''}.`],
        ['The broken chip is caught', FS.reports(bad, 'FULL').length > 0, 'full went to 1 with 3 values inside, and no scoreboard reported it.'],
        ['The good chip passes', clean(good), quote(good)],
      ];
    },
    wrong: [
      { why: 'sets it in the connect phase, after everyone has asked', hit: 0, code: (s, a) => { const l = a.match(/.*"check_flags", 1\);\n/)[0]; return a.replace(l, '').replace('    in_agent.monitor.ap', l + '    in_agent.monitor.ap'); } },
      { why: 'the right path, but the wrong type', hit: 0, code: (s, a) => a.replace('#(bit)', '#(int)') },
      { why: 'names only one scoreboard', hit: 0, code: (s, a) => a.replace('*_score', 'out_score') },
      { why: 'writes the full path but keeps this', hit: 0, code: s => s.replace('"env.*_score"', '"uvm_test_top.env.*_score"') },
    ],
    done: `<p>The line ran inside <code>env</code>, so <code>this</code> already stood for <code>uvm_test_top.env</code>. Together with <code>"env.*_score"</code> that gave <code>uvm_test_top.env.env.*_score</code>, and there’s no second <code>env</code>. Lines like this are often moved from the test into the environment, and the path isn’t changed with them.</p>
<p>Three more ways to get the same silence:</p><ul><li>A typo in the name of the setting. It’s only text.</li><li>Different types. <code>#(int)</code> on one side and <code>#(bit)</code> on the other never meet.</li><li>Too late. Parts ask in their build phase, so a value set in the connect phase misses them. Setting it in the parent’s build phase is early enough, even below the <code>create</code> line.</li></ul>
<p><b>At work</b>, run with <code>+UVM_CONFIG_DB_TRACE</code>. The real library then prints a line for every <code>set</code> and every <code>get</code>, and a <code>get</code> that found nothing ends in <code>null (failed lookup)</code>. And have each optional check say in the log whether it was on, as these scoreboards do.</p>
<p><b>Break it on purpose:</b> change <code>#(bit)</code> to <code>#(int)</code> in the line you fixed.</p>`,
  });
}
