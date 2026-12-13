'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const pass=el('pass'), submit=el('unlock'), error=el('error');
  const sw=navigator.serviceWorker;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const panel=document.querySelector('section');
  const glare=document.querySelector('.gleam');
  const lid=document.querySelector('.blink');
  // The previous worker only allowed PNG art. Retry the three public layers
  // after takeover without interrupting typing or reloading the form.
  if(sw?.controller){
    const portrait=document.querySelector('.illustration img');
    function refreshArt(version){
      portrait.src='./portrait.webp?'+version;
      lid.style.backgroundImage='url("./blink.webp?'+version+'")';
      document.querySelector('main').style.backgroundImage='url("./pearl.webp?'+version+'")';
    }
    sw.addEventListener('controllerchange',()=>refreshArt('updated'),{once:true});
    if(portrait.complete&&!portrait.naturalWidth)refreshArt('retry');
  }
  let blinkTimer, reflection;
  function scheduleBlink(){
    clearTimeout(blinkTimer);
    if(document.hidden||reduce.matches||!lid.animate)return;
    blinkTimer=setTimeout(()=>{
      // Hold the aligned closed-eye drawing. Crossfading creates double lashes.
      lid.animate([{opacity:1},{opacity:1}],116);
      scheduleBlink();
    },4000+4000*Math.random());
  }
  document.addEventListener('visibilitychange',()=>{
    document.body.classList.toggle('paused',document.hidden);
    scheduleBlink();
  });
  reduce.addEventListener('change',scheduleBlink);
  scheduleBlink();
  panel.addEventListener('pointermove',event=>{
    if(reduce.matches||event.pointerType==='touch')return;
    cancelAnimationFrame(reflection);
    reflection=requestAnimationFrame(()=>{
      const rect=panel.getBoundingClientRect();
      glare.style.setProperty('--x',(event.clientX-rect.left)+'px');
      glare.style.setProperty('--y',(event.clientY-rect.top)+'px');
    });
  });
  panel.addEventListener('pointerleave',()=>{
    cancelAnimationFrame(reflection);
    glare.style.removeProperty('--x');
    glare.style.removeProperty('--y');
  });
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
    panel.setAttribute('aria-labelledby',help?'recoveryTitle':'title');
    (help?el('ownerKey'):pass).focus();
  }
  function enter(manual=false){
    if(!manual||reduce.matches)return location.reload();
    clearTimeout(blinkTimer);
    const box=submit.getBoundingClientRect();
    document.body.style.setProperty('--originX',(box.left+box.width/2)+'px');
    document.body.style.setProperty('--originY',(box.top+box.height/2)+'px');
    document.querySelector('main').inert=true;
    document.body.classList.add('leaving');
    // Only carry a short-lived animation cue across the authenticated navigation.
    setTimeout(()=>{
      try{sessionStorage.setItem('archive:arrival:'+location.pathname,String(Date.now()))}catch{}
      location.reload();
    },490);
  }
  el('forgot').onclick=()=>toggle(true);
  el('back').onclick=()=>toggle(false);
  document.onkeydown=e=>{if(e.key==='Escape'&&!el('help').hidden)toggle(false)};
  pass.oninput=()=>{error.textContent='';pass.removeAttribute('aria-invalid')};
  el('login').onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled)return;
    error.textContent='';submit.disabled=true;el('forgot').disabled=true;
    pass.readOnly=true;
    submit.setAttribute('aria-busy','true');
    const waiting=setTimeout(()=>{
      el('progress').textContent='正在验证密码';
      submit.querySelector('span').textContent='正在验证…';
    },500);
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
      clearTimeout(waiting);
      return enter(true);
    }catch(ex){
      clearTimeout(waiting);
      el('progress').textContent='';
      submit.querySelector('span').textContent='Unlock';
      submit.removeAttribute('aria-busy');
      pass.readOnly=false;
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
