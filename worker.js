'use strict';
const version='-4eI9ikGoue8pHCaTChsPQ', scope=self.registration.scope;
const encoder=new TextEncoder();
const types={css:'text/css',html:'text/html',js:'text/javascript',pdf:'application/pdf',webp:'image/webp',jpg:'image/jpeg',png:'image/png',ico:'image/x-icon',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
let current=null, restoring=null, epoch=0;
const valid=s=>s?.version===version && s.until>Date.now() && s.key?.extractable===false;
self.oninstall=e=>e.waitUntil(self.skipWaiting());
self.onactivate=e=>e.waitUntil((async()=>{
  const session=await storage('get').catch(()=>null);
  if(session&&!valid(session))await storage('clear').catch(()=>{});
  await self.clients.claim();
})());

function storage(action,value){
  let expired=false,timer,tx;
  return new Promise((resolve,reject)=>{
    timer=setTimeout(()=>{expired=true;try{tx?.abort()}catch{}reject(fail('E04'))},2200);
    const req=indexedDB.open('archive:'+scope,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('session');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;if(expired){db.close();return}
      try{tx=db.transaction('session',action==='get'?'readonly':'readwrite');
      const store=tx.objectStore('session');
      const result=action==='put'?store.put(value,'active'):action==='get'?store.get('active'):store.clear();
      tx.oncomplete=()=>{db.close();resolve(result.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
      }catch(err){db.close();reject(err)}
    };
  }).finally(()=>clearTimeout(timer));
}
const fail=code=>Object.assign(new Error(code),{code});
async function readBytes(path,config=false){
  for(let attempt=0;attempt<4;attempt++){
    const ac=new AbortController();
    const timer=setTimeout(()=>ac.abort(),10000+attempt*2000);
    try{
      const url=new URL(path,scope);
      if(attempt)url.searchParams.set('retry',Date.now());
      const res=await fetch(url,{signal:ac.signal,credentials:'omit',redirect:'error',cache:config||attempt?'no-store':'default'});
      if(!res.ok)throw fail('E03');
      return await res.arrayBuffer();
    }catch(e){
      if(attempt===3)throw fail(ac.signal.aborted?'E07':'E03');
    }finally{clearTimeout(timer)}
    await new Promise(r=>setTimeout(r,350*(attempt+1)));
  }
}
async function load(key,name,path){
  if(!/^sealed\/[a-f0-9]{40}\.bin$/.test(path))throw fail('E05');
  const b=new Uint8Array(await readBytes(path));
  try{
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:encoder.encode(name)},key,b.slice(12));
    const length=new DataView(plain).getUint32(0);
    if(length>plain.byteLength-4)throw fail('E05');
    return new Uint8Array(plain,4,length);
  }catch{throw fail('E05')}
}
async function prepare(session,meta){
  if(!valid(session))throw fail('E06');
  if(!meta)meta=JSON.parse(new TextDecoder().decode(await readBytes('vault.json',true)));
  if(meta.layout!==2||meta.version!==version)throw fail('E02');
  const data=await load(session.key,'manifest',meta.manifest);
  try{
    const files=JSON.parse(new TextDecoder().decode(data));
    if(!files['index.html'])throw fail('E05');
    return {session,files};
  }catch{throw fail('E05')}
}
async function windows(){
  return (await self.clients.matchAll({type:'window'})).filter(c=>c.url.startsWith(scope));
}
async function lock(){
  epoch++;current=null;
  await storage('clear').catch(()=>{});
  for(const c of await windows())c.postMessage({op:'locked'});
}
async function restore(){
  const start=epoch;
  let session=await storage('get').catch(()=>null);
  if(session&&!valid(session)){await storage('clear');session=null}
  // An open page can hand its in-memory session back after the browser suspends the worker.
  if(!session){
    const tabs=await windows();
    if(tabs.length)session=await new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(null),220);
      for(const c of tabs){
        const ch=new MessageChannel();
        ch.port1.onmessage=e=>{if(valid(e.data)){clearTimeout(timer);resolve(e.data)}};
        c.postMessage({op:'resume'},[ch.port2]);
      }
    });
  }
  if(valid(session)){
    const s=await prepare(session);
    if(epoch===start)current=s;
  }
}
async function getSession(){
  if(current&&!valid(current.session))await lock();
  if(!current)await (restoring??=restore().finally(()=>{restoring=null}));
  return valid(current?.session)?current:null;
}
self.onmessage=e=>{
  if(!e.source?.url?.startsWith(scope))return;
  const reply=data=>e.ports[0]?.postMessage(data);
  e.waitUntil((async()=>{
    const {op,key,remember,meta}=e.data;
    if(op==='unlock'){
      const start=++epoch;
      const session={key,version,remember,until:Date.now()+86400000};
      const s=await prepare(session,meta);
      if(start!==epoch)return reply(false);
      if(remember){
        try{await storage('put',session)}catch{throw fail('E04')}
      }else await storage('clear').catch(()=>{});
      if(start!==epoch)return reply(false);
      current=s;reply(true);
    }else if(op==='lock'){await lock();reply(true)}
    else if(op==='status'){const active=Boolean(await getSession());reply(e.data.probe?{active,version}:active)}
    else if(op==='active')reply((await getSession())?.session||null);
  })().catch(err=>reply(e.data.op==='unlock'&&e.data.meta?{code:err.code||'E06'}:false)));
};
const publicFiles=new Set(['authorize.js','card.js','cloud.js','dock.css','item.html','portfolio.js','studio.css','studio.html','studio.js','portrait.webp','close.webp','blink.webp','pearl.webp','gate.js','recovery.js','client.js','worker.js','gate.css','vault.json','404.html']);
function denied(){return new Response('Locked',{status:403,headers:{'Cache-Control':'no-store'}})}
async function deliver(event,name){
  const nav=event.request.mode==='navigate';
  if(nav&&current&&!current.session.remember&&!(await windows()).length)current=null;
  const state=await getSession().catch(()=>null);
  if(!state||name.startsWith('@pad/')||!Object.prototype.hasOwnProperty.call(state.files,name)){
    if(nav&&state&&name.endsWith('.html'))return Response.redirect(new URL('index.html',scope),302);
    if(nav&&name!=='index.html'&&name.endsWith('.html'))return Response.redirect(new URL('index.html',scope),302);
    if(nav&&name.endsWith('.html'))return fetch(new URL('index.html',scope),{cache:'no-store'});
    return denied();
  }
  const ext=name.split('.').at(-1);
  let data=await load(state.session.key,name,state.files[name]);
  if(state!==current||!valid(state.session))return denied();
  if(ext==='html'){
    data=new TextDecoder().decode(data).replace('</head>','<meta name="referrer" content="no-referrer"><script src="./client.js?v=archive3"></script></head>');
  }
  if(name==='site.js'){
    const before="(async()=>{if(document.getElementById('award-rail-2026')){try{const m=await import('./portfolio.js?v=54');await m.mount()}catch{console.warn('Private manager unavailable')}}\n"
    data=before+new TextDecoder().decode(data)
      .replace('const step = () => (cards.at(-1)', 'const step = () => cards.length === 1 ? 1 : (cards.at(-1)')
      .replace("const key='cover-trip:'+location.pathname", "const key='cover-trip:'+rail.id+':'+location.pathname")
      .replace("url.searchParams.get('folder') === '2025' || url.hash === '#index-2025'", "!document.getElementById('index-2025') && (url.searchParams.get('folder') === '2025' || url.hash === '#index-2025')")
      .replace(/  track\.addEventListener\('wheel',[\s\S]*?\}, \{passive: false\}\);/, "  track.addEventListener('wheel', () => {target=null}, {passive:true});")
      .replace("let wheel = null;", "")
      .replace('const index = Number(value) - 1;', 'const index = cards.findIndex((c,i)=>Number(c.dataset.archiveId||i+1)===Number(value));')
      .replace('input.value = number(first + 1);','input.value = number(Number(cards[first]?.dataset.archiveId||first+1));')
      .replace("'请输入 1 到 ' + cards.length + ' 之间的整数'", "'请输入现有作品编号'")
      .replace("'输入作品编号，1 到 ' + cards.length", "'输入作品编号'")
      .replace("form.querySelector('span').textContent = '/ ' + cards.length;","form.querySelector('span').textContent = '号';")
      .replace("if(groups[1].includes(word))return e.prize===word","if(groups[1].includes(word))return e.prize.endsWith(word)")
      .replace("selected[1].has(e.prize)","[...selected[1]].some(p=>e.prize.endsWith(p))")
      +"\n})();"
  }
  const headers={'Content-Type':types[ext]||'application/octet-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  if(ext==='html')headers['Content-Type']+='; charset=utf-8';
  return new Response(data,{headers});
}
self.onfetch=e=>{
  const url=new URL(e.request.url);
  if(!url.href.startsWith(scope))return;
  let name;
  try{name=decodeURIComponent(url.pathname.slice(new URL(scope).pathname.length))||'index.html'}
  catch{e.respondWith(denied());return}
  // Only the public gate may be included in a reset package, even if a second tab unlocks.
  if(name==='index.html' && url.searchParams.has('gate-source') && e.request.mode!=='navigate'){
    e.respondWith(fetch(new URL('index.html',scope),{cache:'no-store',redirect:'error',credentials:'omit'}));return;
  }
  if(name==='index.html'&&url.searchParams.get('mode')==='lite'&&e.request.mode==='navigate'){
    e.respondWith(fetch(e.request,{cache:'no-store'}));return;
  }
  if(name==='404.html'&&e.request.mode==='navigate'){
    e.respondWith(Response.redirect(new URL('index.html',scope),302));return;
  }
  if(['authorize.js','card.js','cloud.js','dock.css','item.html','portfolio.js','studio.css','studio.html','studio.js'].includes(name)){e.respondWith(fetch(e.request,{cache:'no-cache'}));return}
  if(publicFiles.has(name)||name.startsWith('sealed/'))return;
  e.respondWith(deliver(e,name).catch(()=>new Response('请刷新页面后重试',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}})));
};
