'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const pass=el('pass'), submit=el('unlock'), error=el('error');
  const sw=navigator.serviceWorker;
  const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const rpc=data=>new Promise((resolve,reject)=>{
    const ch=new MessageChannel();
    const t=setTimeout(()=>reject(Error('timeout')),20000);
    ch.port1.onmessage=e=>{clearTimeout(t);resolve(e.data)};
    sw.controller.postMessage(data,[ch.port2]);
  });
  const eyes=document.querySelectorAll('.field button');
  function show(button,visible){
    const input=button.previousElementSibling;
    input.type=visible?'text':'password';
    button.setAttribute('aria-pressed',String(visible));
    button.setAttribute('aria-label',(visible?'隐藏':'显示')+(input.getAttribute('aria-label')||'密码'));
  }
  for(const button of eyes)button.onclick=()=>{
    show(button,button.previousElementSibling.type==='password');
    button.previousElementSibling.focus();
  };
  function toggle(help){
    resetArchiveForm();
    pass.value='';error.textContent='';pass.removeAttribute('aria-invalid');
    for(const button of eyes)show(button,false);
    el('login').hidden=help;el('help').hidden=!help;
    (help?el('ownerKey'):pass).focus({preventScroll:true});
  }
  function enter(){
    document.body.classList.add('leaving');
    setTimeout(()=>location.reload(),matchMedia('(prefers-reduced-motion: reduce)').matches?0:350);
  }
  el('forgot').onclick=()=>toggle(true);
  el('back').onclick=()=>toggle(false);
  document.onkeydown=e=>{if(e.key==='Escape'&&!el('help').hidden)toggle(false)};
  pass.oninput=()=>{error.textContent='';pass.removeAttribute('aria-invalid')};
  el('login').onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled)return;
    error.textContent='';submit.disabled=true;el('forgot').disabled=true;
    try{
      const meta=await (await fetch('vault.json',{cache:'no-store'})).json();
      const utf=new TextEncoder();
      const seed=await crypto.subtle.importKey('raw',utf.encode(pass.value),'PBKDF2',false,['deriveKey']);
      pass.value='';
      const kek=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:meta.rounds,salt:decode(meta.salt)},seed,{name:'AES-GCM',length:256},false,['decrypt']);
      const data=decode(meta.wrap);
      const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:utf.encode('visitor')},kek,data.slice(12));
      const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
      new Uint8Array(raw).fill(0);
      if(!await rpc({op:'unlock',key,remember:el('stay').checked}))throw Error('session');
      return enter();
    }catch(ex){
      error.textContent=ex.name==='OperationError'?'密码不正确，请重试。':'解锁失败，请刷新页面或取消免密后重试。';
      submit.disabled=false;el('forgot').disabled=false;pass.setAttribute('aria-invalid','true');
      pass.parentNode.classList.add('wrong');pass.focus();
      setTimeout(()=>pass.parentNode.classList.remove('wrong'),400);
    }
  };
  (async()=>{
    if(!sw||!crypto.subtle)throw Error('secure context');
    await sw.register('./worker.js',{updateViaCache:'none'});
    await sw.ready;
    if(!sw.controller)await new Promise(r=>sw.addEventListener('controllerchange',r,{once:true}));
    if(await rpc({op:'status'}))return enter();
    submit.disabled=false;
  })().catch(()=>{error.textContent='请通过 HTTPS 或本机预览地址打开，并允许浏览器使用站点数据。'});
})();
