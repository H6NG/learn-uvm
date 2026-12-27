// Packs text files into a .zip (stored, not compressed) and offers it as a download.
{
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  FS.zip = files => { // {path: text} to bytes
    const enc = new TextEncoder(), out = [], dir = []; let at = 0; const le = (n, w) => Array.from({ length: w }, (_, i) => (n >>> (8 * i)) & 255), push = (l, a) => { l.push(a); return a.length; };
    for (const [n, t] of Object.entries(files)) { const name = enc.encode(n), d = enc.encode(t), c = crc(d), h = [...le(20, 2), ...le(0x800, 2), 0, 0, 0, 0, 0x21, 0x5a, ...le(c, 4), ...le(d.length, 4), ...le(d.length, 4), ...le(name.length, 2), 0, 0]; dir.push([name, h, at, /\.sh$/.test(n)]); at += push(out, Uint8Array.from([0x50, 0x4b, 3, 4, ...h])) + push(out, name) + push(out, d); }
    const start = at; for (const [name, h, o, x] of dir) at += push(out, Uint8Array.from([0x50, 0x4b, 1, 2, 20, 3, ...h, 0, 0, 0, 0, 0, 0, ...le(((x ? 0o100755 : 0o100644) << 16) >>> 0, 4), ...le(o, 4)])) + push(out, name);
    out.push(Uint8Array.from([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le(dir.length, 2), ...le(dir.length, 2), ...le(at - start, 4), ...le(start, 4), 0, 0])); const all = new Uint8Array(out.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of out) { all.set(a, i); i += a.length; } return all;
  };
  // Everything a real simulator needs for this lesson, with a script that runs it.
  FS.kit = (lesson, edits) => {
    const j = FS.job(lesson, edits), files = {}, B = FS.BENCH[lesson.bench], mine = j.files.filter(f => f.name !== 'uvm_pkg.sv'), defs = Object.entries(j.defines).map(([k, v]) => ` +define+${k}${v === true ? '' : '=' + v}`).join('');
    for (const f of mine) files[f.name] = f.text; for (const n in j.includes) if (!/^uvm_/.test(n)) files[n] = j.includes[n]; const list = mine.map(f => f.name).join(' ');
    files['run.sh'] = B.uvm ? `#!/bin/sh
# Runs these files with Verilator and the real UVM library.
# Set UVM_HOME to the src folder of a UVM copy that Verilator supports, for example the
# branch uvm-2020-3.2-vlt of github.com/chipsalliance/uvm-verilator. Verilator also needs z3.
set -e
cd "$(dirname "$0")"
: "\${UVM_HOME:?Set UVM_HOME first. See the top of this file.}"
verilator --binary --timing --timescale 1ns/1ns -Wno-fatal -Wno-lint -Wno-style -j 4 --CFLAGS -O0 --top-module ${j.top} +incdir+"$UVM_HOME" +incdir+. +define+UVM_NO_DPI${defs} "$UVM_HOME/uvm_pkg.sv" ${list}
./obj_dir/V${j.top} "$@"
` : `#!/bin/sh
# Runs these files with Verilator.
set -e
cd "$(dirname "$0")"
verilator --binary --timing --timescale 1ns/1ns -Wno-fatal -Wno-lint -Wno-style --top-module ${j.top}${defs} ${list}
./obj_dir/V${j.top} "$@"
`;
    files['README.txt'] = `Your testbench from First Silicon.\n\nWith Verilator: sh run.sh\n\nWith Questa, VCS or Xcelium, compile these files in this order, with the UVM library\nthat comes with the tool, a time unit of 1 ns, and this folder as an include directory:\n\n  ${list.split(' ').join('\n  ')}\n\nThe top module is ${j.top}.\n`;
    return files;
  };
  FS.download = (name, bytes, type = 'application/zip') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
}
