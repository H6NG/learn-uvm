# First Silicon

Learn UVM by catching bugs in chips. You write SystemVerilog testbench code, run it on the page, and replay what happened step by step.

**To play:** double-click `first-silicon.html`. It needs no installation and no internet connection.

**Your progress** is saved in the browser as you go, also offline: finished lessons, bugs, code, and where you were. “Your progress” on the first page lets you start over, or save it all to a file. Each browser keeps its own, and a private window forgets it.

All 40 lessons and 40 bugs are in. Some lessons still have to be compared with the real UVM library: see the end of `PLAN.md`. To write lessons, read `lessons/AUTHORING.md`.

## What's inside

| Folder | What it holds |
|---|---|
| `engine/` | A SystemVerilog interpreter in plain JavaScript |
| `mini-uvm/` | A small UVM library in SystemVerilog, with the real library's names and messages |
| `chips/` | The chips, their bugs, and the testbenches around them |
| `lessons/` | The lessons (text, starting code, answers), and the cheat sheet |
| `app/` | The page |
| `test/` | The checks below |

## Build and check

The build needs only [Node](https://nodejs.org) 22 or newer, with no packages to install.

```
node build.mjs            # makes first-silicon.html
node test/lessons.mjs     # starting code fails, answers pass, 200 random seeds
node test/page.mjs        # plays the page in Chrome, from disk
node test/keep.mjs        # does the page remember? reloads, two tabs, a killed browser, start over
node test/icarus.mjs      # compares the engine with Icarus Verilog
node test/verilator.mjs   # the same with Verilator: classes, constraints, coverage
node test/reg/run.mjs     # the register layer, against saved results from the real library
UVM_HOME=... node test/real-uvm.mjs   # runs the lesson code on the real UVM library with Verilator
```

`test/webkit.m` plays the page in Safari's engine on a Mac. How to run it is at the top of that file.

## Limits

- The engine covers the part of SystemVerilog and UVM that the lessons use. It tells you when it meets something it doesn't support.
- Random values differ from other simulators, even with the same seed.
- On a real simulator, set the time unit to 1 ns. With Verilator that's `--timescale 1ns/1ns`.

## Licence

The code and the lessons are under the MIT licence, see `LICENSE`.

The fonts Barlow, Barlow Condensed and IBM Plex Mono are under the SIL Open Font License. The licence texts are in `app/fonts/`.
