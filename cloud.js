const repo='https://api.github.com/repos/yundou-wang/competition-portfolio-data'
const branch='main', enc=new TextEncoder(),dec=new TextDecoder()
const fail=m=>{throw Error(m)}
const conflict=()=>fail('另一端已更新，已阻止覆盖。请核对后再保存。')
const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
const b64=b=>{let s='';for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(s)}
const bin=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const join=(a,b)=>{const r=new Uint8Array(a.length+b.length);r.set(a);r.set(b,a.length);return r}
async function encrypt(key,name,data){
 const iv=bytes(12)
 return join(iv,new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},key,data)))
}
async function decrypt(key,name,b){
 try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:enc.encode(name)},key,b.slice(12)))}
 catch{fail('同步密码有误或文件校验失败。没有覆盖云端内容。')}
}
async function derive(pass,salt){
 const raw=await crypto.subtle.importKey('raw',enc.encode(pass.normalize('NFC')),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function store(mode,value){
 return new Promise((ok,no)=>{
 const req=indexedDB.open('competition.private.v1',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('device')
 req.onerror=()=>no(Error('无法打开设备授权。'))
 req.onsuccess=()=>{
 const db=req.result
 try{
 const tx=db.transaction('device',mode==='get'?'readonly':'readwrite'),s=tx.objectStore('device')
 const v=mode==='get'?s.get('grant'):mode==='put'?s.put(value,'grant'):s.clear()
 tx.oncomplete=()=>{db.close();ok(v.result)}
 tx.onabort=()=>{db.close();no(Error('设备未能保存授权。'))}
 }catch(e){db.close();no(e)}
 }
 })
}
export class Cloud{
 constructor(base){this.base=base;this.map=new Map(base.map(x=>[x.id,x]));this.urls=new Map();this.status='未连接';this.head='';this.after=0}
 async request(path,body,method='POST'){
  if(!this.token)fail('请先进行私人授权。')
  if(Date.now()<this.after)fail('GitHub 正在限流，请稍后重试。')
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),body?90000:30000)
  try{
   const r=await fetch(repo+path,{method:body?method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:ctrl.signal,
   headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+this.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
   if(r.status===401)fail('授权已失效，请重新连接私人同步。')
   if(r.status===403||r.status===429){
    if(r.status===429||r.headers.get('x-ratelimit-remaining')==='0'||r.headers.get('retry-after')){
     this.after=Date.now()+Math.max(60,Number(r.headers.get('retry-after'))||60)*1000;fail('GitHub 暂时限流，请稍后重试。')
    }
    fail('请检查专用授权的 Contents 读写权限。')
   }
   if(r.status===404)fail('无法访问私有数据仓库，请检查授权范围。')
   if(r.status===409||r.status===422)conflict()
   if(!r.ok)fail('GitHub 暂时无法完成请求，稍后重试。')
   return await r.json()
  }catch(e){if(e instanceof TypeError||e.name==='AbortError')fail('网络中断或超时，未确认同步。请重试。');throw e}
  finally{clearTimeout(timer)}
 }
 async verify(){
  const meta=await this.request('')
  if(meta.id!==1513265702||meta.private!==true||meta.default_branch!==branch||meta.has_pages)fail('仓库或权限已变化，停止同步。')
  if(meta.permissions?.push===false)fail('没有写入权限，请检查 GitHub 授权。')
 }
 async ref(){return (await this.request('/git/ref/heads/'+branch)).object.sha}
 async blob(sha){if(!/^[0-9a-f]{40}$/.test(sha))fail('附件索引无效。');return bin((await this.request('/git/blobs/'+sha)).content)}
 async put(b){return (await this.request('/git/blobs',{content:b64(b),encoding:'base64'})).sha}
 async snapshot(head){
  const commit=await this.request('/git/commits/'+head)
  const tree=await this.request('/git/trees/'+commit.tree.sha)
  if(tree.truncated)fail('档案清单需要升级，已暂停写入。')
  const state=tree.tree.find(x=>x.path==='state.bin')
  if(!state&&(commit.parents.length||tree.tree.some(x=>x.path!=='README.md')))fail('找不到原有清单，已停止初始化。')
  return {tree:tree.tree,data:state?await this.blob(state.sha):null}
 }
 async connect(token,pass,remember){
  if(!/^github_pat_[A-Za-z0-9_]{40,}$/.test(token.trim()))fail('请使用只授权数据仓库的细粒度令牌。')
  if(pass.length<12||pass.length>128)fail('请设置 12 至 128 位的独立同步密码。')
  this.token=token.trim();await this.verify()
  const head=await this.ref(),snap=await this.snapshot(head)
  this.salt=snap.data?snap.data.slice(0,16):bytes(16)
  this.key=await derive(pass,this.salt)
  if(!snap.data){
   this.head=head;this.tree=snap.tree
   await this.publish({version:1,next:71,order:this.base.map(x=>x.id),changes:[]})
  }else await this.apply(head,snap)
  if(remember){
   const wrap=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
   await store('put',{wrap,key:this.key,salt:this.salt,secret:await encrypt(wrap,'device',enc.encode(this.token))})
  }else await store('clear')
 }
 async restore(){
  const g=await store('get')
  if(!g)return false
  this.token=dec.decode(await decrypt(g.wrap,'device',g.secret));this.key=g.key;this.salt=g.salt
  await this.verify();await this.refresh()
  return true
 }
 async forget(){await store('clear');this.token='';this.key=null;this.head='';this.data=null;this.dispose()}
 dispose(){for(const v of this.urls.values())URL.revokeObjectURL(v);this.urls.clear()}
 async apply(head,snap){
  if(!snap.data||b64(snap.data.slice(0,16))!==b64(this.salt))fail('云端清单不匹配，请重新核对授权。')
  const data=JSON.parse(dec.decode(await decrypt(this.key,'competition/1',snap.data.slice(16))))
  if(data.version!==1||!Array.isArray(data.order)||!Array.isArray(data.changes)||!Number.isSafeInteger(data.next)||data.next<=70||new Set(data.order).size!==data.order.length||!this.base.every(x=>data.order.includes(x.id)))fail('清单不完整，已停止同步。')
  for(const x of data.changes){
   if(!Number.isSafeInteger(x.id)||x.id<1||x.id>=data.next||!data.order.includes(x.id)||!Array.isArray(x.materials))fail('项目编号异常。')
   for(const f of [x.cover,x.bg,...x.materials].filter(Boolean))if(!/^[a-f0-9-]{36}$/.test(f.key)||!Array.isArray(f.parts)||!f.parts.length||f.parts.some(s=>!/^[a-f0-9]{40}$/.test(s)))fail('材料索引异常。')
  }
  if(!data.order.every(i=>this.map.has(i)||data.changes.some(x=>x.id===i)))fail('有项目缺失，停止同步。')
  this.tree=snap.tree;this.data=data;this.head=head
 }
 async refresh(){
  if(this.busy)return
  if(!this.refreshing)this.refreshing=(async()=>{
   const ref=await this.ref()
   if(this.head!==ref)await this.apply(ref,await this.snapshot(ref))
  })().finally(()=>{this.refreshing=null})
  return this.refreshing
 }
 state(){
  const map=new Map(this.map)
  for(const row of this.data.changes){
   const original=this.map.get(row.id)
   map.set(row.id,{...row,link:original?.link,pic:original?.pic,changed:true})
  }
  return structuredClone({admin:true,rev:this.head,next:this.data.next,rows:this.data.order.map(i=>map.get(i))})
 }
 async publish(data){
  const state=join(this.salt,await encrypt(this.key,'competition/1',enc.encode(JSON.stringify(data))))
  const items=new Map([['state.bin',await this.put(state)]])
  for(const r of data.changes)for(const f of [r.cover,r.bg,...r.materials].filter(Boolean))f.parts.forEach((s,i)=>items.set(f.key+'-'+i+'.bin',s))
  for(const x of this.tree){
   if(x.path==='README.md')items.set(x.path,x.sha)
   else if(!/^(state|[a-f0-9-]{36}-[0-9]+)\.bin$/.test(x.path))fail('私有仓库包含其他文件，已暂停更新。')
  }
  const tree=[...items].map(([path,sha])=>({path,mode:'100644',type:'blob',sha}))
  const treeId=(await this.request('/git/trees',{tree})).sha
  const commit=await this.request('/git/commits',{message:'Update private archive',tree:treeId,parents:[this.head]})
  if(await this.ref()!==this.head)conflict()
  let confirmed=false
  try{
   const updated=await this.request('/git/refs/heads/'+branch,{sha:commit.sha,force:false},'PATCH')
   confirmed=updated.object.sha===commit.sha
  }catch(e){if(await this.ref()!==commit.sha)throw e;confirmed=true}
  if(!confirmed)fail('未确认云端写入，请核对后重试。')
  this.data=data;this.tree=tree;this.head=commit.sha
 }
 async media(f){
  if(this.urls.has(f.key))return this.urls.get(f.key)
  const parts=[]
  for(let i=0;i<f.parts.length;i++)parts.push(await decrypt(this.key,f.key+'/'+i,await this.blob(f.parts[i])))
  const ext=f.name.split('.').pop().toLowerCase()
  const b=new Blob(parts,{type:({jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',pdf:'application/pdf'})[ext]||'application/octet-stream'})
  if(b.size!==f.size)fail('附件大小不符，请重试。')
  if(!this.urls.has(f.key))this.urls.set(f.key,URL.createObjectURL(b))
  return this.urls.get(f.key)
 }
 async update(op,files,progress){
  if(this.busy)fail('正在保存上一项，请稍等。')
  this.busy=true
  try{
   await this.refreshing
   await this.verify()
   if(op.rev!==this.head||await this.ref()!==this.head)conflict()
   const data=structuredClone(this.data),idx=data.order.indexOf(op.id)
   if(op.id&&idx===-1)conflict()
   let id=op.id
   if(op.action==='move'){
    if(!Number.isInteger(op.pos)||op.pos<0||op.pos>=data.order.length||idx<0)fail('排序位置无效。')
    data.order.splice(op.pos,0,...data.order.splice(idx,1))
   }else if(op.action==='restore'||op.action==='remove'){
    if(idx<0||(id<=70)!==(op.action==='restore'))fail('原有项目受保护。')
    if(id>70)data.order.splice(idx,1)
    data.changes=data.changes.filter(x=>x.id!==id)
   }else if(op.action==='save'){
    const r=op.row
    if(!id){id=data.next++;data.order.push(id)}
    if(id!==r.id||!r.name.trim()||!r.prize.trim()||!r.level||!Number.isInteger(r.year)||r.year<1900||r.year>2100||r.materials.length>60)fail('请核对项目编号、名称、年份和材料数量。')
    const orig=this.map.get(id),old=data.changes.find(x=>x.id===id)
    const out={id,year:r.year,name:r.name,work:r.work,prize:r.prize,level:r.level}
    out.keepPic=!!orig&&!r.auto&&!r.cover&&(!old||old.keepPic)&&['name','year','prize','level'].every(k=>r[k]===orig[k])
    // Keep request identities inside the encrypted archive, never in URLs or commit messages.
    if(!op.id&&op.draftId&&data.changes.some(x=>x.draftId===op.draftId))conflict()
    if(old?.draftId||op.draftId)out.draftId=old?.draftId||op.draftId
    if(op.saveId)out.saveId=op.saveId
    const all=[r.cover,r.bg,...r.materials].filter(Boolean)
    if(all.reduce((n,f)=>n+(f.local?f.size:0),0)>100*1024*1024)fail('一次上传请控制在 100 MB 以内。')
    let uploaded=0
    for(const f of all){
     if(!f.local)continue
     const file=files.get(f.local)?.file
     if(!file||file.size!==f.size||file.size>40*1024*1024)fail('文件已失效，请重新选择。')
     const sig=Array.from(new Uint8Array(await file.slice(0,12).arrayBuffer()),n=>n.toString(16).padStart(2,'0')).join('')
     const ext=file.name.split('.').pop().toLowerCase()
     if(!({png:/^89504e470d0a1a0a/,jpg:/^ffd8ff/,jpeg:/^ffd8ff/,webp:/^52494646.{8}57454250/,pdf:/^25504446/,doc:/^d0cf11e0/,xls:/^d0cf11e0/,xlsx:/^504b0304/,docx:/^504b0304/})[ext]?.test(sig))fail('文件格式与扩展名不匹配。')
     f.key=crypto.randomUUID();f.parts=[]
     for(let pos=0;pos<file.size;pos+=4194304){
      const block=new Uint8Array(await file.slice(pos,pos+4194304).arrayBuffer())
      progress('上传中 · '+Math.round(100*(uploaded+pos/file.size)/all.filter(a=>a.local).length)+'%')
      f.parts.push(await this.put(await encrypt(this.key,f.key+'/'+f.parts.length,block)))
     }
     uploaded++
    }
    for(const f of all)delete f.local
    Object.assign(out,{cover:r.cover||null,bg:r.bg||null,materials:r.materials})
    data.changes=data.changes.filter(x=>x.id!==id).concat(out)
   }else fail('操作无效。')
   progress('正在确认云端写入')
   await this.publish(data)
   return {rev:this.head,id:op.action==='save'?id:null}
  }finally{this.busy=false}
 }
}
export async function activation(token,pass){
 const salt=bytes(16),key=await derive(pass,salt)
 return new Blob([enc.encode('YCP1'),salt,await encrypt(key,'activation/1',enc.encode(token.trim()))],{type:'application/octet-stream'})
}
export async function openActivation(file,pass){
 if(!file||file.size>4096)fail('请选择竞赛私人启用文件。')
 const b=new Uint8Array(await file.arrayBuffer())
 if(dec.decode(b.slice(0,4))!=='YCP1')fail('此文件不属于竞赛私人同步。')
 return dec.decode(await decrypt(await derive(pass,b.slice(4,20)),'activation/1',b.slice(20)))
}
