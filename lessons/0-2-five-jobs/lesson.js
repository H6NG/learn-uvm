FS.lesson({
  id: 'five-jobs', ch: 0, n: 2, sub: 'What every testbench does, and the check that’s missing from this one', title: 'The five jobs', kind: 'code', bench: 'fifo',
  files: [{ name: 'tb.sv', src: 'lessons/0-2-five-jobs/tb.sv', edit: true, sol: 'lessons/0-2-five-jobs/tb.solution.sv' }], given: ['chips/fifo/fifo.sv'],
  runs: [{ name: 'Broken chip', defines: { BUG_OVERWRITE: true } }, { name: 'Good chip', defines: {} }],
  intro: `<p>Let’s have code do what you just did by hand. This testbench pushes and pops at random for 1,000 clock cycles, on the same broken chip.</p>`,
  predict: { q: 'Run it as it is, and it reports no problem at all. Why?', a: ['The bug only shows up when a person looks', '1,000 cycles is too few to hit the bug', 'Nothing in the code compares dout with the right answer'], ok: 2,
    why: `The broken chip did misbehave, hundreds of times. The testbench created inputs, drove them and even kept a list of what should be inside. It never compared that list with <code>dout</code>. A testbench without a check passes every chip.` },
  task: `<p>Add the missing check where the comment says <b>CHECK</b>. The list <code>expected</code> holds what should be inside the FIFO, oldest first.</p><p>When the list isn’t empty and <code>dout</code> differs from its first value, report it with <code>$error(...)</code>.</p>`,
  hints: ['The oldest value is <code>expected[0]</code>. The number of values is <code>expected.size()</code>. Only look at <code>expected[0]</code> when the size is above 0.', 'You need an <code>if</code> with two parts joined by <code>&&</code>. Use <code>!==</code> to compare, because it also notices unknown (x) bits.'],
  checks: rs => [
    ['Your check catches the broken chip', FS.runErrors(rs[0]).length > 0, 'The broken chip ran without a single $error.'],
    ['Your check stays quiet on the good chip', !rs[1].error && FS.runErrors(rs[1]).length === 0, 'The good chip set off your check. A false alarm wastes as much time as a missed bug.'],
  ],
  wrong: [ // common wrong answers, used by the tests
    { why: 'compares without looking at the size', hit: 1, code: s => s.replace('// Your code goes here.', 'if (dout !== expected[0]) $error("bad");') },
    { why: 'compares the wrong way round', hit: 1, code: s => s.replace('// Your code goes here.', 'if (expected.size() > 0 && dout === expected[0]) $error("bad");') },
  ],
  done: `<p>Your testbench now does all five jobs. UVM has a named part for each one, and that is most of what UVM is:</p>
<table><thead><tr><th>Job</th><th>In this file</th><th>In UVM</th></tr></thead><tbody>
<tr><td>Create</td><td>$urandom_range</td><td>sequence</td></tr><tr><td>Drive</td><td>push = ...</td><td>driver</td></tr><tr><td>Watch</td><td>reading the pins</td><td>monitor</td></tr><tr><td>Check</td><td>your if</td><td>scoreboard</td></tr><tr><td>Measure</td><td>cycles++</td><td>coverage</td></tr></tbody></table>
<p>Here all five are tangled together in one block. UVM keeps them apart, so you can swap or reuse one without touching the others.</p>`,
});
