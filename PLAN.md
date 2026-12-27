# First Silicon: an offline game for learning UVM

Plan, 26 December 2026. All 40 lessons are built. What is left is at the end.

"First Silicon" is a working title. It's what engineers call the first chips back from the factory, and verification exists to make sure those chips work.

## What you'll get

One HTML file. You double-click it and it opens in your browser, even with the Wi-Fi off. Inside are a small SystemVerilog simulator, a path of short lessons, and chips with bugs hidden in them. You learn UVM by building testbenches that catch those bugs before the chip ships.

To share it, send someone the file. They don't install anything or make an account, and nothing leaves their computer.

## How it plays

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Driving > The handshake                                        bugs 1 of 40  │
├───────────────────────────┬──────────────────────────────────────────────────┤
│ Your driver takes an item │ X-RAY                                            │
│ but never says it's done. │                                                  │
│                           │  sequence ──> sequencer ──[ADD 3,5]──> driver    │
│ Predict first: what does  │                                          │       │
│ the chip see?             │  scoreboard <── monitor <──── pins <─────┘       │
│                           │                                │                 │
│  ( ) nothing              │                             ALU chip             │
│  ( ) item 1, once         ├──────────────────────────────────────────────────┤
│  ( ) item 1, forever      │ driver.sv                                        │
│                           │  12   seq_item_port.get_next_item(req);          │
│ [ Run ]   [ Hint ]        │  13   drive(req);                                │
│                           │  14   // one call is missing here                │
├───────────────────────────┴──────────────────────────────────────────────────┤
│ [<] [play] [>]   ───────────o──────────────  45 ns    waves | log | coverage │
└──────────────────────────────────────────────────────────────────────────────┘
```

A lesson is sized for 10 to 15 minutes:

1. **Something hurts.** Each UVM feature arrives as the fix for a problem you just ran into, so you know why it exists before you learn to write it.
2. **You predict** what the code will do.
3. **You run it and watch.** The X-ray is drawn from your own running code. If you forget to connect the monitor, that wire is missing on screen. You can drag time backwards as well as forwards.
4. **You write or fix the code.** Checks look at what your testbench did, so any correct solution passes. Hints come in three steps, and the last one is the full answer.

What should make it fun:

- **Tape-out.** Your testbench faces the good chip and a set of secretly broken copies, then you decide whether to ship. Miss a bug and you get a report of what went wrong for the customers. Raise a false alarm on the good chip and you fail too.
- **The bug cabinet.** Every bug you catch is pinned in a collection as a drawn beetle, with a note on how that kind of bug happens in real designs.
- **Broken benches.** Eight short puzzles where the testbench itself is broken: a missing objection, a null interface, a `config_db` path that matches nothing. These are the errors that eat beginners' evenings.
- **Free bench.** Any chip, any testbench, no instructions.

There is also a searchable cheat sheet and a symptom finder ("my test ends at time 0"), which stay useful when you're writing UVM for real.

## The path

40 lessons in 11 chapters. Nothing is locked, so people who already know some of it can jump ahead.

| | Chapter | You learn | You do | Lessons | Bugs |
|---|---|---|---|---|---|
| 0 | Be the testbench | Why testbenches exist, and the five jobs inside one: create, drive, watch, check, measure | Push buttons on a FIFO until you catch a bug by eye | 2 | 1 |
| 1 | The SystemVerilog you need | Classes, virtual methods, constraints, interfaces, fork/join, parameterized classes | Short warm-ups, or pass a quick test and skip them | 6 | |
| 2 | Hello, UVM | Tests, messages, the component tree, phases, objections | Find out why your test ended at time 0 | 4 | |
| 3 | Driving | Items, driver, sequencer handshake, sequences | Write sequences nasty enough to expose a bad ALU. The app lends you the checker | 5 | 5 |
| 4 | Watching and judging | Monitor, analysis ports, scoreboard, reference model | The reverse: the app supplies FIFO traffic and you write the checker | 4 | 7 |
| 5 | Boxing it up | Agents, environment, active and passive, `config_db` paths | Light up the components a path really reaches | 3 | |
| 6 | Changing it without editing it | Factory overrides, a library of tests, error injection | Swap in a misbehaving driver with one line | 3 | |
| 7 | Are we done yet? | Coverage, crosses, closing the gaps | Clear the fog off a coverage map, then find the bug that survives 100% | 4 | 6 |
| 8 | Traffic | Virtual sequences, arbitration, locking, out-of-order checking | Make two ports of a packet switch collide on purpose | 4 | 6 |
| 9 | Registers | Bus agent, register model, adapter, predictor | Catch a timer chip that lies about its own registers | 4 | 7 |
| 10 | First silicon | All of it, from a blank page | Verify a UART on your own, then run the same files on a real simulator | 1 | 8 |

Chapters 2 to 9 each end with a broken bench. Chapters 3, 4, 7, 8, 9 and 10 each end with a tape-out.

## The simulator

Your code really runs, so you can try anything and see what happens. There are three parts:

- **The engine** (JavaScript) reads SystemVerilog and runs it by the language's own timing rules.
- **A small UVM library** (SystemVerilog) uses the same class and method names as the real one. The real library is about 40,000 lines of code. This one covers what the path needs and is short enough to open and read, so UVM stops being a black box.
- **The recorder** saves everything that happens in a run. The X-ray, waves, log and coverage views all replay that recording.

One rule holds it together: code that runs here must also run, unmodified, on a real simulator with the real UVM library. In the last chapter you do that yourself with Verilator, which is free and has officially supported UVM 2020 since version 5.052.

**Covered:** RTL, classes, constrained randomization, interfaces and clocking blocks, fork/join, mailboxes and covergroups. On the UVM side: components, phases, objections, messages, factory, `config_db`, TLM ports, sequences with arbitration and locking, and the register layer.

**Left out at first:** C code through DPI, TLM 2.0, callbacks, phase jumping and assertions (SVA). If you type one of these, the app says it's valid but not supported here, so you don't go hunting for a mistake you didn't make.

### Why build one

| Option | Why it doesn't fit |
|---|---|
| Icarus Verilog, already on your Mac | Can't run UVM. In my tests, version 13 rejected constraints, covergroups, mailboxes and virtual interfaces, and called the wrong method through a base-class handle |
| Verilator from day one | Runs real UVM, but needs an install and a C++ build before every run. Better as the finish line |
| EDA Playground | Runs real UVM, but it's online and needs a login |
| Animations only | Quick to make, but you can't experiment |

I also found a [guided UVM course on GitHub](https://github.com/universal-verification-methodology/learn_uvm2017_sv_verilator) that asks for about 3 GB of tools. I didn't find anything that works offline with no install, though it was a quick search.

## Making sure it teaches the right thing

A simulator that's slightly wrong would teach you wrong habits. The lesson pictured above shows how easily that happens. If a driver forgets `item_done()`, you'd expect it to hang, and a simple imitation would. The real library logs an error and hands the driver the same item again. I confirmed that in the UVM source.

So these checks run automatically:

1. **Engine against Icarus.** The same RTL and procedural code runs in both, and the output is compared line by line.
2. **UVM behaviour against the real library on Verilator.** Every lesson's solution runs unmodified in both. With fixed inputs, the log must match line by line. With random inputs, the values differ, so the verdict and the final count must match.
3. **Every lesson.** The starter code must fail, the solution must pass, and common wrong answers must get the right hint.
4. **Every bug.** The reference testbench must catch it, and must pass the good chip on 200 random seeds.
5. **Offline.** The finished file is opened from disk with the network blocked. Every lesson must load with no network requests and no errors.

## How it's put together

```
uvm/
  first-silicon.html   the file you open and share
  README.md            how to open it, how to add a lesson
  engine/              the SystemVerilog simulator
  mini-uvm/            the small UVM library
  chips/               each chip, with its bugs behind `ifdef switches
  lessons/             one folder per lesson: text, starter, solution, checks
  app/                 path, editor, X-ray, waves, bug cabinet
  test/                the five checks above
  build.mjs            packs it all into the one file, no npm packages
```

