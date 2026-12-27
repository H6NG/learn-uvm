// Chapter 8: Traffic. A switch with two inputs and two outputs, and several sequences at once.
{
  const list = (a, n = 8) => a.slice(0, n).join(', ') + (a.length > n ? ' ...' : ''), hung = r => FS.has(r, /\[PH_TIMEOUT\]/), first = r => r.error?.msg ?? FS.runErrors(r)[0]?.text.replace(/^UVM_\w+ .*?\[/, '[') ?? '';
  const spans = (r, sqr) => { const open = new Map(), out = []; for (const e of r.trace) if (e.k === 'sequence' && sqr.test(e.a[3])) { if (e.a[0] === 'start') open.set(e.a[4], e.t); else { out.push([open.get(e.a[4]), e.t]); open.delete(e.a[4]); } } for (const t of open.values()) out.push([t, r.time]); return out; };
  const BENCH = ['chips/switch/packet.sv', 'chips/switch/burst_seq.sv', 'chips/switch/switch_driver.sv', 'chips/switch/switch_monitor.sv', 'chips/switch/switch_agent.sv'], AFTER = ['chips/switch/switch_env.sv', 'chips/switch/switch_test.sv', 'chips/switch/top.sv'];

  FS.lesson({
    id: 'virtual-seq', ch: 8, n: 1, sub: 'Each port works on its own. Make the two meet', title: 'Virtual sequences', kind: 'code', bench: 'switch',
    files: [{ name: 'switch_vseq.sv', src: 'lessons/8-traffic/1-switch_vseq.sv', edit: true }],
    given: [...BENCH, 'chips/switch/switch_scoreboard.sv', ...AFTER, 'chips/switch/packet_switch.sv'],
    runs: [{ name: 'Good chip' }, { name: 'Chip A: collisions', defines: { BUG_COLLISION: true } }, { name: 'Chip B: mix-ups', defines: { BUG_CROSSED: true } }],
    intro: `<p>A new chip: a <b>packet switch</b>. It has two inputs and two outputs. A packet is one byte of data plus the number of the output it wants to go to.</p>
<p>Each input has its own agent, so there are two sequencers. An ordinary sequence runs on one of them. To plan the traffic on both, you need something above them: a <b>virtual sequence</b>. It sends nothing itself. It holds a handle to each sequencer and starts other sequences there. This one starts burst <code>a</code> on input 0, then burst <code>b</code> on input 1.</p>
<p>Chip A loses a packet when both inputs want the same output in the same clock cycle.</p>`,
    predict: { q: 'What does the scoreboard say about chip A?', a: ['It reports the lost packet', 'It reports nothing, and chip A looks fine', 'It reports errors on the good chip too', 'The test hangs, because a virtual sequence has no sequencer'], ok: 1,
      why: `<code>a.start(in0)</code> returns when burst <code>a</code> is finished. Only then does the next line run. By the time <code>b</code> starts, the first burst has left the switch, so two packets never meet. Each port is tested, and the thing that makes a switch difficult isn’t.` },
    task: `<p>Change <code>body()</code> so that it plays two rounds. In both, <code>a</code> and <code>b</code> run at the same time.</p><ol><li>Both bursts go to output 0. That catches chip A.</li><li><code>a</code> goes to output 0 and <code>b</code> to output 1. That catches chip B, which mixes up two packets that leave for different outputs in the same clock cycle.</li></ol><p><code>a.to</code> and <code>b.to</code> say which output a burst goes to. A sequence that has finished can be started again.</p>`,
    hints: ['You want two calls that take time to run side by side, and you want to go on when both are finished. Chapter 1 had a statement for that.', 'Put the two <code>start</code> calls between <code>fork</code> and <code>join</code>. After the <code>join</code>, set <code>b.to = 1;</code> and write the same fork again.'],
    checks: ([good, A, B]) => {
      const s0 = spans(good, /\.in0\./), s1 = spans(good, /\.in1\./), both = s0.some(([a, b]) => s1.some(([c, d]) => a < d && c < b)), n = p => FS.seen(good, p).length;
      return [
        ['Both ports are busy at the same time', both, !s0.length || !s1.length ? `Nothing was ever sent into in${s0.length ? 1 : 0}.` : FS.has(good, /\[SEQ_NOT_DONE\]/) ? 'The run stopped at once, because a burst was started while it was still running.' : `The first burst on in0 ran from ${s0[0][0]} to ${s0[0][1]} ns, the first one on in1 from ${s1[0][0]} to ${s1[0][1]} ns. They never overlap.`],
        ['Chip A gets caught', FS.reports(A, 'WRONG').length > 0, 'Chip A passed. It only fails when both inputs have a packet for the same output in the same clock cycle.'],
        ['Chip B gets caught', FS.reports(B, 'WRONG').length > 0, 'Chip B passed. It only fails when two packets leave for different outputs in the same clock cycle, so a and b need different values of “to”, at the same time.'],
        ['The good chip passes, and every packet comes out', !good.error && !FS.runErrors(good).length && n(/\.in\d\./) > 0 && n(/\.in\d\./) === n(/\.out\d\./), FS.has(good, /\[SEQ_NOT_DONE\]/) ? 'A sequence was started again while it was still running. Wait for round 1 to finish before you start round 2.' : hung(good) ? 'The test never finished, so its timeout stopped it.' : good.error || FS.runErrors(good).length ? `The good chip’s run has a problem: ${first(good)}` : 'Packets went in that never came out.'],
      ];
    },
    wrong: [
      { why: 'removes the pause but keeps the order', hit: 0, code: s => s.replace(/ *#200;.*\n/, '') },
      { why: 'only round 1', hit: 2, code: (s, a) => a.replace(/ *\/\/ Round 2[\s\S]*?join\n/, '') },
      { why: 'only round 2', hit: 1, code: (s, a) => a.replace(/ *\/\/ Round 1[\s\S]*?join\n/, '    a.to = 0;\n') },
      { why: 'starts both on the same port', hit: 0, code: (s, a) => a.replaceAll('b.start(in1)', 'b.start(in0)') },
      { why: 'join_none, then starts them again', hit: 3, code: (s, a) => a.replace('    join\n', '    join_none\n') },
    ],
    done: `<p>An agent knows one port. A virtual sequence knows the plan: what happens on which port, and when. <code>fork ... join</code> makes things meet, and lines without a fork make them wait for each other.</p>
<p>The test starts it with <code>vseq.start(null)</code>. A virtual sequence needs no sequencer of its own, because it never sends an item.</p>
<p><b>At work</b> you’ll often see the handles in another place. The environment has a <b>virtual sequencer</b>, a component that holds a handle to every real sequencer. The virtual sequence runs on that one and declares it with a macro:</p>
<div class="hint"><pre>\`uvm_declare_p_sequencer(my_virtual_sequencer)
...
a.start(p_sequencer.in0);</pre></div>
<p>It’s the same idea: <code>p_sequencer</code> is a handle to the sequencer this sequence was started on, with the right type. If you see <code>[SEQ] neither the item’s sequencer nor dedicated sequencer has been supplied to start item</code>, one of those handles was still <code>null</code>.</p>
<p><b>Break it on purpose:</b> change the first <code>join</code> to <code>join_none</code>. It doesn’t wait, so round 2 tries to start a burst that’s still running.</p>`,
  });

  FS.lesson({
    id: 'arbitration', ch: 8, n: 2, sub: 'Three sequences share one port, and tear each other’s work apart', title: 'Who goes next?', kind: 'code', bench: 'switch', defines: { TIMEOUT: '2us' },
    files: [{ name: 'port_seqs.sv', src: 'lessons/8-traffic/2-port_seqs.sv', edit: true }, { name: 'switch_vseq.sv', src: 'lessons/8-traffic/2-switch_vseq.sv' }, { name: 'memory_model.sv', src: 'lessons/8-traffic/2-memory_model.sv' }, { name: 'switch_test.sv', src: 'lessons/8-traffic/2-switch_test.sv' }, { name: 'switch_pkg.sv', src: 'lessons/8-traffic/2-switch_pkg.sv' }],
    given: [...BENCH.filter(f => !/burst/.test(f)), 'chips/switch/switch_scoreboard.sv', 'chips/switch/switch_env.sv', 'chips/switch/top.sv'],
    intro: `<p>This time several sequences share <b>one</b> sequencer. It decides who goes next, once for every item. That’s called <b>arbitration</b>. Normally the first to ask goes first. This test calls <code>set_arbitration(UVM_SEQ_ARB_STRICT_FIFO)</code>, so the highest priority goes first, and equals go in the order they asked.</p>
<p>Behind output 1 sits a memory. To write to it, you send two packets: an address, then a value. Two sequences, <code>a</code> and <code>b</code>, do 4 writes each at the same time, with the same priority. A third one, <code>alarm</code>, has one urgent packet and a high priority.</p>`,
    predict: { q: 'What ends up in the memory?', a: ['The right values: a sequence keeps its turn until it’s finished', 'The right values: the sequencer keeps each address and value together', 'Nonsense: addresses and values from a and b get mixed', 'Nothing: two sequences can’t share a sequencer'], ok: 2,
      why: `The sequencer sees single items. It doesn’t know that two of them belong together. After a’s address it was b’s turn, so b’s address went out next, and the memory stored it as a’s value.` },
    task: `<ol><li>In <code>write_seq</code>, keep each address and its value together. <code>lock()</code> waits until the sequencer belongs to this sequence alone. <code>unlock()</code> gives it back.</li><li>Run it, and look at the alarm. Priorities decide between waiting items, but they don’t get past a lock. Change <code>alarm_seq</code> so that at most two packets of the others go out between its request and its own packet.</li></ol>`,
    hints: ['How long does a writer need the sequencer for itself? Lock for that long and no longer. The alarm should be able to get in between two writes.', '<code>lock()</code> goes before the first <code>send</code> and <code>unlock()</code> after the second one, inside the loop. For the alarm there’s <code>grab()</code>, which asks for the lock too, but goes to the front of the line. Give it back with <code>ungrab()</code>.'],
    checks: ([r]) => {
      const torn = FS.reports(r, 'TORN'), mem = FS.reports(r, 'MEMORY').map(m => m.msg), right = new Set(mem.filter(m => { const [a, v] = m.match(/\d+/g).map(Number); return v === a + 100; })), i = r.trace.findIndex(e => e.k === 'sequence' && e.a[0] === 'start' && e.a[1] === 'alarm'), got = r.trace.slice(i + 1).filter(e => e.k === 'got').map(e => e.a[1].f), k = got.findIndex(f => f.dst === '0');
      const stuck = hung(r) || FS.has(r, /SEQFINERR/);
      return [
        ['Every address gets its own value', !torn.length && right.size === 8, torn.length ? `The memory took a packet from another sequence as the value: ${torn[0].msg.split('.')[0]}.` : `Only ${right.size} of the 8 writes arrived.`],
        ['The alarm waits for at most two packets', i >= 0 && k >= 0 && k <= 2, i < 0 || k < 0 ? 'The alarm never went out.' : `${k} packets went out between the alarm’s request and the alarm: ${list(got.slice(0, k).map(f => f.data))}. ${torn.length ? '' : 'It has to get in as soon as the write in progress is finished.'}`],
        ['The test ends by itself, without errors', !r.error && !FS.runErrors(r).filter(l => !/\[TORN\]/.test(l.text)).length, stuck ? 'A lock was never given back, so the other sequences couldn’t go on. Every lock needs an unlock, and every grab an ungrab.' : `Open the log to see what UVM complained about: ${first(r)}`],
      ];
    },
    wrong: [
      { why: 'locks, but leaves the alarm to its priority', hit: 1, code: (s, a) => a.replace(/ *(un)?grab\(\);.*\n/g, '') },
      { why: 'one lock around all four writes', hit: 1, code: (s, a) => a.replace(/ *lock\(\);.*\n/, '').replace(/ *unlock\(\);\n/, '').replace('    for (int address', '    lock();\n    for (int address').replace(/( {4}end\n)( {2}endtask\n\n {2}virtual task send)/, '$1    unlock();\n$2') },
      { why: 'never unlocks', hit: 2, code: (s, a) => a.replace(/ *unlock\(\);\n/, '') },
      { why: 'locks only the address', hit: 0, code: (s, a) => a.replace(/ *unlock\(\);\n/, '').replace('send(address);\n', 'send(address);\n      unlock();\n') },
      { why: 'grabs for the alarm only', hit: 0, code: (s, a) => a.replace(/ *(un)?lock\(\);.*\n/g, '') },
    ],
    done: `<p>The sequencer chooses once per item. When several items belong together, <code>lock()</code> keeps the others out until <code>unlock()</code>. <code>grab()</code> does the same, but goes ahead of the locks that are already waiting. Neither one interrupts: whoever has the lock keeps it until they give it back.</p>
<p>The rules you can set with <code>set_arbitration</code>:</p>
<table><thead><tr><th>Mode</th><th>Who goes next</th></tr></thead><tbody><tr><td><code>UVM_SEQ_ARB_FIFO</code></td><td>whoever asked first (this is the default)</td></tr><tr><td><code>UVM_SEQ_ARB_RANDOM</code></td><td>anyone</td></tr><tr><td><code>UVM_SEQ_ARB_WEIGHTED</code></td><td>random, but a high priority wins more often</td></tr><tr><td><code>UVM_SEQ_ARB_STRICT_FIFO</code></td><td>the highest priority, then whoever asked first</td></tr><tr><td><code>UVM_SEQ_ARB_STRICT_RANDOM</code></td><td>the highest priority, then anyone</td></tr><tr><td><code>UVM_SEQ_ARB_USER</code></td><td>whoever your own function picks (this simulator doesn’t have it)</td></tr></tbody></table>
<p>There’s a trap in that table. In the default mode, and in plain random, UVM ignores priorities and doesn’t tell you.</p>
<p><b>At work</b>, when one sequence seems frozen while others on the same sequencer work, look for a missing <code>unlock</code>. The library’s message, if there is one, is <code>[SEQFINERR]</code>: a sequence finished while it still had the lock.</p>
<p><b>Break it on purpose:</b> move <code>lock()</code> and <code>unlock()</code> outside the loop. The memory is still right. How long does the alarm wait now?</p>`,
  });

  FS.lesson({
    id: 'broken-order', ch: 8, n: 3, broken: true, sub: 'The scoreboard blames a good chip. Fix it without making it blind', title: 'Broken bench: out of order', kind: 'code', bench: 'switch',
    files: [{ name: 'switch_scoreboard.sv', src: 'lessons/8-traffic/3-switch_scoreboard.sv', edit: true }, { name: 'switch_vseq.sv', src: 'lessons/8-traffic/3-switch_vseq.sv' }],
    given: [...BENCH, ...AFTER],
    runs: [{ name: 'Good chip' }, { name: 'Chip A: loses packets', defines: { BUG_COLLISION: true } }, { name: 'Chip B: packets overtake', defines: { BUG_OVERTAKE: true } }],
    intro: `<p>A colleague’s scoreboard worked while the tests used one input and one output at a time. Last night’s test used all four ports, and now it reports errors. The designers looked for two hours and found nothing wrong with the chip. They’re right: this chip is good.</p>
<p>The scoreboard keeps one list. A packet that goes in is added at the end. A packet that comes out has to be the first one in the list.</p>`,
    spec: ['Every packet comes out <b>once</b>, at the output it asked for, with the same data.', 'Packets from the <b>same input</b> to the <b>same output</b> come out in the order they went in.', 'About all other packets, the switch promises <b>no order</b>.'],
    predict: { q: 'Why does the good chip get errors?', a: ['Packets get lost when both ports are busy', 'Packets come out in a different order than they went in, and the chip is allowed to do that', 'The monitors see the packets too late', 'Two packets have the same data, so the scoreboard mixes them up'], ok: 1,
      why: `Each input has a queue of its own, the two take turns at an output, and output 1 is slower than output 0. So a packet that went in later can come out earlier. The scoreboard demands one order for everything. The chip never promised that.` },
    task: `<p>Fix the scoreboard. It should accept every order the chip is allowed to use, and still catch the two broken chips. Chip A loses packets. On chip B, a packet sometimes overtakes an older one from the same input to the same output.</p>`,
    hints: ['Read the second promise again. Inside which group of packets is the order fixed? How many of those groups are there with two inputs and two outputs?', 'Keep one list for each pair of input and output: <code>packet expected[2][2][$];</code>. Then <code>expected[t.src][t.dst]</code> is the right list for a packet <code>t</code>, on its way in and on its way out.', 'In <code>check_phase</code>, <code>foreach (expected[src, dst])</code> visits all four lists.'],
    checks: ([good, A, B]) => {
      const bad = r => FS.runErrors(r).length, fatal = r => r.error || hung(r), g = FS.runErrors(good);
      return [
        ['The good chip passes', !fatal(good) && !g.length, good.error ? good.error.msg : `The good chip still gets ${g.length} error${g.length === 1 ? '' : 's'}. The first: ${first(good)}. Is that an order the switch promised?`],
        ['A chip that loses packets gets caught', !fatal(A) && bad(A) > 0, 'Chip A lost packets, and the scoreboard said nothing. After the last packet, something has to check that no list has anything left in it.'],
        ['A chip that swaps two packets of the same pair gets caught', !fatal(B) && bad(B) > 0, 'On chip B, a packet overtook an older one from the same input to the same output, and the scoreboard said nothing. If it accepts a packet from anywhere in a list, it can’t notice that. Within one pair, only the oldest packet may come out next.'],
      ];
    },
    wrong: [
      { why: 'searches the whole list for the same data', hit: 2, code: s => s.replace('    want = expected.pop_front();', '    begin\n      int at[$] = expected.find_first_index(x) with (x.data == t.data && x.src == t.src && x.dst == t.dst);\n      if (at.size() == 0) begin\n        `uvm_error("WRONG", "no such packet")\n        return;\n      end\n      want = expected[at[0]];\n      expected.delete(at[0]);\n    end') },
      { why: 'turns the error into a message', hit: 2, code: s => s.replace(/`uvm_error\("WRONG", (\$sformatf\("%s came out, expected.*?convert2string\(\)\))\)/, '`uvm_info("WRONG", $1, UVM_LOW)') },
      { why: 'one list for each output', hit: 0, code: s => s.replace('expected[$]', 'expected[2][$]').replace('expected.push_back', 'expected[t.dst].push_back').replace('expected.size() == 0', 'expected[t.dst].size() == 0').replace('expected.pop_front', 'expected[t.dst].pop_front').replace('expected.size() > 0', 'expected[0].size() + expected[1].size() > 0').replace('expected.size()))', 'expected[0].size() + expected[1].size()))') },
      { why: 'separate lists, but no check at the end', hit: 1, code: (s, a) => a.replace(/ *foreach \(expected[\s\S]*?src, dst\)\)\n/, '').replace(/if \(t\.data != want\.data\)\n.*\n/, '') },
    ],
    done: `<p>A scoreboard should be exactly as strict as the chip’s promises. Stricter, and it blames good chips. Looser, and it misses bugs.</p>
<p>So the question to ask is: which things does the chip keep in order? Make one list for each. Here that’s a pair of input and output. On other chips it’s an address, or an id that travels with each request.</p>
<p><b>At work</b>, scoreboards like the first one often survive for months, until someone adds a second sequence. When errors start the day the traffic changes, look at how the scoreboard matches before you call the designer. And after every fix like this, run it on a chip that you know is broken. A scoreboard that went silent looks the same as a chip that got better.</p>
<p><b>Break it on purpose:</b> delete the two lines in <code>write_out</code> that compare the data, and look at chip B.</p>`,
  });

  FS.lesson({
    id: 'switch-tapeout', ch: 8, n: 4, lend: true, sub: 'Seven chips, some broken. Make the traffic meet', title: 'Tape-out: the switch', kind: 'tapeout', bench: 'switch', bugs: ['COLLISION', 'CROSSED', 'OVERFLOW', 'DOUBLED', 'STARVED', 'MERGED'], budget: [160, 50],
    files: [{ name: 'switch_vseq.sv', src: 'lessons/8-traffic/4-switch_vseq.sv', edit: true }],
    given: [...BENCH, 'chips/switch/switch_scoreboard.sv', ...AFTER],
    intro: `<p>Seven versions of the switch are on the tray. At least one is good. The checker is written, it knows every promise below, and you can trust it. After your traffic, the test waits until the switch is quiet, and the checker reports every packet that never came out.</p>
<p>You write the <b>virtual sequence</b>. The one you start with uses one port at a time, and that’s how most of these bugs got past the last team.</p>`,
    spec: ['Every packet comes out <b>once</b>, at the output it asked for, with the same data. Packets from one input to one output stay in order.', 'Each input has a <b>queue</b> for 4 packets. When it’s full, <b>ready</b> is 0 and the driver waits.', 'When both inputs want the same output, they <b>take turns</b>. No packet waits more than 16 clock cycles to get in.', 'A packet that has to wait at one output never changes what happens at the other.', 'The listener at output 0 takes a packet every second clock cycle, the one at output 1 every fourth. An input can send one in every cycle.'],
    task: `<p>Make the two ports meet in every way you can think of, test the tray, then decide whether to ship. The task <code>burst</code> at the bottom of the file does the sending. Call it from <code>fork ... join</code>.</p>`,
    hints: ['Both ports to the same output, and both ports to different outputs, are two different situations. Try each. Then ask what changes when it goes on for a long time.', 'The checker measures waiting time, so an unfair switch only shows up when both ports fight for one output for longer than 16 cycles. Send at least 12 packets from each side.', 'Two bugs need a plan. In one, the data matters: what if both ports send the same bytes at the same time? In the other, one output is jammed: port 0 sends 10 packets to one output and, a little later, port 1 sends a few to the other. Try that with the outputs swapped too.'],
    short: start => ({ 'switch_vseq.sv': start['switch_vseq.sv'].replace(/ *burst\(in0, 4, 0\);[\s\S]*?burst\(in1, 4, 1\);.*\n/, '    fork burst(in0, 12, 0, 1); burst(in1, 12, 0, 1); join\n    #200;\n    fork burst(in0, 1, 0); burst(in1, 1, 1); join\n    #200;\n    fork burst(in0, 10, 1); begin #60; burst(in1, 3, 0); end join\n') }),
    done: `<p>Each port of this switch works well on its own. The bugs are in the places where traffic meets: the same output, the same moment, a full queue, a long wait. That’s why a chip with several ports needs a virtual sequence, and why testing the ports one by one says so little.</p>
<p>A list to go through for any chip where things share something: <b>same time, same target</b>. <b>Same time, different targets</b>. <b>One side stuck while the other goes on</b>. <b>Both sides busy for long</b>. <b>Both sides identical</b>.</p>
<p><b>At work</b>, the unfair arbiter is the one that slips through, because all the data is right. Ask what the longest allowed wait is. If nobody can tell you, you’ve found something before you’ve run a test.</p>`,
  });

  FS.FREE.push({ id: 'switch', title: 'Packet switch', chip: 'Switch', bench: 'switch', files: [{ name: 'switch_vseq.sv', src: 'chips/switch/switch_vseq.sv' }] });
}
