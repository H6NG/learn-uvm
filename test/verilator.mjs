// Class features, covergroups and clocking blocks: this engine against Verilator, line by line.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { FS, root, text } from './engine.mjs';
let bad = 0;
for (const n of ['oop', 'cover', 'rand', 'rand2']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fsv-')); execFileSync('verilator', ['--binary', '--timing', '--timescale', '1ns/1ns', '-Wno-fatal', '-Wno-lint', '-Wno-style', '--Mdir', dir, '--top-module', 't', path.join(root, `test/conformance/${n}.sv`)], { stdio: 'pipe' });
  const want = String(execFileSync(path.join(dir, 'Vt'))).split('\n').filter(l => !/^(- |%Warning)/.test(l)), r = FS.simulate({ files: [{ name: n + '.sv', text: text(`test/conformance/${n}.sv`) }], top: 't' }), got = r.log.filter(l => l.sev === 'text').map(l => l.text).concat(''); let d = 0;
  for (let i = 0; i < Math.max(want.length, got.length); i++) if (want[i] !== got[i] && d++ < 8) console.log(`   verilator: ${want[i]}\n   ours:      ${got[i]}`); if (r.error) console.log(r.error); if (d || r.error) bad++; console.log(d || r.error ? 'DIFF' : 'same', n, `(${want.length - 1} lines)`); fs.rmSync(dir, { recursive: true });
}
process.exitCode = bad ? 1 : 0;