Lessons and chips are plain text and SystemVerilog files, so other people can add their own.

What I tested on your Mac today, and what follows from it:

- **Opening from disk.** In Chrome, a double-clicked page can't load separate modules, data files or worker files, so everything goes into one file. Saved progress and background workers do work. Safari's engine passes the same test. Firefox isn't tested yet.
- **Speed.** A bare scheduler ran 20,000 clock cycles with four processes in about 0.3 seconds, with every wait nested 30 calls deep. With the finished engine, a UVM test that sends about 300 commands takes under 0.1 seconds.

Simulations run in the background, so an infinite loop can't freeze the page. The app stops it and points at the line. Progress is saved in the browser, and you can export it as a file because clearing browser data would erase it.

## The look

A naturalist's specimen cabinet that happens to hold hardware bugs: beetles with chip pins for legs and circuit traces on their wings. The path is a circuit board whose traces light up as you finish chapters. Pass, fail and unknown each have their own shape as well as a colour, so it works if you're colour-blind. Motion can be turned off.

## Build order

| Step | What you can use at the end | Done when | My time |
|---|---|---|---|
| 1. First playable slice | Chapter 0, the handshake lesson and the ALU tape-out, in the real design | You've played it and told me if it's fun | about 20 min |
| 2. Full simulator | The free bench, with everything in the "covered" list | Checks 1 and 2 pass | about 20 min, plus Verilator builds |
| 3. Chapters 1 to 5 | A complete beginner path, up to a full UVM environment | Checks 3 and 4 pass for each lesson and bug | about 20 min |
| 4. Chapters 6 to 9 | Factory, coverage, traffic and registers | Same | about 20 min |
| 5. Capstone and sharing | UART chapter, export to a real simulator, README | Check 5 passes, and a stranger could start without help | about 10 min |

