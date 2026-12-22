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
  let lockBus;
  try{lockBus=new BroadcastChannel('archive-lock:'+new URL('./',location.href).pathname)}catch{}
  if(lockBus)lockBus.onmessage=e=>{if(e.data==='lock')leave()};
  function leave(){
    if(leaving)return;
    leaving=true;live=null;clearTimeout(timer);
    // Never snapshot a private page for a cross-document transition into the gate.
    const halt=document.createElement('style');
    halt.textContent='@view-transition { navigation: none; }';
    document.head.append(halt);
    document.documentElement.style.visibility='hidden';
    void document.documentElement.offsetHeight;
    location.replace(new URL('index.html',location.href));
  }
  sw.addEventListener('message',e=>{
    if(e.data.op==='locked')leave();
    if(e.data.op==='resume'&&live?.until>Date.now())e.ports[0].postMessage(live);
  });
  function check(){
    if(leaving)return;
    if(!sw.controller)return leave();
    const ch=new MessageChannel();
    ch.port1.onmessage=e=>{
      if(leaving)return;
      live=e.data;
      if(!live||live.until<=Date.now())return leave();
      clearTimeout(timer);timer=setTimeout(leave,live.until-Date.now());
      document.documentElement.style.visibility='';
    };
    sw.controller.postMessage({op:'active'},[ch.port2]);
  }
  sw.addEventListener('controllerchange',leave);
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
    const style=document.createElement('style');
    style.textContent=`
      #archive-lock {
        position:fixed; z-index:10000; left:12px; bottom:calc(12px + env(safe-area-inset-bottom));
        padding:9px 15px; border:1px solid #ffffff30; border-radius:24px;
        appearance:none; cursor:pointer; font:14px sans-serif; color:white;
        text-shadow:0 1px 2px #142230a6, 0 0 5px #14223080;
        background:linear-gradient(150deg,#ffffff14,transparent 38% 72%,#ffffff12) #39475499;
        box-shadow:inset 0 1px 4px #ffffff1a,0 2px 7px #1724351c;
      }
      @supports ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))) {
        #archive-lock {
          background-color:#1526380a;
          -webkit-backdrop-filter:blur(9px) saturate(115%) contrast(.68) brightness(.94);
          backdrop-filter:blur(9px) saturate(115%) contrast(.68) brightness(.94);
        }
      }
      /* Opposing highlights leave the centre clear. */
      @supports (mask-composite:exclude) {
        #archive-lock::before {
          content:""; position:absolute; inset:-1px; border-radius:inherit; pointer-events:none;
          background:linear-gradient(145deg,white 9%,transparent 37% 65%,white 95%);
          padding:1px; mask:linear-gradient(black 0 0) content-box,linear-gradient(black 0 0);
          mask-composite:exclude;
        }
      }
      #archive-lock:focus-visible { outline:2px solid white; outline-offset:2px; box-shadow:0 0 0 5px #263440bb }
      /* Clear the 60px button and its 12px margins when the directory snaps into place. */
      .index-bottom .index-next-year { margin-inline-start:max(0px, 84px - var(--gutter)) }
      @media (hover:hover) {
        #archive-lock:hover { border-color:#ffffff87 }
      }
      @media (prefers-reduced-motion:no-preference) {
        #archive-lock { transition:transform .25s cubic-bezier(.2,.85,.3,1.35),border-color .2s }
        #archive-lock::before { background-size:130% 100%; background-position:50% 0; transition:background-position .4s ease }
        @media (hover:hover) {
          #archive-lock:hover { transform:scale(1.035) }
          #archive-lock:hover::before { background-position:0 0 }
        }
        #archive-lock:active { transform:scale(.96); transition-duration:.09s }
      }
      @media (prefers-reduced-transparency:reduce), (prefers-contrast:more) {
        #archive-lock { background:#40515d }
      }
    `;
    document.head.append(style);
    b.onclick=()=>{
      live=null;
      document.documentElement.style.visibility='hidden';
      if(!sw.controller)return leave();
      lockBus?.postMessage('lock');
      sw.controller.postMessage({op:'lock'});
    };
    document.body.append(b);
  });
})();
