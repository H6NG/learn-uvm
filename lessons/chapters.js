FS.CHAPTERS = [
  ['Be the testbench', 2], ['The SystemVerilog you need', 6], ['Hello, UVM', 4], ['Driving', 5], ['Watching and judging', 4], ['Boxing it up', 3],
  ['Changing it without editing it', 3], ['Are we done yet?', 4], ['Traffic', 4], ['Registers', 4], ['First silicon', 1],
].map(([title, lessons], n) => ({ n, title, lessons }));
// Lessons can load in any order: n is the place within the chapter.
FS.LESSONS = []; FS.lesson = l => { FS.LESSONS.push(l); FS.LESSONS.sort((a, b) => a.ch - b.ch || a.n - b.n); };
// What the free bench offers. files: the learner's own files on top of the bench.
FS.FREE = [];
