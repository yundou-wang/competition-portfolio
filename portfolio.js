import {Cloud,activation,openActivation} from './cloud.js?v=55'
import {card} from './card.js'
const by=s=>document.querySelector(s)
const css=document.createElement('link')
css.rel='stylesheet';css.href=new URL('dock.css?v=54',import.meta.url);document.head.append(css)
const site=new URL('./',location.href)
function parse(a,i){
 const alt=a.querySelector('img').alt,label=a.getAttribute('aria-label')||'',link=a.getAttribute('href')
 const p=new URL(link,site)
 if(!p.href.startsWith(site.href)||!/^[-a-z0-9]+\.html$/i.test(link))throw Error('请重新加载竞赛目录。')
 const year=Number(a.dataset.year||link.match(/20\d\d/)?.[0]||2026)
 const level=alt.match(/国家级|[省市校]级/)?.[0]||''
 const prize=alt.match(/一般课题/)?.[0]||label.match(/团体[一二三]等奖/)?.[0]||alt.match(/团体二等奖|[一二三特]等奖|优秀奖|理论测试晋级/)?.[0]||'课题'
 const name=alt.replace(/^\d+\s*(?:号)?\s*/,'').replace(/^(?:国家级|[省市校]级)[^，]*，/,'').replace(/^20\d\d\s*年\s*/,'').replace(/，?《[^》]+》$/,'').replace(/(?:国赛|[省市校]级)?(?:团体二等奖|[一二三特]等奖|优秀奖|理论测试晋级)$/,'').trim().replace(/[·，]+$/,'').trim()
 const work=a.dataset.title||label.match(/《([^》]+)》/)?.[1]||''
 return {id:i+1,year,name,prize,level,link,pic:a.querySelector('img').getAttribute('src'),work:work===name?'':work,materials:[]}
}
export async function mount(lite){
 const source=lite?.home||document,items=[...source.querySelectorAll('.award-rail .award-item')]
 if(!items.length||by('#managerDock'))return
 const base=items.map(parse)
 const instruction=by('.gallery-instruction')
 if(instruction)instruction.textContent='左右滑动、拖动或方向键'
 if(base.length!==70)throw Error('版本不匹配')
 let temporary=false,authChanging=false,restoring=true
 let cloud=new Cloud(base),frame,showing='',initial=true,working=false,offline=false,active=true,allowRail=true
 const cached='portfolio.restore.once'
 function redraw(back=false){
  if(lite){render();return}
  if(temporary){showing=cloud.head;status('临时授权 · 管理项目');return}
  try{
    sessionStorage.setItem(cached,String(Date.now()))
    if(back){
     const focus=sections().find(s=>{const r=s.getBoundingClientRect();return r.top<=innerHeight/2&&r.bottom>=innerHeight/2})
     sessionStorage.setItem(cached+'.folder',focus?.id||'index')
    }
   }catch{}
  location.reload()
 }
 const dock=document.createElement('aside')
 dock.id='managerDock';dock.hidden=true
 dock.innerHTML='<button id="personal">私人同步</button><button id="manage">管理项目</button><button class="new" id="create">＋ 新建比赛</button>'
 if(lite){dock.className='compact';by('.rd-head').prepend(dock)}else document.body.append(dock)
 const icon=by('#personal'),list=by('#manage'),add=by('#create')
 const sections=()=>[...document.querySelectorAll('[data-folder-year]')]
 function visible(){
  dock.hidden=!lite&&!sections().some(section=>{
   const bounds=section.getBoundingClientRect()
   return (bounds.top<innerHeight*.25||location.hash==='#'+section.id&&bounds.top<innerHeight)&&bounds.bottom>=innerHeight*.5
  })
 }
 visible();window.addEventListener('scroll',visible,{passive:true});addEventListener('resize',visible)
 function status(msg){
  list.hidden=add.hidden=!cloud.head
  icon.textContent=msg||(cloud.head?'已同步':'私人同步')
  icon.className=offline?'warning':cloud.head?'connected':''
 }
 status()
 const sizes={studio:'studio.html?v=55',detail:'item.html',auth:'studio.html?connect'}
 function open(path){
  if(!active)return
  if(frame)frame.remove()
  frame=document.createElement('iframe');frame.id='archiveStudio';frame.title='私人比赛管理'
  frame.referrerPolicy='no-referrer';const next=new URL(path,import.meta.url);next.searchParams.set('v','55');frame.src=next
  document.body.append(frame);frame.focus()
 }
 function close(){
  if(authChanging||cloud.busy)return
  frame?.remove();frame=null
  if(!lite&&showing!==(cloud.head||''))redraw(true)
  else if(lite)render()
 }
 function original(link){
  if(!base.some(r=>r.link===link))return
  if(lite){frame?.remove();frame=null;lite.detail(link)}
  else location.assign(new URL(link,site))
 }
 const localPics=new Map()
 async function picture(r){
  if(r.cover)return cloud.media(r.cover)
  if(r.pic&&(!r.changed||r.keepPic)){
   if(!lite)return new URL(r.pic,site).href
   return lite.photo(r.pic)
  }
  const id=cloud.head+':'+r.id
  if(!localPics.has(id))localPics.set(id,URL.createObjectURL(new Blob([card(r)],{type:'image/svg+xml'})))
  return localPics.get(id)
 }
 function render(){
  if(!active)return
  const rows=cloud.head?cloud.state().rows:base
  if(lite){lite.update(rows,picture,id=>open('item.html?id='+id));showing=cloud.head;return}
  if(!allowRail)return
  // Keep legacy items in the original folder unless their year was explicitly changed.
  const groups=new Map([[2026,[]],[2027,[]]])
  const rail=items[0].parentNode.parentNode
  const template=rail.closest('.folder-content').cloneNode(true)
  template.querySelector('.award-rail').replaceChildren()
  const empty=by('#index-2027').cloneNode(true)
  for(const r of rows){
   const year=base[r.id-1]?.year===r.year?2026:r.year
   if(!groups.has(year))groups.set(year,[])
   groups.get(year).push(makeSlot(r))
  }
  function makeSlot(r){
   const slot=r.id<=base.length?items[r.id-1].parentNode:document.createElement('div')
   slot.className='award-slot';slot.dataset.archiveId=r.id
   if(!r.changed)return slot
   const a=document.createElement('a'),img=new Image()
   a.className='award-item';a.href='#private-'+r.id
   Object.assign(a.dataset,{year:r.year,level:r.level,prize:r.prize,title:r.work,contest:r.name})
   img.alt=[String(r.id).padStart(2,'0'),r.level,r.year+'年',r.name,r.prize].join(' ')
   a.setAttribute('aria-label','查看'+img.alt)
   img.width=img.height=1254;img.style.cssText='object-fit:contain;filter:none;clip-path:none'
   if(r.keepPic)img.src=r.pic
   else {
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(card(r))
    if(r.cover)picture(r).then(u=>img.src=u).catch(()=>{img.title='自定义封面暂未加载，点击查看材料';status('封面待重试')})
   }
   a.append(img);slot.replaceChildren(a);return slot
  }
  const ordered=[2026,2027,...[...groups.keys()].filter(y=>y!==2026&&y!==2027).sort((a,b)=>a-b)]
  let previous
  for(const year of ordered){
   const id=year===2026?'index':'index-'+year
   let section=by('#'+id)
   if(!section){
    section=empty.cloneNode(true)
    section.id=id;section.dataset.folderYear=year
    const heading=section.querySelector('h2')
    heading.id='index-title-'+year;section.setAttribute('aria-labelledby',heading.id)
    section.querySelector('.folder-title strong').textContent=year
    const toggle=section.querySelector('.folder-toggle'),panel=section.querySelector('.folder-panel')
    panel.id='folder-contents-'+year;toggle.setAttribute('aria-controls',panel.id)
    previous.after(section)
   }
   if(previous&&year!==2027){
    const back=section.querySelector('.index-bottom a')
    back.href='#'+previous.id;back.textContent='返回 '+previous.dataset.folderYear+' 目录 ↑'
    const next=by('#index .index-next-year').cloneNode(false)
    next.href='#'+id;next.textContent=year+' 作品目录 ↓'
    previous.querySelector('.index-bottom').append(next)
   }
   previous=section
   const nodes=groups.get(year),panel=section.querySelector('.folder-panel')
   if(!nodes.length){
    if(year===2026){
     panel.replaceChildren(empty.querySelector('.folder-empty').cloneNode(true))
     section.querySelector('.folder-total')?.remove()
    }
    continue
   }
   if(year!==2026){
    const content=template.cloneNode(true)
    content.querySelector('.award-rail').id='award-rail-'+year
    for(const b of content.querySelectorAll('[aria-controls]'))b.setAttribute('aria-controls','award-rail-'+year)
    panel.replaceChildren(content)
    const count=document.createElement('span');count.className='folder-total'
    section.querySelector('.folder-title').after(count)
   }
   section.querySelector('.award-rail').replaceChildren(...nodes)
  }
  visible()
  showing=cloud.head
 }
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a')
  if(!a||!a.hash.startsWith('#private-')||!cloud.head)return
  const id=Number(a.hash.slice(9))
  if(!cloud.data.changes.some(x=>x.id===id))return
  e.preventDefault();e.stopPropagation();open('item.html?id='+id)
 },true)
 async function poll(force=false){
  if(!active||restoring||working||!cloud.token||document.hidden||cloud.busy)return
  working=true
  try{
   if(!cloud.head||offline)await cloud.verify()
   await cloud.refresh()
   offline=false;status()
   if(!initial&&!frame&&showing!==cloud.head){
    if(lite)render()
    else if(!document.activeElement?.matches('input,textarea')&&!by('.af-launch[aria-expanded=true]'))redraw()
    else status('目录有更新')
   }
  }catch(e){offline=true;status('同步待重试');icon.title=e.message}
  finally{working=false}
 }
 icon.onclick=()=>open(sizes.auth)
 list.onclick=()=>open(sizes.studio)
 add.onclick=()=>{
  const current=lite?null:sections().find(s=>{const r=s.getBoundingClientRect();return r.top<=innerHeight/2&&r.bottom>=innerHeight/2})
  open('studio.html?new'+(current?'&year='+current.dataset.folderYear:''))
 }
 window.archiveBridge=child=>{
  if(!active||child!==frame?.contentWindow||child.location.origin!==location.origin)throw Error('请从已解锁的目录进入。')
  return {
   close,original,connected:()=>!!cloud.head,error:()=>offline?icon.title:'',
   async connect(token,pass,file,remember){
    if(restoring||working||cloud.busy)throw Error('正在同步，请稍后再试。')
    authChanging=true;working=true
    try{
     if(file)token=await openActivation(file,pass)
     const fresh=new Cloud(base)
     await fresh.connect(token,pass,remember)
     cloud.dispose();cloud=fresh;temporary=!remember;offline=false;status();notify();return true
    }finally{authChanging=false;working=false}
   },
   async pack(pass){
    const data=await activation(cloud.token,pass)
    return URL.createObjectURL(data)
   },
   async forget(){if(restoring||working||cloud.busy)throw Error('正在同步，请稍后再试。');await cloud.forget();temporary=false;offline=false;status();notify();close()},
   state:()=>cloud.state(),
   async checkSave(){
    await cloud.verify()
    await cloud.refresh()
    offline=false;status()
    return cloud.state()
   },
   rev:async()=>{if(offline)throw Error('连接中断');return {admin:true,rev:cloud.head}},
   retry:()=>poll(true),
   update:async(op,files,progress)=>{
    try{const res=await cloud.update(structuredClone(op),files,progress);offline=false;status();return res}
    catch(e){if(e.message.includes('另一端'))await poll(true);else{offline=true;icon.title=e.message;status('同步待重试')}throw e}
   },
   media:f=>cloud.media(f),picture,
   photo:async n=>lite?lite.photo(n):new URL(n,site).href
  }
 }
 let bus
 try{bus=new BroadcastChannel('portfolio-private-grant-v1')}catch{}
 function notify(){bus?.postMessage('changed')}
 if(bus)bus.onmessage=()=>{if(active)location.reload()}
 let wait=4200,backTo=''
 try{
  if(Date.now()-Number(sessionStorage.getItem(cached))<120000)wait=45000
  if(wait===45000)backTo=sessionStorage.getItem(cached+'.folder')||''
  sessionStorage.removeItem(cached+'.folder');sessionStorage.removeItem(cached)
 }catch{}
 
 const ready=cloud.restore().then(ok=>{
  if(!active||!ok)return
  if(!frame&&(allowRail||lite))render()
  else if(!frame&&!lite){
   if(wait===45000){showing=cloud.head;status('请刷新目录');return}
   redraw()
  }
  status()
 }).catch(e=>{offline=true;icon.title=e.message;status('检查授权')}).finally(()=>{restoring=false})
 await Promise.race([ready,new Promise(r=>setTimeout(r,wait))])
 allowRail=false;initial=false
 // On an authenticated reload Chrome can restore the login page's scroll offset
 // just after pageshow. Recheck once, without interrupting user navigation.
 const returning=/^index(?:-[0-9]{4})?$/.test(backTo)
 if(!lite&&(returning||/^#index(?:-[0-9]{4})?$/.test(location.hash))){
  const hash=location.hash
  const target=(returning?document.getElementById(backTo):by(hash))||by('#index')
  const pending=new AbortController()
  const cancel=()=>pending.abort()
  for(const event of ['wheel','touchstart','pointerdown','keydown','hashchange','pagehide']){
   window.addEventListener(event,cancel,{signal:pending.signal,capture:true,passive:true})
  }
  const jump=()=>{
   if(pending.signal.aborted||!active||frame||location.hash!==hash)return
   if(target&&(returning||window.scrollY<2))target.scrollIntoView({behavior:'instant'})
   visible()
  }
  jump()
  const settle=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{jump();cancel()}))
  if(document.readyState==='complete')settle()
  else addEventListener('pageshow',settle,{once:true,signal:pending.signal})
 }
 const tick=setInterval(()=>poll(),12000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()})
 window.addEventListener('pageshow',e=>{if(e.persisted)poll()})
 function exit(){
  active=false;bus?.close();clearInterval(tick);frame?.remove();dock.remove();delete window.archiveBridge
  cloud.dispose();localPics.forEach(u=>URL.revokeObjectURL(u))
 }
 window.addEventListener('pagehide',e=>{if(!e.persisted)exit()})
 window.addEventListener('pageshow',e=>{if(e.persisted&&cloud.head)location.reload()})
 if(lite)lite.onClose(exit)
}
