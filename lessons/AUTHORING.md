# Writing lessons

Read these first, in this order: `PLAN.md` (what the course is), `lessons/3-3-handshake/lesson.js` (a normal lesson), `lessons/3-T-alu/lesson.js` (a tape-out), `chips/alu/` (a whole UVM testbench), `chips/bugs.js`, `app/run.js` (how a lesson becomes a simulator run, and the helpers for checks).

## Files

- One folder per chapter: `lessons/<n>-<name>/lessons.js` plus the `.sv` files of its lessons, for example `lessons/4-fifo/2-scoreboard.sv`. `build.mjs` finds them by itself.
- One folder per chip: `chips/<chip>/` with the RTL, the testbench parts, `bench.js` and `bugs.js`.
- A file the learner edits holds the starting code and the answer. Between `//[[` and `//]]`, lines that begin with `//|` are the starting code and all other lines are the answer:

```systemverilog
  virtual task run_phase(uvm_phase phase);
    //[[
    //| // one line is missing here
    seq_item_port.item_done();
    //]]
  endtask
```

  The learner never sees the markers. Both versions must read like normal, hand-written code.

## A lesson

`FS.lesson({...})` with:

| Field | Meaning |
|---|---|
| `id` | unique, short, used in links, never changes |
| `ch`, `n` | chapter, and place in the chapter |
| `title`, `sub` | the title, and one line for the list of lessons (what you do or find out) |
| `kind` | `'code'` or `'tapeout'` |
| `bench` | a key of `FS.BENCH` |
| `files` | `[{ name, src, edit }]`. `name` is what the learner sees and what the package includes, `src` is the path in the repo, `edit: true` for files the learner may change. A file with the name of a bench file replaces it |
| `given` | paths of other files the learner may read |
| `defines`, `plus`, `includes`, `compile`, `top` | optional: macros, plus arguments, extra include files, a different list of compiled files, a different top module |
| `runs` | optional `[{ name, defines, plus }]`: run the code several times, for example on a good and on a broken chip. `checks` gets one result per run |
| `intro`, `spec`, `predict: { q, a, ok, why }`, `task`, `hints`, `done` | the text, as HTML. `ok` is the index of the right answer |
| `checks(results, src)` | returns `[[what must be true, passed, what to say when it isn't], ...]` |
| `wrong` | at least 2 (better 3) typical wrong answers for the tests: `{ why, hit, code: (start, sol) => newCode }`, where `hit` is the index of the check that must fail. `build: true` when it must not compile. With several files use `edits: (start, sol) => ({ name: code })` |
| `broken: true` | marks a "broken bench" lesson |
| `detail` | optional `['build', 'config']`: gives those quiet events a step in the replay |
| `cover: true` | shows the Coverage tab even before anything is covered |
| `whole: true` | the answer hint shows the whole file instead of only the new lines |
| `realStart: true` | don’t compare the starting code with the real simulator, because it crashes there on purpose, or because Verilator itself differs from the standard (say so in a comment) |
| `random: true` | the log depends on random numbers, so the real simulator is compared on its verdict only |
| `quiz: { q, a, ok }` | chapter 1 only: one question that lets people skip the lesson |

Tape-outs add `bugs` (ids), `timeout`, and either `budget: [items for 2 stars, items for 3 stars]` with `short(start)` (code that earns 3 stars, for the tests), or no budget. `lend: true` when the learner writes traffic and our scoreboard judges; then only errors with the id `WRONG` count as "bug found". Without `lend`, the learner writes the checker and every `UVM_ERROR` counts.

## A chip and its bench

`chips/<chip>/bench.js` sets `FS.BENCH.<key> = { uvm, files, includes, top, clk, chip, label, takes, waves }`. See `chips/alu/bench.js`. `label(fields, type)` gives the short text for an item in the picture. `takes` says when the chip accepts something: `{ when(v), label(v), drv }`, where `v('top.bus.sig')` is the value of a wire just before the clock edge (one-bit wires are `'0'`, `'1'`, wider ones are hex) and `drv` is an optional regular expression for the path of the driver it came from.

Put `FS.FREE.push({ id, title, chip, bench, files: [{ name, src }] })` at the end of your lessons.js for each chip you add, with a working sequence and test, so the free bench can offer it.

`chips/<chip>/bugs.js` does `FS.BUGS.push({ id, chip, name, look, what, how, field }, ...)`. `name` is a beetle-like name, `look` a number that seeds the drawing, `what` the symptom, `how` how such bugs happen in real designs, `field` one funny but believable customer story. In the RTL each bug is an `` `ifdef BUG_<id>`` and must be small: the kind of slip a real designer makes. Bugs differ in what it takes to find them. No two in a chip are caught by the same obvious trick.

## Rules

1. **The code must run unmodified with a real simulator and the real UVM library.** `node test/real-uvm.mjs` proves it. Never bend a lesson to our simulator. If ours differs from the real one, report it.
2. **Check behaviour, never the text of the code.** People solve things in ways you didn't think of. Use `r.trace`, `r.log`, `r.waves`, `FS.sent`, `FS.seen`, `FS.reports`, `FS.has`, `FS.comps`, `FS.wired`, `FS.cov`. Hidden runs with another seed or another chip bug are a good way to tell a real solution from a lucky one.
3. **Every failed check says what happened and points at the cause**, using values from the run: "The chip got ADD 1, 10 over and over (30 times)", not "Wrong".
4. **No tricks.** A bug can be found from the chip's description alone. A broken bench has one cause that people meet at work, with the message the real library gives.
5. Write idiomatic UVM: `type_id::create`, `virtual` phases, `super` calls where they matter, `` `uvm_info/error``, checked `randomize()` and `config_db::get()`. Comments are short and say why.
6. Runs stay under about 1 second and 2,000 log lines. Tests end by themselves and have a timeout.

## The text

The reader knows some SystemVerilog syntax and no UVM. They may not have English as their first language.

- Plain words, short sentences, contractions. Say it the way you'd explain it to a colleague at your desk. Explain each new term the first time it appears, by what it does.
- Intro: at most about 120 words before the prediction. One new idea per lesson. Show the problem first, then the tool that solves it.
- The prediction asks what will happen when the starting code runs. Wrong options are what people really believe. `why` explains the mechanism.
- Three steps of help: what to think about, then what to call, and the page shows the answer itself after that.
- `done` has the idea in a few lines, an **At work** note (what this looks like on a job: the message to search for, the habit to have), and one thing to **Break on purpose**.
- Don't write "simply", "just", "easy", "powerful", "Let's", "Note that". No exclamation marks, no emoji, no em dashes, no slogans, no "it's not X, it's Y". No sentence that only announces the next one.
- Never mention employers, private people or this repo's author.

## Testing

```
node test/lessons.mjs ch4 -v        # your chapter: starters fail, answers pass, wrong answers get their message
SEEDS=200 node test/lessons.mjs ch4 # tape-outs on many random seeds
node test/real-uvm.mjs ch4          # the same code on the real library. About a minute per run, one at a time on the whole computer, so use lesson ids
```

Everything must be green. With `-v` you see the messages the learner gets: read them.
