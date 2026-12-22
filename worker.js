'use strict';
const version='QrYd5uYo5FZEca0gqsbWnA', scope=self.registration.scope;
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
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('archive:'+scope,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('session');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('session',action==='get'?'readonly':'readwrite');
      const store=tx.objectStore('session');
      const result=action==='put'?store.put(value,'active'):action==='get'?store.get('active'):store.clear();
      tx.oncomplete=()=>{db.close();resolve(result.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}
async function load(key,name,path){
  const res=await fetch(new URL(path,scope),{credentials:'omit',redirect:'error'});
  if(!res.ok)throw Error('Unavailable');
  const b=new Uint8Array(await res.arrayBuffer());
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:encoder.encode(name)},key,b.slice(12));
  const length=new DataView(plain).getUint32(0);
  if(length>plain.byteLength-4)throw Error('Invalid archive');
  return new Uint8Array(plain,4,length);
}
async function prepare(session){
  if(!valid(session))throw Error('Locked');
  const res=await fetch(new URL('vault.json',scope),{cache:'no-store'});
  const meta=await res.json();
  if(meta.layout!==2||meta.version!==version)throw Error('Reload');
  const data=await load(session.key,'manifest',meta.manifest);
  return {session,files:JSON.parse(new TextDecoder().decode(data))};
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
    const {op,key,remember}=e.data;
    if(op==='unlock'){
      const start=++epoch;
      const session={key,version,remember,until:Date.now()+86400000};
      const s=await prepare(session);
      if(start!==epoch)return reply(false);
      if(remember)await storage('put',session);
      else await storage('clear').catch(()=>{});
      if(start!==epoch)return reply(false);
      current=s;reply(true);
    }else if(op==='lock'){await lock();reply(true)}
    else if(op==='status')reply(Boolean(await getSession()));
    else if(op==='active')reply((await getSession())?.session||null);
  })().catch(()=>reply(false)));
};
const publicFiles=new Set(['portrait.webp','close.webp','blink.webp','pearl.webp','gate.js','recovery.js','client.js','worker.js','gate.css','vault.json','404.html']);
function denied(){return new Response('Locked',{status:403,headers:{'Cache-Control':'no-store'}})}
async function deliver(event,name){
  const nav=event.request.mode==='navigate';
  if(nav&&current&&!current.session.remember&&!(await windows()).length)current=null;
  const state=await getSession().catch(()=>null);
  if(!state||name.startsWith('@pad/')||!Object.hasOwn(state.files,name)){
    if(nav&&state&&name.endsWith('.html'))return Response.redirect(new URL('index.html',scope),302);
    if(nav&&name!=='index.html'&&name.endsWith('.html'))return Response.redirect(new URL('index.html',scope),302);
    if(nav&&name.endsWith('.html'))return fetch(new URL('index.html',scope),{cache:'no-store'});
    return denied();
  }
  const ext=name.split('.').at(-1);
  let data=await load(state.session.key,name,state.files[name]);
  if(state!==current||!valid(state.session))return denied();
  if(ext==='html'){
    data=new TextDecoder().decode(data).replace('</head>','<meta name="referrer" content="no-referrer"><script src="./client.js?v=archive2"></script></head>');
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
  if(name==='404.html'&&e.request.mode==='navigate'){
    e.respondWith(Response.redirect(new URL('index.html',scope),302));return;
  }
  if(publicFiles.has(name)||name.startsWith('sealed/'))return;
  e.respondWith(deliver(e,name).catch(()=>new Response('请刷新页面后重试',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}})));
};