These are rough estimates of my working time, based on how much there is to write and doubled or more for testing. Verilator takes about a minute to build UVM once on your Mac, so check 2 takes several minutes per run.

## Risks and limits

- **The engine is the hard part.** Step 1 takes it end to end on a small scale, so we find out early. If it turns out too fragile, the fallback is lessons where you edit marked sections of code instead of whole files.
- **It won't replace Questa, VCS or Xcelium.** It covers the part of the language that the path needs.
- **Random values will differ** from other simulators, even with the same seed. Verdicts shouldn't.
- **It's made for a laptop.** On a phone you'll be able to read lessons and replay runs, but writing code there isn't a goal.

## Status

All 40 lessons and 40 bugs are built, with the cheat sheet, the free bench and the export. `node test/lessons.mjs` passes for all of them.

## Decisions

The first two are settled. The rest use their defaults unless you say otherwise.

1. **Your starting point.** Settled: someone who knows some SystemVerilog syntax and is starting fresh on UVM. Chapter 1 therefore teaches classes from zero.
2. **Installing Verilator and z3, the constraint solver it uses, with Homebrew.** Settled: installed after checking their security. Check 2 uses UVM 2020.3.2 from the `uvm-2020-3.2-vlt` branch of chipsalliance/uvm-verilator, because the newest Accellera version stopped with an error under Verilator.
3. **Name and theme.** Default: First Silicon and the bug cabinet. Easy to change now, harder after step 1.
4. **Its own git repo.** Settled: this folder is its own repo.
5. **Licence.** Default: MIT for the code and CC BY 4.0 for the lessons, so others can reuse and translate them.

## Later, if you want it

- **Chip of the day.** The date picks the broken chip, so everyone gets the same one without a server.
- **Warm-up cards.** Three quick questions from earlier chapters when you come back.
- **More chapters.** Assertions, callbacks and interview questions.

## Sources

- [Verilator UVM tracking issue](https://github.com/verilator/verilator/issues/1538): official UVM 2020 support as of 5.052
- [Verilator environment variables](https://verilator.org/guide/latest/environment.html): z3 as the default constraint solver
- [Accellera UVM source](https://github.com/accellera-official/uvm-core): library size and the `item_done()` behaviour, read from version 2020.3.1
- [EDA Playground](https://edaplayground.com/): UVM support and login requirement

## Still to do (26 December 2026)

- Compare the lessons with the real library: `UVM_HOME=... node test/real-uvm.mjs <lesson id>`. In progress for chapters 2 to 10.
- `SEEDS=200 node test/lessons.mjs` for all tape-outs. In progress.
- Firefox was never tested.
- Decide on the licence and add the licence file.
