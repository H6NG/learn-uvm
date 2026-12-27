{
  const F = 'lessons/7-coverage/', mix = l => l.map(f => `chips/mixer/${f}.sv`);
  const SPEC = ['<b>MIX</b> a + b', '<b>MAX</b> the larger of a and b', '<b>MUTE</b> 0', '<b>INVERT</b> −a', 'The answer is then multiplied by <b>gain</b>, 0 to 7.',
    'A result above 127 becomes 127, and one below −128 becomes −128. Example: MIX 100, −20 is 80. At gain 1 the result is 80. At gain 2 it would be 160, so it’s 127.',
    'After 20 silent results (0) in a row, the chip switches its output off to save power. The next sound still has to come out as usual.'];
  const first = r => r.error?.msg ?? FS.runErrors(r).filter(l => !/\[WRONG\]/.test(l.text))[0]?.text ?? '', clean = r => !r.error && !first(r), found = r => FS.reports(r, 'WRONG').length > 0;
  const nice = n => n.replace(/auto\[(\w+)\]/g, '$1').replace(/^<(.*)>$/, '$1').split(',').join(' with '), holes = c => c.items.flatMap(i => i.bins.filter(b => b[1] < i.least).map(b => `${nice(b[0])} in ${i.name}`));
  const list = l => `${l.slice(0, 4).join('; ')}${l.length > 4 ? `; and ${l.length - 4} more` : ''}`, pct = c => `${c.pct.toFixed(1)}%`;

  FS.lesson({
    id: 'covergroup', ch: 7, n: 1, title: 'What did we even test?', sub: 'A green test on a broken chip, and a map of what it never tried', kind: 'code', bench: 'mixer', cover: true, random: true, defines: { BUG_SIGN_BLIND: true },
    files: [{ name: 'mixer_coverage.sv', src: F + '1-mixer_coverage.sv', edit: true }, { name: 'mixer_seq.sv', src: F + '1-mixer_seq.sv', edit: true }],
    given: mix(['mixer_item', 'mixer_driver', 'mixer_monitor', 'mixer_scoreboard', 'mixer_env', 'mixer_test', 'top']),
    intro: `<p>A new chip: a sound mixer. It takes two samples from −128 to 127 and gives one back. The testbench has the parts you know.</p>
<p>The scoreboard is correct and the test passes, but the chip is broken. A scoreboard only judges what it sees, so somebody has to ask: what did we try?</p>
<p><b>Coverage</b> answers that. You write down your questions in a <b>covergroup</b>. Each <b>coverpoint</b> in it watches one value and has a row of boxes, called <b>bins</b>. When a value comes by, its box gets a tick. Empty boxes are things you never tried.</p>
<p>The covergroup here lives in a <b>subscriber</b>, a component that listens to the monitor.</p>`,
    spec: SPEC,
    predict: { q: 'The covergroup already asks about the gain, and 40 commands with random gains go by. What will the log say about coverage?', a: ['100%, because every gain comes by', 'About half, because half of the questions are missing', '0%'], ok: 2,
      why: `A covergroup doesn’t watch anything by itself. It takes one look each time somebody calls its <code>sample</code> function, and nobody does that yet.` },
    task: `<ol><li>In <code>mixer_coverage.sv</code>, call <code>cg.sample(t)</code> in <code>write</code>. Then add two coverpoints: one for the mode, and one for a, with a box for negative values and a box for the rest.</li><li>Run, and open the Coverage tab. The boxes without a tick were never tried.</li><li>Change the sequence until every box has a tick.</li></ol>`,
    hints: ['A coverpoint on an enum gets one box per name, so the mode needs no list of bins. For a, you say which values share a box. The sequence never sends some modes and some values. Which part of it says so?', 'The coverpoints: <code>mode_cp: coverpoint t.mode;</code> and <code>a_cp: coverpoint t.a { bins negative = {[-128:-1]}; bins not_negative = {[0:127]}; }</code>. In the sequence, remove the <code>with { ... }</code> part, and send 100 items.'],
    checks: ([r]) => {
      const c = r.cover?.[0], n = FS.seen(r).length, its = c?.items ?? [], mode = its.find(i => i.bins.length === 4 && i.bins.every(b => /MIX|MAX|MUTE|INVERT/.test(b[0]))), sign = its.find(i => !i.cross && i !== mode && i.bins.length > 1 && !/gain/i.test(i.name) && i.bins.length !== 8);
      return [
        ['Every command is counted', n > 0 && c?.samples === n, !c ? 'The covergroup was never created.' : `The chip answered ${n} commands, and the covergroup was sampled ${c.samples} times.`],
        ['The covergroup asks about the mode and about the sign of a', !!mode && !!sign, !mode && !sign ? 'Both coverpoints are still missing.' : !mode ? 'There’s no coverpoint with one box for each of the four modes.' : 'There’s no coverpoint that separates negative values of a from the others.'],
        ['Every box has a tick', !!c && c.pct === 100, c ? `Coverage is ${pct(c)}. Still empty: ${list(holes(c))}.` : 'There’s no coverage to look at.'],
        ['The scoreboard catches the bug', found(r) && clean(r), first(r) || 'All answers were right, so the broken part of the chip still wasn’t tried. The map shows where you haven’t been.'],
      ];
    },
    wrong: [
      { why: 'the questions are there, but nobody samples', hit: 0, edits: (s, a) => ({ ...a, 'mixer_coverage.sv': a['mixer_coverage.sv'].replace('    cg.sample(t);\n', '') }) },
      { why: 'coverage is right, the traffic is still the old one', hit: 2, edits: (s, a) => ({ 'mixer_coverage.sv': a['mixer_coverage.sv'] }) },
      { why: 'better traffic, but no new questions', hit: 1, edits: (s, a) => ({ 'mixer_seq.sv': a['mixer_seq.sv'], 'mixer_coverage.sv': s['mixer_coverage.sv'].replace('// one line is missing here', 'cg.sample(t);') }) },
      { why: 'all modes, but still no negative samples', hit: 2, edits: (s, a) => ({ ...a, 'mixer_seq.sv': s['mixer_seq.sv'].replace('mode inside {MIX, MAX}; ', '') }) },
    ],
    done: `<p>The chip compares samples as if they had no sign, so MAX thinks −1 is larger than 5. The first test sent only quiet positive samples. It was green, and it had tried two modes out of four.</p>
<p>The scoreboard and the coverage do different jobs. The scoreboard says whether an answer is right. Coverage says whether the question was ever asked. You need both.</p>
<p>The covergroup is made with <code>new</code> in the constructor, and that’s the only place where it’s allowed. It counts what the monitor saw at the chip, not what the sequence planned to send.</p>
<p><b>At work</b>, somebody will ask “are we done?”, and the coverage report is a large part of the answer. A plan lists what has to be tried, and each line becomes a coverpoint or a cross. The next lesson shows what a cross is.</p>
<p><b>Break it on purpose:</b> delete <code>cg = new();</code> and read the message.</p>`,
  });

  FS.lesson({
    id: 'cross', ch: 7, n: 2, title: 'Holes in the map', sub: 'Every mode was tried and every gain was tried, but not together', kind: 'code', bench: 'mixer', cover: true, random: true, defines: { BUG_MUTE_HUM: true },
    files: [{ name: 'mixer_coverage.sv', src: F + '2-mixer_coverage.sv', edit: true }, { name: 'mixer_seq.sv', src: F + '2-mixer_seq.sv', edit: true }],
    given: mix(['mixer_item', 'mixer_driver', 'mixer_monitor', 'mixer_scoreboard', 'mixer_env', 'mixer_test', 'top']),
    intro: `<p>Another mixer, another bug. This test sends 250 commands. All 4 modes come by, all 8 gains, and results at both ends of the range. No error.</p>
<p>But some bugs only show up in a combination: one mode at one gain. A <b>cross</b> asks about combinations. It takes two coverpoints and makes one box for every pair, so 4 modes and 8 gains give 32 boxes.</p>
<p>The covergroup already has one cross, of the mode and the result. Look at its map after the run. Some of its boxes can never get a tick, whatever you send.</p>`,
    spec: SPEC,
    predict: { q: 'After this run, mode_cp and gain_cp are both at 100%. How many of the 32 pairs of mode and gain has the test tried?', a: ['All 32. If every mode and every gain was tried, so was every pair', 'You can’t tell from these two numbers', '12, because 4 + 8 = 12'], ok: 1,
      why: `Each coverpoint counts on its own. MUTE may have come by only at low gains, and gain 7 only in other modes. Both rows are full, and still nobody has tried MUTE at gain 7. Only a cross can tell you.` },
    task: `<ol><li>In <code>mixer_coverage.sv</code>, add a cross of <code>mode_cp</code> and <code>gain_cp</code>. Call it <code>mode_gain</code>.</li><li>In <code>mode_result</code>, tell the covergroup to ignore the two pairs that can’t happen. The spec says which: what can MUTE give?</li><li>Change the sequence so that it reaches the holes. All boxes need a tick.</li></ol>`,
    hints: ['Use <code>ignore_bins</code> only for what’s impossible, never for what’s missing. MUTE always gives 0, so it can’t give −128 or 127. For the holes in <code>mode_gain</code>, look at which row they’re in, and then at the constraint in the sequence.', 'The cross: <code>mode_gain: cross mode_cp, gain_cp;</code>. The ignored pairs go in curly brackets behind the other cross: <code>ignore_bins mute_ends = binsof(mode_cp) intersect {MUTE} && binsof(result_cp) intersect {-128, 127};</code>. In the sequence, add a loop that sends MUTE with <code>gain == g</code> for g from 0 to 7.'],
    checks: ([r]) => {
      const c = r.cover?.find(c => c.group === 'cg') ?? r.cover?.[0], xs = c?.items.filter(i => i.cross) ?? [], mg = xs.find(i => i.bins.length > 12) ?? null, mr = xs.find(i => i.bins.length <= 12) ?? null, h = c ? holes(c) : [], k = mr?.bins.length, keep = mr?.bins.some(b => /MUTE/.test(b[0]) && /middle/.test(b[0]));
      return [
        ['There’s a cross with all 32 pairs of mode and gain', mg?.bins.length === 32, mg ? `The cross has ${mg.bins.length} boxes. All 32 pairs can happen, so none may be left out.` : 'The covergroup has no cross with 32 boxes yet.'],
        ['The impossible pairs are ignored, and nothing else', k === 10 && keep, !mr ? 'The cross of mode and result is gone.' : k === 12 ? 'mode_result still has all 12 boxes. Two of them can never get a tick.' : `mode_result has ${k} boxes left. Of the 12 pairs, exactly 2 are impossible: MUTE with −128 and MUTE with 127.`],
        ['Every box has a tick', !!c && c.pct === 100, c ? `Coverage is ${pct(c)}. Still empty: ${list(h)}.` : 'There’s no coverage to look at.'],
        ['The scoreboard catches the bug', found(r) && clean(r), first(r) || 'All answers were right. The bug is still in a pair of mode and gain that you haven’t sent.'],
      ];
    },
    wrong: [
      { why: 'ignores the holes instead of filling them', hit: 0, edits: (s, a) => ({ 'mixer_coverage.sv': a['mixer_coverage.sv'].replace('mode_gain: cross mode_cp, gain_cp;', 'mode_gain: cross mode_cp, gain_cp { ignore_bins skip = binsof(mode_cp) intersect {MUTE} && binsof(gain_cp) intersect {[4:7]}; }') }) },
      { why: 'ignores everything with MUTE', hit: 1, edits: (s, a) => ({ ...a, 'mixer_coverage.sv': a['mixer_coverage.sv'].replace(' && binsof(result_cp) intersect {-128, 127}', '') }) },
      { why: 'finds the holes, but doesn’t change the traffic', hit: 2, edits: (s, a) => ({ 'mixer_coverage.sv': a['mixer_coverage.sv'] }) },
      { why: 'keeps the impossible pairs', hit: 1, edits: (s, a) => ({ ...a, 'mixer_coverage.sv': a['mixer_coverage.sv'].replace(/ \{\n      ignore_bins.*\n    \}/, ';') }) },
    ],
    done: `<p>MUTE at gain 7 gives 1 instead of 0. The person who wrote the sequence thought that gain doesn’t matter when the sound is off, so MUTE was never turned up. The chip’s designer probably thought the same.</p>
<p>Filling the last boxes is called <b>closing coverage</b>. Random traffic fills most of the map for free. For the rest, you aim: find the row with the holes, find the constraint that keeps you out, and send exactly what’s missing.</p>
<p><code>ignore_bins</code> removes a box from the count. If a box should be impossible, <code>illegal_bins</code> goes further and reports an error when it’s hit.</p>
<p><b>At work</b>, every ignored box needs a reason that comes from the spec, and a colleague will ask for it in review. “We couldn’t reach it” isn’t a reason. Keep crosses small, too: three coverpoints with 20 bins each make 8,000 boxes, and nobody will ever fill those.</p>
<p><b>Break it on purpose:</b> turn <code>ignore_bins</code> into <code>illegal_bins</code> and swap 127 for 0. Now the normal answer of MUTE is declared illegal, and the run reports it.</p>`,
  });

  FS.lesson({
    id: 'broken-coverage', ch: 7, n: 3, broken: true, title: 'Broken bench: coverage that lies', sub: 'A report that looks too good for 12 commands', kind: 'code', bench: 'mixer', cover: true, random: true,
    files: [{ name: 'mixer_coverage.sv', src: F + '3-mixer_coverage.sv', edit: true }, { name: 'mixer_seq.sv', src: F + '3-mixer_seq.sv' }, { name: 'mixer_driver.sv', src: F + '3-mixer_driver.sv' }, { name: 'mixer_env.sv', src: F + '3-mixer_env.sv' }],
    given: mix(['mixer_item', 'mixer_monitor', 'mixer_scoreboard', 'mixer_test', 'mixer_if', 'top']),
    intro: `<p>A colleague is proud: his first test sends only 12 commands, and the coverage report already looks great. He wants to stop here.</p>
<p>His covergroup has one cross, with a box for each of the 32 pairs of mode and gain. The coverage component doesn’t listen to the monitor. It looks at the chip’s wires itself.</p>
<p>The sequence sends MIX and MAX at gains 1 to 3, nothing else.</p>`,
    spec: SPEC,
    predict: { q: 'Before you run it: how many of the 32 boxes will have a tick?', a: ['At most 6, because 2 modes and 3 gains make 6 pairs', '12, one for each command', 'All of them, or nearly all'], ok: 2,
      why: `It should be at most 6, and the report says something else. So the covergroup is counting things that the sequence never sent. When a coverage number is better than the traffic can explain, the number is wrong.` },
    task: `<p>Find out what gets counted, and fix the coverage so that it counts each command the chip takes, once. Leave the 32 boxes as they are.</p>`,
    hints: ['Open the Waves tab and look at <code>mode</code> and <code>gain</code> between two commands. Then look at when the coverage component calls <code>sample</code>.', 'The driver puts random values on the wires while nothing is being sent. The chip ignores them, because it only looks when <code>valid</code> is 1. Your coverage has to follow the same rule.'],
    checks: ([r]) => {
      const c = r.cover?.[0], seen = FS.seen(r), want = new Set(seen.map(f => `${f.mode} ${f.gain}`)), x = c?.items.find(i => i.cross && i.bins.length === 32), got = new Set((x?.bins ?? []).filter(b => b[1]).map(b => `${b[0].match(/MIX|MAX|MUTE|INVERT/)?.[0]} ${b[0].match(/[0-7](?=\D*$)/)?.[0]}`)), at = g => g.replace(' ', ' at gain '), ghost = [...got].filter(g => !want.has(g)), miss = [...want].filter(g => !got.has(g));
      return [
        ['One sample for each command', seen.length === 12 && c?.samples === 12, `The chip took ${seen.length} commands, and the covergroup was sampled ${c?.samples ?? 0} times.`],
        ['Only pairs that the chip was really asked for have a tick', !!x && !ghost.length && !miss.length, !x ? 'The cross with its 32 boxes is gone.' : ghost.length ? `${ghost.length} boxes have a tick although the chip never got such a command, for example ${at(ghost[0])}.` : miss.length ? `${miss.length} pairs that the chip did get have no tick, for example ${at(miss[0])}.` : ''],
        ['The run has no errors', clean(r) && !found(r), first(r) || 'The scoreboard reported wrong answers.'],
      ];
    },
    wrong: [
      { why: 'only leaves out the reset', hit: 0, code: s => s.replace('      cg.sample();', '      if (!vif.rst) cg.sample();') },
      { why: 'samples when the answer comes, one clock edge too late', hit: 1, code: s => s.replace('      cg.sample();', '      if (vif.done) cg.sample();') },
      { why: 'doesn’t sample at all', hit: 0, code: s => s.replace('      cg.sample();', '') },
    ],
    done: `<p>Coverage dropped from 100% to about 35%, and that’s the honest number. The covergroup was sampled at every clock edge, so it also counted the noise that the driver puts on the wires between commands. The chip never took any of it.</p>
<p>The safest place for coverage is behind the monitor, as in the first two lessons. The monitor has already worked out what the chip took. If you look at the wires yourself, use the same condition as the chip.</p>
<p>The same lie comes in other forms. Coverage that’s sampled in the sequence counts commands that may never reach the chip. A covergroup that nobody samples at least looks wrong, because it stays at 0%.</p>
<p><b>At work</b>, compare the number of samples with the number of commands before you trust a coverage report. If a report looks too good early in a project, check that first.</p>
<p><b>Break it on purpose:</b> sample when <code>vif.done</code> is 1. The number of samples is right, and the boxes are still wrong. Why?</p>`,
  });

  FS.lesson({
    id: 'mixer-tapeout', ch: 7, n: 4, lend: true, title: 'Tape-out: the mixer', sub: 'Seven chips and a coverage map. Fill it, then ask what it forgot', kind: 'tapeout', bench: 'mixer', cover: true, budget: [250, 80],
    bugs: ['LOUD_WRAP', 'SIGN_BLIND', 'MUTE_HUM', 'LOWEST_NOTE', 'STILL_FLIPPED', 'LATE_SLEEPER'],
    files: [{ name: 'mixer_seq.sv', src: F + '4-mixer_seq.sv', edit: true }, { name: 'mixer_coverage.sv', src: F + '4-mixer_coverage.sv', edit: true }],
    given: mix(['mixer_item', 'mixer_driver', 'mixer_monitor', 'mixer_scoreboard', 'mixer_env', 'mixer_test', 'top']),
    intro: `<p>Seven versions of the mixer are on the tray. At least one is good.</p>
<p>The scoreboard is ours and you can trust it. The coverage is ours too: it asks about modes, gains, special values of a, the ends of the range, and which mode came after which. After each test, pick a chip and open the Coverage tab to see what your traffic has reached.</p>
<p>You write the sequence. You can also add questions to the covergroups.</p>`,
    spec: SPEC,
    task: `<p>The sequence you start with sends 10 quiet MIX commands. Fill the map, test the tray, then decide whether to ship.</p>`,
    hints: ['Start with 200 commands without any constraints, and look at the map. The boxes that stay empty tell you what to aim at.', 'Some values of a are rare: random traffic hits −128 once in 256 tries. Send them on purpose, in every mode, at a gain other than 0.', 'Is the map full, and does more than one chip still pass? Then read the spec again, line by line, and look for the covergroup’s question about each line. One line has none.'],
    short: s => { const one = (n, w) => `repeat (${n}) begin req = mixer_item::type_id::create("req"); start_item(req); if (!req.randomize() with { ${w} }) \`uvm_error("SEQ", "no") finish_item(req); end\n`; return { 'mixer_seq.sv': s['mixer_seq.sv'].replace(/repeat \(10\)[\s\S]*?\n    end\n/, one(1, 'mode == MIX; a == 100; b == 100; gain == 1;') + one(1, 'mode == INVERT; a == -128; gain == 1;') + one(1, 'mode == MAX; a == 20; b == 10; gain == 1;') + one(1, 'mode == MAX; a == -5; b == 5; gain == 1;') + one(20, 'mode == MUTE; gain == 0;') + one(1, 'mode == MIX; a == 5; b == 5; gain == 1;') + one(1, 'mode == MUTE; gain == 7;')) }; },
    done: `<p>One bug got past a full map. The spec says that the output switches off after 20 silent results, and no covergroup asked about it. 100% means that everything on your list was tried. It says nothing about what’s missing from the list, and it never says that an answer was right. That’s the scoreboard’s job.</p>
<p>The cure is to go through the spec line by line and ask, for each line: which box gets a tick when this has been tried? In the answer, that’s a coverpoint on the number of silent results before a sound.</p>
<p><b>At work</b>, that list is called the <b>verification plan</b>, or testplan, and people review it before anyone writes a test. When a bug escapes, the first question is which line of the plan should have caught it.</p>
<p><b>Break it on purpose:</b> take the long silence out of your sequence, keep the coverpoint for it, and see how the map now shows the gap.</p>`,
  });

  FS.FREE.push({ id: 'mixer', title: 'Sound mixer', chip: 'Mixer', bench: 'mixer', files: [{ name: 'mixer_seq.sv', src: 'chips/mixer/mixer_seq.sv' }] });
}
