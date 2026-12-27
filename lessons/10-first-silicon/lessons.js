{
  const FILES = ['uart_item', 'uart_seq', 'uart_driver', 'uart_monitor', 'uart_scoreboard', 'uart_env', 'uart_test'], see = (id, text) => `<a href="#/lesson/${id}">${text}</a>`;
  FS.lesson({
    id: 'uart-tapeout', ch: 10, n: 1, title: 'Tape-out: the UART', sub: 'Nine chips and seven empty files. You write the whole testbench', kind: 'tapeout', bench: 'uart', whole: true, timeout: '2ms',
    bugs: ['BACKWARDS', 'SEVEN_BITS', 'BLIND_STOP', 'SHORT_STOP', 'HASTY_READY', 'LATE_SAMPLE', 'FALSE_START', 'CROSSTALK'],
    files: FILES.map(f => ({ name: f + '.sv', src: `lessons/10-first-silicon/${f}.sv`, edit: true, sol: `chips/uart/${f}.sv` })),
    given: ['chips/uart/uart_types.sv', 'chips/uart/uart_if.sv', 'chips/uart/uart_pkg.sv', 'chips/uart/top.sv'],
    intro: `<p>A <b>UART</b> sends bytes over a single wire, one bit after the other, and listens on a second wire for bytes coming back. There’s one in almost every chip.</p>
<p>Nine of them are on the tray. At least one is good. You get the description below, the interface and the top module. The other files hold a comment and nothing else. You write the whole testbench.</p>
<p>This can take an hour or much longer, and that’s normal. Your code is saved as you type, so you can stop and come back. Build it in small steps, and run after each one:</p>
<ol><li><b>One byte out.</b> Item, sequence, driver, agent, environment, test. Find your byte on <code>tx</code> in the waves.</li>
<li><b>Watch it.</b> A monitor that turns the wiggles on <code>tx</code> back into a byte and prints it.</li>
<li><b>Check it.</b> A scoreboard that compares what went in with what came out. Then send many bytes, with every parity setting.</li>
<li><b>The other direction.</b> A driver that sends frames to <code>rx</code>, and the same kind of check.</li>
<li><b>Get nasty.</b> Read the description again. For each sentence, ask what would break it, and whether your testbench would notice.</li></ol>`,
    spec: [
      '<b>Frame</b> A start bit (0), 8 data bits with the lowest bit first, a parity bit if parity is on, and a stop bit (1). Between frames the line stays at 1.',
      '<b>Timing</b> Every bit lasts 4 clocks, the stop bit too. On <code>tx</code> this is exact.',
      '<b>parity</b> NONE: there’s no parity bit. EVEN: the parity bit makes the number of ones in data and parity bit together even. ODD: it makes that number odd. The setting may only change while both lines are quiet and no byte is waiting.',
      '<b>Sending</b> The chip takes <code>tx_data</code> on a clock edge where <code>tx_valid</code> and <code>tx_ready</code> are both 1. It can hold one more byte while a frame is on its way. That byte’s start bit then follows directly after the stop bit. Every byte it takes goes out once, in order.',
      '<b>Receiving</b> For each frame on <code>rx</code>, <code>rx_valid</code> is 1 for one clock, a few clocks after the stop bit. In that clock <code>rx_data</code>, <code>parity_error</code> and <code>frame_error</code> belong to that frame.',
      '<b>Damaged frames</b> are delivered too. <code>parity_error</code> is 1 if the parity bit was wrong, <code>frame_error</code> if the stop bit was 0. After a stop bit of 0, <code>rx</code> has to be 1 for at least 4 clocks before the next start bit.',
      '<b>Untidy lines</b> The start bit’s first edge sets the time. Every later edge of the frame may come 1 clock early or 1 clock late, and the chip still reads the right value.',
      '<b>Glitches</b> A low pulse of 1 clock on a quiet <code>rx</code> isn’t a start bit. The chip ignores it, if at least 4 clocks of 1 follow.',
      '<b>Both ways</b> Sending and receiving work at the same time, and neither changes the other.',
      '<b>Reset</b> <code>top.sv</code> holds <code>rst</code> at 1 for the first two clock edges. Send nothing before it falls.',
    ],
    task: `<p>Fill the seven files, test the tray, and ship only the good chips. Report each problem with <code>\`uvm_error</code>. On the tray, any error counts as “this chip has a bug”, so a chip that follows the description must never get one.</p>
<p>The class <code>uart_test</code> has to keep its name, because <code>top.sv</code> starts it. All other names are yours. The virtual interface is in <code>config_db</code> for everyone, under the name <code>"vif"</code>.</p>`,
    hints: [
      `<b>One byte out.</b> The item needs one random field for the data (${see('items', 'items')}). A sequence sends it. The driver has the same shape as the ALU’s: set <code>tx_valid</code> and <code>tx_data</code>, wait for a clock edge with <code>tx_ready</code> at 1, then take <code>tx_valid</code> away (${see('driver', 'the driver')}). Sequencer and driver go into an agent (${see('agent', 'agents')}). The test needs an objection, and about 100 extra clocks after the sequence so that the last frame gets out (${see('phases', 'phases')}).`,
      `<b>Watch tx.</b> Wait for a clock edge where <code>tx</code> is 0. That’s the first of the start bit’s 4 clocks. Two edges later you’re in the middle of the start bit, and every 4 edges after that you’re in the middle of the next bit. Put the data bits together with the lowest first, print the byte, and broadcast it when it looks right (${see('monitor', 'monitors')}).`,
      `<b>Check it.</b> A second monitor reports each byte the chip takes. The scoreboard then has two inputs. Write <code>\`uvm_analysis_imp_decl(_sent)</code> above the class: it makes a class <code>uvm_analysis_imp_sent</code>, which calls <code>write_sent()</code>. Keep the bytes in a queue and compare the oldest one with each frame on <code>tx</code> (${see('scoreboard', 'scoreboards')}, and ${see('broken-order', 'one with two inputs')}). In <code>check_phase</code>, report what’s left in the queue, because a lost byte never shows up as a wrong one.`,
      `<b>Parity.</b> Let the test get the virtual interface too. It sets <code>vif.parity</code>, waits a clock, runs the sequence, waits until the line is quiet, and does the same for the next setting. The monitor reads one bit more when parity is on and checks it. <code>^data</code> is 1 when the number of ones is odd.`,
      `<b>The other direction.</b> A second driver sets <code>rx</code> to each bit of a frame for 4 clocks. The far end and the byte side each need a monitor, and the scoreboard gets two more inputs. The monitor you wrote for <code>tx</code> can watch <code>rx</code> as well, if a flag tells it which line to read. Give this side its own agent.`,
      `<b>Both at once.</b> Start one sequence on each sequencer inside <code>fork ... join</code>, from the test or from a virtual sequence (${see('virtual-seq', 'virtual sequences')}). Give each item a random number of clocks to wait first, often 0. Then the two directions meet at every possible moment, and some bytes follow each other without a pause.`,
      `<b>Damage on purpose.</b> Give the item random bits for a wrong parity bit and a stop bit of 0, and make them rare. The constraint <code>bad_stop dist { 0 := 5, 1 := 1 };</code> gives 0 five times as often as 1 (${see('constraints', 'constraints')}). The monitor on <code>rx</code> works out which flags should rise, and the scoreboard compares them with <code>parity_error</code> and <code>frame_error</code>.`,
      `<b>Exact timing.</b> A monitor that only looks at the middle of each bit can’t tell whether a bit on <code>tx</code> lasts 4 clocks or 3. Look at all 4 clocks of each bit and report one that changes in between.`,
      `<b>Untidy lines.</b> The last two sentences to test are about <code>rx</code>. Send a 1-clock low pulse before some frames, and expect nothing from it. Move each edge after the start by −1, 0 or +1 clocks. A bit then lasts 4 clocks, plus the shift of the edge after it, minus the shift of the edge before it.`,
    ],
    done: `<p>You read a description, planned a testbench and built it from an empty page, and it told good chips from broken ones. That’s the job.</p>
<p>These bugs asked for different things. Some fell to any random byte. The rest needed a monitor that measures time, frames that break the rules, a line that isn’t tidy, or both directions at once. The code came from the description, and so did the ideas about where to look.</p>
<h3>Run the same files on a real simulator</h3>
<p><b>Download the files</b> gives you a zip with your code, the chip and a script. To run it with Verilator, which is free, you need:</p>
<ul><li><b>Verilator</b> 5.052 or newer, and a C++ compiler</li><li><b>z3</b>, the program Verilator calls to solve your constraints</li><li>a copy of the <b>UVM 2020 source that Verilator supports</b>: the branch <code>uvm-2020-3.2-vlt</code> of <code>github.com/chipsalliance/uvm-verilator</code></li></ul>
<p>Unzip the files, open a terminal in that folder, and give the script the path to the <code>src</code> folder of the UVM copy:</p>
<pre>UVM_HOME=/path/to/uvm-verilator/src sh run.sh</pre>
<p>Building takes a minute or more, because the real UVM library is large. The run itself takes seconds. The random numbers differ from the ones here, but the good chip should still get <code>UVM_ERROR : 0</code>. For a broken chip, add <code>+define+BUG_SHORT_STOP</code> to the <code>verilator</code> line in <code>run.sh</code>. The names of all eight are in <code>uart.sv</code>.</p>
<p>For Questa, VCS or Xcelium, <code>README.txt</code> in the zip lists the files in the right order and the settings they need. These tools bring their own UVM library.</p>
<h3>What you can do now</h3>
<p>You can write items, sequences, drivers, monitors, scoreboards and coverage, box them into agents, change them through the factory and model registers. You also know what it looks like when each of them goes wrong.</p>
<p>This course left out some things you’ll meet at work: assertions, callbacks, TLM 2 and reaching registers through the back door. They build on what you know now.</p>
<p><b>At work</b>, the first day on a new block looks like this one: a description, some RTL and an empty folder. Start with one item going in and one coming out, and keep it running from then on.</p>
<p><b>Break it on purpose:</b> weaken one thing in your testbench. Wait 100 clocks between bytes, send no damaged frames, or use only one parity setting. Test the tray again and see which bug gets through. That tells you what each part is for.</p>`,
  });
  FS.FREE.push({ id: 'uart', title: 'UART', chip: 'UART', bench: 'uart', files: ['uart_seq.sv', 'uart_test.sv'].map(name => ({ name, src: 'chips/uart/' + name })) });
}
