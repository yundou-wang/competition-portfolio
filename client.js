'use strict';
(()=>{
  const sw=navigator.serviceWorker;
  let live, timer, leaving=false;
  // Match the final colour of the unlock wave until the destination can paint.
  function reveal(){
    const cue='archive:arrival:'+location.pathname;
    let age;
    try{
      age=Date.now()-Number(sessionStorage.getItem(cue));
      sessionStorage.removeItem(cue);
    }catch{return}
    if(age<0||age>10000||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const veil=document.createElement('style');
    veil.textContent=`
      html::after { content:"";position:fixed;inset:0;z-index:10010;pointer-events:none;
        background:#e7eaf2;transition:opacity .46s ease-out }
      html.revealed::after { opacity:0 }
    `;
    document.head.append(veil);
    const clear=()=>{
      veil.remove();
      document.documentElement.classList.remove('revealed');
    };
    addEventListener('pagehide',clear,{once:true});
    document.addEventListener('DOMContentLoaded',async()=>{
      const photo=!location.hash&&document.querySelector('.hero-backdrop img');
      if(photo){
        await Promise.race([photo.decode().catch(()=>{}),new Promise(done=>setTimeout(done,750))]);
      }
      if(!veil.isConnected)return;
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(!veil.isConnected)return;
        document.documentElement.classList.add('revealed');
        setTimeout(clear,530);
        if(photo){
          photo.animate([{transform:'scale(1.032)'},{transform:'scale(1)'}],
            {duration:560,easing:'ease-out'});
          document.querySelector('.hero-copy')?.animate([
            {opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}
          ],{duration:400,delay:90,fill:'backwards',easing:'ease-out'});
        }
      }));
    },{once:true});
  }
  reveal();
  function leave(){
    if(leaving)return;
    leaving=true;live=null;clearTimeout(timer);
    document.documentElement.style.visibility='hidden';
    location.replace(new URL('index.html',location.href));
  }
  sw.addEventListener('message',e=>{
    if(e.data.op==='locked')leave();
    if(e.data.op==='resume'&&live?.until>Date.now())e.ports[0].postMessage(live);
  });
  function check(){
    if(!sw.controller)return leave();
    const ch=new MessageChannel();
    ch.port1.onmessage=e=>{
      live=e.data;
      if(!live||live.until<=Date.now())return leave();
      clearTimeout(timer);timer=setTimeout(leave,live.until-Date.now());
      document.documentElement.style.visibility='';
    };
    sw.controller.postMessage({op:'active'},[ch.port2]);
  }
  check();
  addEventListener('pageshow',e=>{if(e.persisted)check()});
  addEventListener('pagehide',e=>{if(e.persisted)document.documentElement.style.visibility='hidden'});
  // Explicitly fetch through the worker. A native download can bypass its fetch event.
  document.addEventListener('click',async e=>{
    const link=e.target.closest('a[download]');
    if(!link||link.protocol==='blob:'||link.origin!==location.origin)return;
    e.preventDefault();
    if(link.hasAttribute('aria-busy'))return;
    link.setAttribute('aria-busy','true');
    try{
      const response=await fetch(link.href);
      if(!response.ok)throw Error('Download failed');
      const file=await response.blob();
      if(leaving)return;
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);
      a.download=link.download||decodeURIComponent(link.pathname.split('/').pop());
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch{if(!leaving)alert('下载未完成，请检查解锁状态后重试。')}
    finally{link.removeAttribute('aria-busy')}
  });
  addEventListener('DOMContentLoaded',()=>{
    const b=document.createElement('button');
    b.id='archive-lock';b.type='button';b.textContent='退出';
    b.setAttribute('aria-label','退出并锁定档案');
    b.style.cssText='position:fixed;z-index:10000;bottom:calc(12px + env(safe-area-inset-bottom));left:12px;border:1px solid #ffffff80;border-radius:24px;background:#282747c9;color:white;padding:9px 15px;font:14px sans-serif;cursor:pointer;box-shadow:0 3px 15px #18164222';
    b.onclick=()=>{
      live=null;
      sw.controller.postMessage({op:'lock'});
    };
    document.body.append(b);
  });
})();
