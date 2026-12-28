import {authorize} from './authorize.js'
const bridge=parent!==window&&parent.archiveBridge?.(window)
if(!bridge){location.replace('index.html?folder=2026#index');await new Promise(()=>{})}
const loaded=new Map()
const failed=new Set(),loading=new Set()
let dirtySave='', redrawFiles=null,originalPic=''
function refreshStatus(){
 if(saving)return
 if(dirtySave)return status('未保存 · 请重试',true)
 if(stale)return status('目录已更新',true)
 if(dirty)return status('修改未保存',true)
 if(bridge.error())return status('连接待重试',true)
 if(failed.size)return status('部分材料未加载',true)
 if(loading.size)return status('材料加载中')
 status('已同步')
}
async function loadOne(f){
 if(!f||f.local||loaded.has(f.key)||loading.has(f.key))return
 loading.add(f.key);failed.delete(f.key)
 try{loaded.set(f.key,await bridge.media(f))}
 catch{failed.add(f.key)}
 finally{loading.delete(f.key);redrawFiles?.();refreshStatus()}
}
async function hydrate(r){
 const assets=[r.cover,r.bg,...r.materials].filter(Boolean)
 let i=0
 await Promise.all(Array.from({length:3},async()=>{while(i<assets.length)await loadOne(assets[i++])}))
}
function retryButton(f){
 if(!f||url(f))return ''
 return failed.has(f.key)?'<button type="button" class="btn" data-retry="'+h(f.key)+'">重试</button>':'<small>读取中…</small>'
}
function missingImages(r){
 return [r.cover,r.bg].filter(a=>a&&!url(a)).map(a=>'<div class="file"><span>'+h(a.name)+'</span>'+retryButton(a)+'</div>').join('')
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-retry]')
 if(!button)return
 const item=db.rows.flatMap(r=>[r.cover,r.bg,...r.materials]).find(a=>a?.key===button.dataset.retry)
 if(!item)return
 button.disabled=true;button.textContent='重试中…'
 await loadOne(item)
})
async function backgrounds(){
 for(const [key,path] of [['--train','assets/competition-train.jpg'],['--snow','assets/2026-vocational-innovation-snow.png']]){
  try{document.body.style.setProperty(key,'url("'+await bridge.photo(path)+'")')}catch{}
 }
}
backgrounds()
import {card,escapeHTML as h} from './card.js'
const $=s=>document.querySelector(s),main=$('#main'),dialog=$('#layer'),panel=$('.modal'),sync=$('#sync'),q=new URLSearchParams(location.search),isDetail=location.pathname.endsWith('/item.html')
const icons={notice:'M4 4h16v16H4z M4 9h16 M4 14h16 M10 4v16',certificate:'M3 4h18v13H15 M9 17H3V4 M7 8h10 M9 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M10 19v3l2-1 2 1v-3',file:'M8 13l7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l9-9 M7 14a2 2 0 0 0 3 3l7-7'}
const icon=k=>'<svg viewBox="0 0 24 24" height="22" width="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>'
const titles={notice:'公示截图',certificate:'获奖证书',file:'附件原件'}
const url=a=>a.local?files.get(a.local).url:loaded.get(a.key)
const image=a=>/\.(png|jpe?g|webp)$/i.test(a.name)
const size=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB'
const num=i=>String(i).padStart(2,'0')
const locationOf=r=>r.changed?'item.html?id='+r.id:r.link
const watch=new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting){
  watch.unobserve(e.target)
  const row=db.rows.find(x=>x.id===Number(e.target.dataset.cover))
  bridge.picture(row).then(url=>e.target.src=url).catch(()=>{e.target.alt='重试';e.target.onclick=ev=>{ev.preventDefault();watch.observe(e.target)}})
 }
},{rootMargin:'180px'})
const options=(values,sel)=>values.map(x=>'<option '+(x===sel?'selected':'')+'>'+h(x)+'</option>').join('')
const files=new Map()
let db,editing=false,dirty=false,saving=false,stale=false,previewURL='',timer,uploads=0
function note(msg){const n=$('#toast');n.textContent=msg;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,3600)}
function status(msg,issue=false){sync.textContent=msg;sync.classList.toggle('issue',issue)}
function show(html,cls=''){
 dialog.className=cls;panel.innerHTML=html;dialog.showModal();dialog.scrollTop=0
 panel.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>dialog.close())
}
function confirmAction(title,text,action,fn){
 show('<h2>'+h(title)+'</h2><p style="margin-top:12px">'+h(text)+'</p><div class="actions"><button data-close>取消</button><button class="primary" id="ok">'+h(action)+'</button></div>','small')
 $('#ok').onclick=()=>{dialog.close();fn()}
}
async function api(path){
 if(path==='state')return bridge.state()
 return bridge.rev()
}
const draftId=crypto.randomUUID()
let saveId=crypto.randomUUID()
function saved(id){
 dirty=false;dirtySave='';status('已同步')
 location.replace('item.html?id='+id+'&saved&v=55')
}
async function change(op){
 if(saving||uploads)return note('正在处理文件，请稍等。')
 if(op.action==='save'){
  op.saveId=saveId
  if(!op.id)op.draftId=draftId
  if(dirtySave){
   // A lost PATCH response and a failed readback do not prove the write failed.
   // Check this exact draft before allocating another number or uploading files again.
   saving=true;main.inert=true;status('正在核对上次保存')
   try{
    const latest=await bridge.checkSave()
    const found=latest.rows.find(x=>x.saveId===saveId||(!op.id&&x.draftId===draftId))
    if(found?.saveId===saveId)return saved(found.id)
    if(found){
     const msg='上次已保存为第 '+num(found.id)+' 项。当前修改仍在这里，请核对原项目后编辑，未重复新建。'
     $('#info').textContent=msg;status('请核对已保存的项目',true);return note(msg)
    }
    if(latest.rev!==db.rev)stale=true
   }catch(e){status('未确认 · 请重试',true);return note(e.message)}
   finally{saving=false;main.inert=false}
  }
 }
 if(stale){
  try{
   const latest=await api('state')
   const row=state=>state.rows.find(x=>x.id===op.id)
   if(!latest.admin)return note('请重新打开管理入口。')
   if(op.action!=='save'||op.id&&JSON.stringify(row(db))!==JSON.stringify(row(latest)))return note('同一项已变更。请另开管理页核对，防止覆盖。')
   const renumber=!op.id&&latest.next!==db.next
   db=latest;stale=false
   $('#info').textContent='仅授权设备可见，保存后同步。'
   if(renumber){
    op.row.id=db.next;$('#editor .title small').textContent='第 '+num(db.next)+' 项'
    $('#editor').dispatchEvent(new Event('input'))
    return note('编号已更新，请核对封面后再次保存。')
   }
  }catch(e){return note(e.message)}
 }
 saving=true;status('正在同步')
 try{
 main.inert=true
 const result=await bridge.update({...op,rev:db.rev},files,msg=>status(msg))
 dirty=false;dirtySave='';db.rev=result.rev;status('已同步')
 if(result.id)return saved(result.id)
 const offset=window.scrollY
 db=await api('state');listing();scrollTo(0,offset);note(op.action==='move'?'已更新顺序':op.action==='restore'?'已恢复原版':'已删除私人项目')
 }catch(e){
   const msg=e instanceof TypeError?'连接中断，内容已保留，请重试。':e.message
   if(e.message.includes('另一端'))stale=true
   if(op.action==='save'){
    dirty=true;dirtySave=msg
    $('#info').textContent='尚未保存。'+msg
    $('#save').textContent='重新保存'
    status('未保存 · 请重试',true)
   }else status('同步失败',true)
   note(msg)
 }
 finally{saving=false;main.inert=false}
}
function listing(){
 const prior=$('#find'),query=prior?.value??q.get('filter')??'',filterIndex=$('#filter')?.selectedIndex||0
 const editingQuery=prior&&document.activeElement===prior,selection=editingQuery?[prior.selectionStart,prior.selectionEnd]:null
 const top=window.scrollY
 main.className='panel list'
 main.innerHTML='<div class="title"><h1>比赛管理<small>'+db.rows.length+' 项</small></h1><a class="btn primary" href="studio.html?new">＋ 新建比赛</a></div><div class="tools"><input type="search" id="find" aria-label="搜索项目" placeholder="搜索编号、赛事或作品"><select id="filter" aria-label="筛选项目"><option>全部项目</option><option>私人新增</option><option>已修改</option></select></div><div id="rows"></div>'
 const find=$('#find'),filter=$('#filter')
 find.value=query;filter.selectedIndex=filterIndex
 function update(){
 watch.disconnect()
 const entries=db.rows.filter(r=>(!filter.selectedIndex||(filter.selectedIndex===1?r.id>70:r.changed))&&[num(r.id),r.name,r.work,r.year,r.level,r.prize].join(' ').toLowerCase().includes(find.value.trim().toLowerCase()))
 $('#rows').innerHTML=entries.map(r=>`<div class="entry" data-id="${r.id}"><a href="${locationOf(r)}"><img loading="lazy" data-cover="${r.id}" alt="查看第 ${r.id} 项"></a><div><a href="${locationOf(r)}"><b>${num(r.id)}　${h(r.name)}</b></a><small>${r.year} · ${h(r.level)} · ${h(r.prize)}${r.id>70?'　私人新增':r.changed?'　已修改':''}</small></div><button data-order>排序</button><a class="btn" href="studio.html?edit=${r.id}">编辑</a>${r.id>70?'<button data-del class="danger">删除</button>':r.changed?'<button data-del>恢复</button>':''}</div>`).join('')||'<p style="text-align:center;padding:70px 0">没有符合条件的比赛</p>'
  document.querySelectorAll('[data-cover]').forEach(el=>watch.observe(el))
 }
 find.oninput=filter.onchange=update;update()
 if(editingQuery){find.focus({preventScroll:true});find.setSelectionRange(...selection)}
 scrollTo(0,top)
 $('#rows').onclick=e=>{
 const entry=e.target.closest('.entry');if(!entry)return
 const id=Number(entry.dataset.id),r=db.rows.find(r=>r.id===id)
 if(e.target.matches('[data-del]')){
 const restore=id<=70
 confirmAction(restore?'恢复这项的原始版本？':'删除这项比赛？',r.name+'。'+(restore?'补充材料也会移除。':'附件也会从当前目录移除。')+'同步后两端生效。',restore?'恢复原版':'确认删除',()=>change({action:restore?'restore':'remove',id}))
 }
 if(e.target.matches('[data-order]')){
 show(`<h2>移动第 ${num(id)} 项</h2><p>调整展示位置，封面编号保留。</p><form><label>移到第几位<input type="number" min="1" max="${db.rows.length}" value="${db.rows.indexOf(r)+1}" required></label><div class="actions"><button type="button" data-close>取消</button><button class="primary">确认移动</button></div></form>`,'small')
 panel.querySelector('form').onsubmit=e=>{e.preventDefault();const pos=panel.querySelector('input').valueAsNumber-1;dialog.close();change({action:'move',id,pos})}
 }
 }
}
const rects=boxes=>boxes.map(b=>'<span class="rect" style="left:'+b[0]*100+'%;top:'+b[1]*100+'%;width:'+b[2]*100+'%;height:'+b[3]*100+'%"></span>').join('')
function view(r,preview=false){
 const groups=Object.keys(titles).map(k=>{
 const group=r.materials.filter(f=>f.kind===k)
 if(!group.length)return ''
 return '<h3>'+titles[k]+'</h3>'+group.map(f=>{
 const link=url(f)
 if(!link)return '<div class="file">'+icon(k)+'<span>'+h(f.name)+'</span>'+(preview?'<small>暂未加载</small>':retryButton(f))+'</div>'
 return (image(f)?'<div class="canvas" tabindex="0" role="button" aria-label="放大图片"><img alt="'+h(f.name)+'" src="'+link+'">'+rects(f.boxes||[])+'</div>':'')+`<div class="file">${icon(k)}<span>${h(f.name)}　<small>${size(f.size)}</small></span><a class="btn" href="${link}" download="${h(f.name)}">下载原件</a></div>`
 }).join('')
 }).join('')
 return `<article class="viewer" ${r.bg&&url(r.bg)?'style="--back:url('+url(r.bg)+')"':''}><div class="summary"><div class="between"><b>№ ${num(r.id)}　/　${r.year}</b><span>${h(r.level)} · ${h(r.prize)}</span></div><h1>${h(r.name||'比赛名称')}</h1><div class="muted">${h(r.work)}</div>${r.link?'<a class="btn" href="'+r.link+'" data-original>查看原有证明及下载 ↗</a>':''}</div>${preview?'':missingImages(r)}${groups||(!r.link?'<p style="margin-top:90px;text-align:center">尚未添加证明材料</p>':'')}</article>`
}
function attachZoom(node){
 node.querySelectorAll('.canvas').forEach(c=>{
 const zoom=()=>{
  const zoomed=c.closest('.viewport')
  if(zoomed){zoomed.replaceWith(c);c.style.width='';c.style.maxWidth='';c.style.cursor='';return}
  const area=document.createElement('div');area.className='viewport'
  c.replaceWith(area);area.append(c);c.style.maxWidth='none';c.style.width=Math.max(c.querySelector('img').naturalWidth,area.clientWidth*1.6)+'px';c.style.cursor='zoom-out'
 }
 c.onclick=zoom;c.onkeydown=e=>{if(e.key==='Enter')zoom()}
 })
}
function detail(){
 const r=db.rows.find(x=>x.id===Number(q.get('id')))
 if(!r){main.innerHTML='<div class="panel"><h2>此项目已移除</h2><a class="btn" href="index.html?folder=2026#index">返回目录</a></div>';return}
 if(!r.changed)return bridge.original(r.link)
 document.title=r.name
 main.innerHTML=(db.admin?`<div class="title"><a href="studio.html">管理项目</a><div class="actions"><a class="btn" href="studio.html?edit=${r.id}">编辑项目</a><a class="btn primary" href="studio.html?new">＋ 新建比赛</a></div></div>`:'')+view(r)
 attachZoom(main)
 if(q.has('saved')){q.delete('saved');note('已保存到私有仓库');history.replaceState({},'','item.html?id='+r.id+'&v=55')}
}
function annotate(item,done){
 const boxes=structuredClone(item.boxes||[]);let active=boxes.length-1,drag=null
 show(`<div class="modalTitle"><h2>标注公示</h2><div class="actions"><button id="zoom">放大原图</button><button id="undo">撤销</button><button id="drop">删除选框</button></div></div>
 <p>从空白处拖出红框。拖动框内可移动，拖动右下角可调整大小。</p><div class="viewport"><div class="canvas drawing"><img draggable="false" src="${url(item)}" alt="完整公示截图"><div id="marks"></div></div></div>
 <div class="foot"><p id="counter"></p><div class="actions"><button data-close>取消</button><button class="primary" id="accept">完成标注</button></div></div>`,'wide')
 const c=$('.drawing'),states=[]
 function draw(){
 $('#marks').innerHTML=rects(boxes);const el=c.querySelectorAll('.rect')[active];el?.classList.add('active')
 $('#counter').textContent=boxes.length+' 个红框 · 原件保持不变'
 $('#drop').disabled=active<0;$('#undo').disabled=!states.length
 }
 draw()
 $('#zoom').onclick=e=>{const large=c.style.width!=='';c.style.width=large?'':Math.max(c.querySelector('img').naturalWidth,c.clientWidth*1.65)+'px';e.target.textContent=large?'放大原图':'适应宽度'}
 $('#drop').onclick=()=>{states.push(structuredClone(boxes));boxes.splice(active,1);active=boxes.length-1;draw()}
 $('#undo').onclick=()=>{boxes.splice(0,boxes.length,...states.pop());active=boxes.length-1;draw()}
 const point=e=>{const r=c.getBoundingClientRect();return [Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))]}
 c.onpointerdown=e=>{
 if(drag||e.button!==0)return
 const [x,y]=point(e);active=Array.from(c.querySelectorAll('.rect')).indexOf(e.target)
 const prev=structuredClone(boxes),start=active<0
 if(start)active=boxes.push([x,y,0,0])-1
 const [l,t,w,b]=boxes[active],r=c.getBoundingClientRect()
 const resize=!start&&Math.abs(x-l-w)*r.width<14&&Math.abs(y-t-b)*r.height<14
 drag={start,resize,x,y,l,t,w,b,prev,id:e.pointerId};c.setPointerCapture(e.pointerId);draw()
 }
 c.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const [a,b]=point(e),d=drag
 boxes[active]=d.start?[Math.min(a,d.x),Math.min(b,d.y),Math.abs(a-d.x),Math.abs(b-d.y)]:d.resize?[d.l,d.t,Math.max(0,a-d.l),Math.max(0,b-d.t)]:[Math.min(1-d.w,Math.max(0,d.l+a-d.x)),Math.min(1-d.b,Math.max(0,d.t+b-d.y)),d.w,d.b];draw()
 }
 c.onpointerup=c.onpointercancel=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const [, ,w,b]=boxes[active]
 if(e.type==='pointercancel'||w*c.clientWidth<4||b*c.clientHeight<2){boxes.splice(0,boxes.length,...drag.prev);active=boxes.length-1}
 else if(JSON.stringify(drag.prev)!==JSON.stringify(boxes))states.push(drag.prev)
 drag=null;draw()
 }
 $('#accept').onclick=()=>{item.boxes=boxes;dialog.close();done()}
}
function editor(){
 editing=true
 const id=Number(q.get('edit')),old=db.rows.find(r=>r.id===id)
 if(id&&!old)return detail()
 const r=old?structuredClone(old):{id:db.next,name:'',year:Number(q.get('year'))||new Date().getFullYear(),level:'校级',work:'',prize:'二等奖',materials:[]}
 const levels=['校级','市级','省级','国家级','国际级','其他'],prizes=['特等奖','一等奖','二等奖','三等奖','团体一等奖','团体二等奖','团体三等奖','优秀奖','金奖','银奖','铜奖','晋级','立项','结项','课题','一般课题','理论测试晋级']
 const custom=!prizes.includes(r.prize)
 main.className='panel'
 main.innerHTML=`<form id="editor">
 <div class="title"><h1>${id?'编辑比赛':'新建比赛'}<small>第 ${num(r.id)} 项</small></h1><a href="studio.html" class="btn">管理项目</a></div>
 <div class="editor"><div>
 <div class="paper"><img id="sample" alt="蓝色封面预览"><span id="caption">自动排版</span></div>
 <div class="swap"><button type="button" data-pick="cover">更换封面</button><button type="button" data-pick="bg">更换背景</button></div>
 <div class="caption"><button class="flat" type="button" id="auto">使用自动封面</button><button class="flat" type="button" id="resetBg">恢复默认背景</button></div>
 </div><section>
 <label>比赛名称<input name="name" value="${h(r.name)}" required maxlength="130" placeholder="输入比赛全称" autocomplete="off"></label>
 <div class="fields">
 <label>年份<input name="year" type="number" required min="1900" max="2100" value="${r.year}"></label>
 <label>比赛级别<select name="level">${options([...new Set([...levels,r.level])],r.level)}</select></label>
 <label>奖项<select name="prize">${options([...prizes,'自定义'],custom?'自定义':r.prize)}</select></label>
 </div>
 <label id="custom">自定义奖项<input name="other" maxlength="30" value="${custom?h(r.prize):''}" placeholder="填写证书上的奖项"></label>
 <label>作品名称 <small>选填</small><input name="work" maxlength="120" value="${h(r.work)}" placeholder="填写参赛作品或团队名称"></label>
 <div class="material"><div class="between"><h3>证明材料</h3><small>支持多选和拖入</small></div>
 <div class="uploads">${Object.keys(titles).map(k=>'<button type="button" data-pick="'+k+'">'+icon(k)+titles[k]+'</button>').join('')}</div>
 <p>图片、PDF、Word、Excel · 单个文件最多 40 MB，最多 60 个附件。</p>
 <p id="quota" aria-live="polite"></p><p id="limit" role="alert"></p>
 ${r.link?'<p>原有证明和附件保留在<a href="'+r.link+'" data-original>原始档案 ↗</a>，可在这里补充材料。</p>':''}
 <div id="uploads"></div></div>
 </section></div>
 <div class="foot"><p id="info">仅授权设备可见，保存后同步。</p><div class="actions"><button class="flat" type="button" id="cancel">取消</button><button type="button" id="preview">预览详情</button><button class="primary" id="save">保存比赛</button></div></div></form>`
 const f=$('#editor'),el=f.elements
 function syncRow(){
  const custom=el.prize.value==='自定义'
  $('#custom').hidden=!custom;el.other.required=custom
  Object.assign(r,{name:el.namedItem('name').value.trim(),work:el.work.value.trim(),prize:custom?el.other.value.trim():el.prize.value,year:Number(el.year.value),level:el.level.value})
  const fromOriginal=old&&(!old.changed||old.keepPic)&&!['year','name','level','prize'].some(k=>old[k]!==r[k])&&!r.auto
  if(previewURL)URL.revokeObjectURL(previewURL)
  const sample=$('#sample')
  if(r.cover&&url(r.cover))sample.src=url(r.cover)
  else if(fromOriginal&&originalPic)sample.src=originalPic
  else{previewURL=URL.createObjectURL(new Blob([card(r)],{type:'image/svg+xml'}));sample.src=previewURL}
  $('.paper').style.setProperty('--bg',r.bg&&url(r.bg)?'url('+url(r.bg)+')':"var(--snow,none)")
  $('#caption').textContent=r.cover?'自定义封面 · 请核对奖项':fromOriginal?'原始封面':'自动排版 · 实时预览'
  $('#auto').hidden=!r.cover&&!fromOriginal;$('#resetBg').hidden=!r.bg
 }
 function modified(){saveId=crypto.randomUUID();dirty=true;syncRow();refreshStatus()}
 f.oninput=modified;syncRow()
 const localSize=skip=>[r.cover,r.bg,...r.materials].reduce((n,f)=>n+(f?.local&&f!==skip?f.size:0),0)
 function renderFiles(){
  $('#quota').textContent='附件 '+r.materials.length+' / 60 · 本次上传 '+(localSize()/1048576).toFixed(1)+' / 100 MB（含封面与背景）'
  $('#uploads').innerHTML=missingImages(r)+r.materials.map((a,i)=>`<div class="file" data-index="${i}">${image(a)&&url(a)?'<img src="'+url(a)+'" alt="">':icon(a.kind)}<span title="${h(a.name)}">${h(a.name)}<br><small>${titles[a.kind]} · ${size(a.size)}</small></span>${!url(a)?retryButton(a):a.kind==='notice'?'<button type="button" data-mark>'+(a.boxes?.length?'红框 × '+a.boxes.length:'画红框')+'</button>':''}<button type="button" class="danger" data-remove aria-label="移除附件">移除</button></div>`).join('')
 }
 redrawFiles=()=>{syncRow();renderFiles()}
 renderFiles()
 function forget(item){$('#limit').textContent='';if(item?.key)failed.delete(item.key);if(item?.local){URL.revokeObjectURL(url(item));files.delete(item.local)}}
 $('#uploads').onclick=e=>{
  const x=e.target.closest('[data-index]');if(!x)return
  const i=Number(x.dataset.index)
  if(e.target.hasAttribute('data-mark'))annotate(r.materials[i],()=>{modified();renderFiles()})
  if(e.target.hasAttribute('data-remove')){forget(r.materials[i]);r.materials.splice(i,1);modified();renderFiles()}
 }
 for(const [key,k] of [['#auto','cover'],['#resetBg','bg']])$(key).onclick=()=>{forget(r[k]);delete r[k];if(k==='cover')r.auto=true;modified();renderFiles()}
 const images='.png,.jpg,.jpeg,.webp',formats=images+',.docx,.doc,.pdf,.xls,.xlsx'
 async function add(kind,list){
  const single=['cover','bg'].includes(kind)
  if(single&&list.length>1)return note('封面或背景每次选择一张图片。')
  if(uploads)return note('正在处理上一批文件，请稍等。')
  const warn=msg=>{$('#limit').textContent=msg;note(msg)}
  $('#limit').textContent=''
  if(!single&&r.materials.length+list.length>60)return warn('已选 '+r.materials.length+' 个，本次超出 '+(r.materials.length+list.length-60)+' 个。请减少后重新选择，本批未添加。')
  if(list.some(f=>f.size>40*1048576))return warn('单个文件不能超过 40 MB，本批未添加。')
  if(localSize(single?r[kind]:null)+list.reduce((n,f)=>n+f.size,0)>100*1048576)return warn('本次上传总量超过 100 MB，请分批保存。本批未添加。')
  uploads++;$('#save').disabled=true
  try{
   for(const file of list){
    if(!file.size||file.size>40*1024*1024){note('请使用小于 40 MB 的非空文件。');continue}
    if(!image(file)&&(single||kind==='notice'||!/\.(pdf|xlsx?|docx?)$/i.test(file.name))){note(single||kind==='notice'?'请选择 PNG、JPG 或 WebP 图片。':'不支持该文件格式。');continue}
    const item={local:crypto.randomUUID(),kind,name:file.name,size:file.size,boxes:[]}
    const src=URL.createObjectURL(file)
    if(image(file)){
     try{const img=new Image();img.src=src;await img.decode()}catch{URL.revokeObjectURL(src);note('图片无法打开，请重新选择。');continue}
    }
    files.set(item.local,{file,url:src})
    if(single){forget(r[kind]);r[kind]=item}else r.materials.push(item)
    modified();renderFiles()
   }
  }finally{uploads--;$('#save').disabled=!!uploads}
 }
 document.querySelectorAll('[data-pick]').forEach(btn=>{
  const k=btn.dataset.pick
  btn.onclick=()=>{
   const input=document.createElement('input');input.type='file';input.multiple=!['cover','bg'].includes(k)
   input.accept=['cover','bg','notice'].includes(k)?images:formats
   input.onchange=()=>add(k,Array.from(input.files));input.click()
  }
  btn.ondragover=e=>{e.preventDefault();btn.classList.add('over')}
  btn.ondragleave=()=>btn.classList.remove('over')
  btn.ondrop=e=>{e.preventDefault();btn.classList.remove('over');add(k,Array.from(e.dataTransfer.files))}
 })
 $('#preview').onclick=()=>{syncRow();show('<div class="modalTitle"><h2>详情预览</h2><button data-close>继续编辑</button></div>'+view(r,true),'wide');attachZoom(panel)}
 $('#cancel').onclick=()=>{const leave=()=>{dirty=false;bridge.close()};if(dirty)confirmAction('放弃这次修改？','尚未保存的内容会丢失。','放弃修改',leave);else leave()}
 f.onsubmit=e=>{
  e.preventDefault();syncRow()
  if(!r.name||!r.prize)return note('请填写比赛名称及奖项。')
  change({action:'save',id,row:r})
 }
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
 document.addEventListener('click',e=>{
  const a=e.target.closest('a[href]');if(!dirty||!a||a.hasAttribute('download')||e.defaultPrevented)return
  e.preventDefault();confirmAction('离开编辑？','尚未保存的内容会丢失。','离开',()=>{dirty=false;navigate(a)})
 })
}
function navigate(a){
 const link=a.getAttribute('href')
 if(link.startsWith('index.html'))return bridge.close()
 if(db?.rows.some(r=>r.link===link))return bridge.original(link)
 const next=new URL(a.href);next.searchParams.set('v','55');location.href=next.href
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]')
 if(!a||a.hasAttribute('download')||a.target||dirty||e.defaultPrevented)return
 e.preventDefault();if(!saving)navigate(a)
})
async function start(){
 if(q.has('connect'))return authorize(bridge,main,sync)
 db=await api('state')
 const r=db.rows.find(x=>x.id===Number(q.get(isDetail?'id':'edit')))
 if(r?.pic&&q.has('edit'))bridge.photo(r.pic).then(src=>{originalPic=src;redrawFiles?.()}).catch(()=>{})
 status(bridge.error()?'连接待重试':'已同步',!!bridge.error())
 if(isDetail){redrawFiles=detail;detail()}
 else if(q.has('new')||q.has('edit'))editor()
 else listing()
 if(r)void hydrate(r)
}
async function poll(){
 if(document.hidden||saving||!db||!main.childElementCount)return
 try{
 const next=await api('rev',{signal:AbortSignal.timeout(4000)})
 if(next.rev!==db.rev||next.admin!==db.admin){
  if(!editing&&dialog.open){status('请先关闭弹窗再核对',true);return}
  if($('#rows')&&!dialog.open){db=await api('state');stale=false;listing();refreshStatus();return}
  if(!dirty&&!uploads&&!dialog.open){location.reload();return}
  stale=true;status('目录已更新',true);if($('#info'))$('#info').textContent='另一端有修改。保存时将核对是否冲突。'
 }else refreshStatus()
 }catch{if(dirty)refreshStatus();else status('连接中断',true)}
}
start().catch(e=>{main.textContent=e.message+'　';const b=document.createElement('button');b.textContent='重试';b.onclick=()=>location.reload();main.append(b);status('无法连接',true)})
setInterval(poll,3200);addEventListener('pageshow',poll);document.addEventListener('visibilitychange',poll)
