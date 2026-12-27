// The body of an async function that test/webkit.m runs inside the page.
  const nap=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s),out=[],ok=(n,v)=>out.push((v?'ok   ':'FAIL ')+n);
  const until=async f=>{const t=Date.now();while(!f()){if(Date.now()-t>25000)throw new Error('timeout: '+f);await nap(50)}},go=async h=>{location.hash=h;await nap(200)},idle=()=>until(()=>q('#run')&&!q('#run').disabled);
  const type=async s=>{const t=q('#code');t.focus();t.select();document.execCommand('insertText',false,s);await nap(50)};
  try{ let made=0;const W=Worker;window.Worker=function(u){made++;const w=new W(u);w.addEventListener('message',()=>{window.fromWorker=1});return w};
  ok('home',!!q('.path')); try{localStorage.setItem('t','1');ok('progress can be saved',localStorage.getItem('t')==='1')}catch(e){ok('progress can be saved',false)}
  await go('#/lesson/by-hand');for(let i=0;i<5;i++)q('[data-d="10"]').click();q('#claim').click();ok('bug found by hand',/should be 10/.test(q('#say').textContent));
  await go('#/lesson/handshake');q('[data-a="2"]').click();await idle();ok('runs in a background worker',window.fromWorker===1);ok('replay is there',!!q('#pos'));
  await type(FS.FILES['lessons/3-3-handshake/alu_driver.solution.sv']);q('#run').click();await idle();ok('typing works, handshake solved',/It works/.test(q('#win').textContent));
  await go('#/lesson/alu-tapeout');await type(FS.FILES['lessons/3-T-alu/alu_seq.solution.sv']);q('#run').click();await idle();await until(()=>q('#ship'));q('#ship').click();ok('clean tape-out',/Clean tape-out/.test(q('#verdict').textContent));
  await document.fonts.ready;ok('fonts load',[...document.fonts].filter(f=>f.status==='loaded').length>=4);await nap(500);
  }catch(e){out.push('FAIL '+e.message)} ok('no errors: '+bad.join(' | '),!bad.length); return out.join('\n');
