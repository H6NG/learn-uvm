FS.lesson({
  id: 'alu-tapeout', ch: 3, n: 5, lend: true, sub: 'Six chips, some broken. Write the traffic, then decide what to ship', title: 'Tape-out: the ALU', kind: 'tapeout', bench: 'alu', bugs: ['LOST_CARRY', 'TWINS', 'FAR_CORNER', 'LEFTOVERS', 'TIRED'], budget: [300, 100],
  files: [{ name: 'alu_seq.sv', src: 'lessons/3-T-alu/alu_seq.sv', edit: true, sol: 'lessons/3-T-alu/alu_seq.solution.sv' }],
  given: ['chips/alu/alu_item.sv', 'chips/alu/alu_driver.sv', 'chips/alu/alu_monitor.sv', 'chips/alu/alu_scoreboard.sv', 'chips/alu/alu_env.sv', 'chips/alu/alu_test.sv', 'chips/alu/top.sv'],
  intro: `<p>Six versions of the ALU are on the tray. At least one is good. The rest have a bug, and nobody tells you how many.</p>
<p>The checker is already written and you can trust it. But a checker only judges what it sees, so everything depends on what you send. Your <b>sequence</b> decides that.</p>`,
  spec: ['<b>ADD</b> a + b', '<b>SUB</b> a − b', '<b>MUL</b> a × b, takes 3 cycles', '<b>SHL</b> a shifted left by the low 3 bits of b', '<b>XOR</b> a ^ b'],
  task: `<p>The sequence you start with sends 10 additions of small numbers. Make it nastier, test the tray, then decide whether to ship.</p>`,
  hints: ['Delete the <code>with { ... }</code> part and send more items. Now every operation and every value can happen. Which chips does that catch?', 'Pure luck is slow on rare cases. Add a second <code>repeat</code> loop that aims at them, with constraints such as <code>a == b</code>, or <code>a inside {0, 255}</code>.', 'Some bugs depend on history. What if the same operation runs 20 times in a row? What if a SHL comes right after a MUL, or the other way round?'],
  short: start => { const one = (n, w) => `repeat (${n}) begin req = alu_item::type_id::create("req"); start_item(req); if (!req.randomize() with { ${w} }) \`uvm_error("SEQ", "no") finish_item(req); end\n`; return { 'alu_seq.sv': start['alu_seq.sv'].replace(/repeat \(10\)[\s\S]*?\n    end\n/, one(20, 'op == ADD; a > 200; b > 200;') + one(1, 'op == SUB; a == b;') + one(1, 'op == MUL; a == 255; b == 255;') + one(1, 'op == SHL; b == 1;')) }; },
  done: `<p>Three habits caught those bugs, and they work on any chip: <b>random</b> traffic for the bugs you didn’t think of, <b>constraints</b> aimed at the corners, and <b>long runs and pairs</b> for the bugs that need history.</p>
<p>You trusted a borrowed checker here. In chapter 4 it’s the other way round: the traffic is given, and you write the checker.</p>`,
});
FS.FREE.push({ id: 'alu', title: 'ALU', chip: 'ALU', bench: 'alu', files: [{ name: 'alu_seq.sv', src: 'lessons/3-T-alu/alu_seq.solution.sv' }] });
