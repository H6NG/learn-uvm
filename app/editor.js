// A small code editor: a transparent text area over highlighted text.
FS.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
{
  const KW = new Set('module endmodule package endpackage interface endinterface class endclass extends virtual function endfunction task endtask new super this null begin end if else for foreach while do repeat forever return break continue case casez endcase default initial always always_ff always_comb assign logic bit byte int integer string void rand randc constraint inside with typedef enum struct packed input output inout ref import posedge negedge or fork join join_any join_none wait disable static local protected automatic const event unique solve before dist soft pure type parameter localparam time real shortint longint'.split(' '));
  const RE = /(\/\/.*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?)|(`\w+|\$\w+)|(\d*'[sS]?[bodhBODH][\da-fA-FxzXZ_]+|\b\d[\d_]*(?:\.\d+)?(?:[munpf]?s)?\b)|([A-Za-z_]\w*)/g;
  const paint = s => { let out = '', i = 0; for (const m of s.matchAll(RE)) { const c = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'm' : m[4] ? 'n' : KW.has(m[0]) ? 'k' : ''; out += FS.esc(s.slice(i, m.index)) + (c ? m[0].split('\n').map(l => `<span class="${c}">${FS.esc(l)}</span>`).join('\n') : FS.esc(m[0])); i = m.index + m[0].length; } return out + FS.esc(s.slice(i)); };
  FS.paint = paint;
  // o: {name, text, edit, err (line number), onInput, onRun}
  FS.editor = (el, o) => {
    el.innerHTML = `<div class="ed"><div class="nums" aria-hidden="true"></div><div class="code"><pre></pre>${o.edit ? `<textarea id="code" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="Code in ${FS.esc(o.name)}. Press Escape, then Tab, to leave the editor."></textarea>` : ''}</div></div>`;
    const nums = el.querySelector('.nums'), pre = el.querySelector('pre'), ta = el.querySelector('textarea'); let err = o.err ?? 0, free = false;
    const draw = s => { pre.innerHTML = paint(s).split('\n').map((l, i) => `<span class="ln${i + 1 === err ? ' e' : ''}">${l || ' '}</span>`).join('\n'); nums.innerHTML = s.split('\n').map((_, i) => i + 1 === err ? `<span class="e">${i + 1}</span>` : i + 1).join('\n'); };
    draw(o.text); if (err) requestAnimationFrame(() => { el.scrollTop = Math.max(0, (err - 6) * 21); });
    if (!ta) return;
    ta.value = o.text;
    const put = s => { if (!document.execCommand('insertText', false, s)) { ta.setRangeText(s, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } }; // execCommand keeps undo working
    ta.addEventListener('input', () => { err = 0; draw(ta.value); o.onInput(ta.value); });
    ta.addEventListener('blur', () => { free = false; });
    ta.addEventListener('keydown', e => {
      const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value, ls = v.lastIndexOf('\n', a - 1) + 1;
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); o.onRun(); }
      else if (e.key === 'Escape') free = true;
      else if (e.key === 'Tab' && !free) {
        e.preventDefault();
        if (v.slice(a, b).includes('\n') || e.shiftKey) {
          let le = v.indexOf('\n', Math.max(a, b - 1)); if (le < 0) le = v.length; const t = v.slice(ls, le).split('\n').map(l => e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l).join('\n'); ta.setSelectionRange(ls, le); put(t); ta.setSelectionRange(ls, ls + t.length);
        } else put('  ');
      } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); const l = v.slice(ls, a); put('\n' + l.match(/^ */)[0] + (/\bbegin\s*(:\s*\w+)?\s*$/.test(l) ? '  ' : '')); }
      else if (e.key !== 'Shift') free = false;
    });
  };
}
