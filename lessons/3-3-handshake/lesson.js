FS.lesson({
  id: 'handshake', ch: 3, n: 3, sub: 'How a driver and a sequence take turns, and what happens when one forgets', title: 'The handshake', kind: 'code', bench: 'alu', defines: { TIMEOUT: '300ns' },
  files: [{ name: 'alu_driver.sv', src: 'lessons/3-3-handshake/alu_driver.sv', edit: true, sol: 'lessons/3-3-handshake/alu_driver.solution.sv' }, { name: 'alu_seq.sv', src: 'lessons/3-3-handshake/alu_seq.sv' }],
  given: ['chips/alu/alu_item.sv', 'chips/alu/alu_monitor.sv', 'chips/alu/alu_scoreboard.sv', 'chips/alu/alu_env.sv', 'chips/alu/alu_test.sv', 'chips/alu/top.sv', 'chips/alu/alu.sv'],
  intro: `<p>This is a real UVM testbench for a small calculator chip. Three parts handle the sending:</p>
<ul><li>The <b>sequence</b> decides what to send. Here: ADD 1, 10, then ADD 2, 10, up to ADD 8, 10.</li><li>The <b>driver</b> knows how to move the chip’s wires.</li><li>The <b>sequencer</b> sits between them and passes along one item at a time.</li></ul>
<p>The driver asks for an item with <code>get_next_item</code>, plays it on the wires, then has to say that it’s finished. This driver never says it.</p>`,
  predict: { q: 'What will the chip see?', a: ['Nothing at all', 'ADD 1, 10 once, then silence', 'ADD 1, 10 again and again', 'All 8 commands, as usual'], ok: 2,
    why: `<code>get_next_item</code> only looks at the waiting item. It doesn’t take it away. So the second call finds the same item still there. The sequence, meanwhile, is stuck inside <code>finish_item</code>, waiting to hear that its first item is done.` },
  task: `<p>Add the missing call to the driver, so all 8 commands reach the chip, once each.</p>`,
  hints: ['The driver talks to the sequencer through <code>seq_item_port</code>. You already use it to ask for an item.', 'After <code>drive(req)</code>, tell the sequencer that the item is done. The call takes no arguments.'],
  checks: ([r]) => {
    const seen = r.trace.filter(e => e.k === 'broadcast').map(e => e.a[1].f.a), all = '1,2,3,4,5,6,7,8', once = seen.join() === all;
    return [
      ['The chip gets all 8 commands, once each', once, seen.length === 0 ? 'The run stopped before the chip could answer anything.' : new Set(seen).size === 1 ? `The chip got ADD ${seen[0]}, 10 over and over (${seen.length} times).` : `The chip got: ${seen.slice(0, 12).join(', ')}${seen.length > 12 ? ' ...' : ''}.`],
      ['UVM reports no errors', !r.error && FS.runErrors(r).length === 0, r.log.some(l => /SQRBADITMDN/.test(l.text)) ? 'item_done was called when no item was open. Each get_next_item needs exactly one item_done.' : r.log.some(l => /PH_TIMEOUT/.test(l.text)) ? 'The test never finished, so its timeout stopped it.' : 'Open the log to see what UVM complained about.'],
    ];
  },
  wrong: [
    { why: 'item_done before get_next_item', hit: 1, code: s => s.replace('seq_item_port.get_next_item(req);', 'seq_item_port.item_done();\n      seq_item_port.get_next_item(req);') },
    { why: 'item_done after the loop', hit: 0, code: s => s.replace('      // one call is missing here\n    end', '    end\n    seq_item_port.item_done();') },
    { why: 'item_done twice', hit: 1, code: s => s.replace('// one call is missing here', 'seq_item_port.item_done();\n      seq_item_port.item_done();') },
  ],
  done: `<p>This is the conversation at the heart of every UVM testbench:</p><ol><li>The driver calls <code>get_next_item</code> and waits.</li><li>The sequencer picks a sequence. Its <code>start_item</code> returns.</li><li>The sequence fills in the item and calls <code>finish_item</code>.</li><li>The driver gets the item and plays it.</li><li>The driver calls <code>item_done</code>. The sequence’s <code>finish_item</code> returns.</li></ol>
<p><b>At work</b>, look for this line in the log: <code>Get_next_item called twice without item_done or get in between</code>. Now you know what it means.</p>
<p><b>Break it on purpose:</b> call <code>item_done()</code> twice, or move it above <code>drive(req)</code>, and run again.</p>`,
});
