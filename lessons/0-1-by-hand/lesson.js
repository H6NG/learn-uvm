FS.lesson({
  id: 'by-hand', ch: 0, n: 1, sub: 'Push buttons on a chip until you catch its bug by eye', title: 'Be the testbench', kind: 'hand', bug: 'OVERWRITE',
  intro: `<p>This chip is a FIFO: a queue in hardware. Values come out in the order they went in, and it holds 4 of them.</p>
<p>Somewhere inside is a bug. You can’t open the chip. You can only set its input pins, let the clock tick, and look at what comes out.</p>`,
  spec: ['<b>Push</b> adds a value at the back. When the FIFO is full, a push is ignored.', '<b>Pop</b> removes the oldest value. When it is empty, a pop is ignored.', '<b>dout</b> always shows the oldest value inside.', '<b>count</b> is how many values are inside. <b>full</b> and <b>empty</b> follow from it.'],
  task: 'Play with the chip until its pins break one of these rules. Then press “That’s a bug”.',
  nudge: ['Chips usually go wrong at the edges. What are the edges of a queue?', 'Fill it up. Then do something a careful person wouldn’t.', 'Push 5 values without popping, and watch dout on the fifth.'],
  done: `<p>That’s verification: you knew the rules, tried something, and noticed that the answer was wrong.</p>
<p>Notice what it took. You had to remember which values went in, in which order, and compare them with dout on every tick. That works for ten ticks. Real chips need millions.</p>`,
});
