'use strict';
// Both scripts are deferred. If the first failed, leave the HTML retry link active.
if(document.querySelector('main.booting')){
  document.getElementById('bootMessage').textContent='登录组件加载失败，请检查网络后重试。';
}
// The recovery key is used only in this tab. Only public files and encrypted
// objects are fetched. No site credentials or GitHub tokens are submitted.
const resetArchiveForm=(()=>{
  const el=id=>document.getElementById(id);
  const form=el('help'), status=el('resetStatus'), submit=el('reset'), download=el('package');
  const fields=el('resetFields'), inputs=fields.querySelectorAll('input');
  const utf=new TextEncoder(), text=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const encode=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  const aes=(bytes,uses)=>crypto.subtle.importKey('raw',bytes,'AES-GCM',false,uses);
  const mode=(name,iv)=>({name:'AES-GCM',iv,additionalData:utf.encode(name)});
  async function open(key,name,b){
    return new Uint8Array(await crypto.subtle.decrypt(mode(name,b.subarray(0,12)),key,b.subarray(12)));
  }
  async function seal(key,name,b){
    const iv=random(12);
    const data=await crypto.subtle.encrypt(mode(name,iv),key,b);
    const result=new Uint8Array(data.byteLength+12);
    result.set(iv);result.set(new Uint8Array(data),12);
    return result;
  }

  // ZIP STORE. Encrypted data is incompressible. Blob parts avoid copying
  // the entire archive back into the JS heap at the end of the operation.
  function archive(){
    const parts=[],directory=[];
    const table=Uint32Array.from({length:256},(_,v)=>{
      for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);
      return v;
    });
    let offset=0;
    function header(length,signature){
      const h=new DataView(new ArrayBuffer(length));
      h.setUint32(0,signature,true);return h;
    }
    function add(name,bytes){
      const file=utf.encode(name), n=bytes.length;
      if(directory.length>=65535 || offset+n+file.length+30>0xffffffff)throw Error('size');
      let crc=-1;
      for(let i=0;i<n;i++)crc=table[(crc^bytes[i])&255]^(crc>>>8);
      const local=header(30+file.length,0x04034b50);
      local.setUint16(4,20,true);local.setUint16(12,33,true);
      local.setUint32(14,~crc,true);
      local.setUint32(18,n,true);local.setUint32(22,n,true);
      local.setUint16(26,file.length,true);
      new Uint8Array(local.buffer,30).set(file);
      const entry=header(46+file.length,0x02014b50);
      entry.setUint16(4,20,true);
      new Uint8Array(entry.buffer,6,26).set(new Uint8Array(local.buffer,4,26));
      entry.setUint32(42,offset,true);
      new Uint8Array(entry.buffer,46).set(file);
      directory.push(entry);parts.push(local,new Blob([bytes]));
      offset+=local.byteLength+n;
    }
    function finish(){
      const end=header(22,0x06054b50);
      end.setUint16(8,directory.length,true);end.setUint16(10,directory.length,true);
      const size=directory.reduce((n,v)=>n+v.byteLength,0);
      if(offset+size>0xffffffff)throw Error('size');
      end.setUint32(12,size,true);end.setUint32(16,offset,true);
      return new Blob([...parts,...directory,end],{type:'application/zip'});
    }
    return {add,finish};
  }
  let job=null;
  function clear(){
    job?.abort();job=null;
    if(download.href)URL.revokeObjectURL(download.href);
    download.removeAttribute('href');download.hidden=true;
    fields.hidden=submit.hidden=el('note').hidden=false;
    submit.disabled=false;status.textContent='';status.className='';
    for(const f of fields.querySelectorAll('button,input'))f.disabled=false;
    for(const f of inputs){f.value='';f.removeAttribute('aria-invalid')}
    el('back').textContent='←  返回登录';
  }
  function warn(message,field){
    status.className='error';status.textContent=message;
    if(!field)return;
    field.setAttribute('aria-invalid','true');field.focus();
    field.parentNode.classList.add('wrong');
    setTimeout(()=>field.parentNode.classList.remove('wrong'),380);
  }
  async function makePackage(secret,password,signal){
    const get=async name=>{
      const r=await fetch(name,{redirect:'error',credentials:'omit',cache:'no-store',signal});
      if(!r.ok)throw Error('download');
      return new Uint8Array(await r.arrayBuffer());
    };
    const sealed=path=>{
      if(!/^sealed\/[a-f0-9]{40}\.bin$/.test(path))throw Error('invalid manifest');
      return get(path);
    };
    const progress=message=>{signal.throwIfAborted();status.textContent=message};
    progress('正在验证恢复密钥…');
    const old=JSON.parse(text(await get('vault.json')));
    const owner=await aes(decode(secret),['decrypt','encrypt']);
    const oldRaw=await open(owner,'recovery',decode(old.backup)).catch(()=>{throw Error('key')});
    const oldKey=await aes(oldRaw,['decrypt']);oldRaw.fill(0);
    if(old.layout!==2)throw Error('version');
    const rawManifest=await open(oldKey,'manifest',await sealed(old.manifest));
    const size=new DataView(rawManifest.buffer,rawManifest.byteOffset).getUint32(0);
    if(size>rawManifest.length-4)throw Error('invalid manifest');
    const files=JSON.parse(text(rawManifest.subarray(4,4+size)));
    if(!Object.hasOwn(files,'index.html'))throw Error('invalid manifest');
    const meta={layout:2,version:encode(random(16)),salt:encode(random(16)),rounds:600000};
    const seed=await crypto.subtle.importKey('raw',utf.encode(password),'PBKDF2',false,['deriveKey']);
    const visitor=await crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(meta.salt),iterations:meta.rounds,hash:'SHA-256'},seed,{name:'AES-GCM',length:256},false,['encrypt']);
    const raw=random(32),key=await aes(raw,['encrypt']);
    meta.wrap=encode(await seal(visitor,'visitor',raw));
    meta.backup=encode(await seal(owner,'recovery',raw));raw.fill(0);
    const zip=archive();
    zip.add('.nojekyll',new Uint8Array());
    for(const name of ['authorize.js','card.js','cloud.js','dock.css','item.html','portfolio.js','studio.css','studio.html','studio.js','index.html','404.html','gate.js','recovery.js','client.js','gate.css','worker.js','portrait.webp','close.webp','blink.webp','pearl.webp']){
      let data=await get(name==='index.html'?name+'?gate-source=1':name);
      if(name==='index.html' && !text(data).includes('id="ownerKey"'))throw Error('version');
      if(name==='worker.js'){
        const from="const version='"+old.version+"'";
        if(!text(data).includes(from))throw Error('version');
        data=utf.encode(text(data).replace(from,"const version='"+meta.version+"'"));
      }
      zip.add(name,data);
    }
    const next=Object.create(null),entries=Object.entries(files);
    async function store(name,data){
      const id='sealed/'+Array.from(random(20),n=>n.toString(16).padStart(2,'0')).join('')+'.bin';
      const bytes=await seal(key,name,data);
      data.fill(0);signal.throwIfAborted();zip.add(id,bytes);return id;
    }
    let cursor=0,done=0;
    async function rotate(){
      while(cursor<entries.length){
        signal.throwIfAborted();
        const [name,path]=entries[cursor++];
        next[name]=await store(name,await open(oldKey,name,await sealed(path)));
        progress('正在重新加密档案　'+(++done)+' / '+entries.length);
      }
    }
    await Promise.all(Array.from({length:4},rotate));
    const encoded=utf.encode(JSON.stringify(next));
    const padded=new Uint8Array(Math.ceil((encoded.length+32)/32768)*32768-28);
    new DataView(padded.buffer).setUint32(0,encoded.length);
    padded.set(encoded,4);
    meta.manifest=await store('manifest',padded);
    zip.add('vault.json',utf.encode(JSON.stringify(meta)));
    if(JSON.parse(text(await get('vault.json'))).version!==old.version)throw Error('version');
    signal.throwIfAborted();
    return {blob:zip.finish(),version:meta.version};
  }
  form.oninput=()=>{status.textContent='';for(const f of inputs)f.removeAttribute('aria-invalid')};
  form.onsubmit=async e=>{
    e.preventDefault();
    if(job||submit.hidden)return;
    const [owner,pass,check]=inputs;
    const secret=owner.value.trim(),password=pass.value;
    if(!/^[A-Za-z0-9_-]{43}$/.test(secret)||encode(decode(secret))!==secret)return warn('请输入完整的专属恢复密钥。',owner);
    if(password.trim()!==password||password.length<6)return warn('密码至少 6 位，首尾不能有空格。建议使用长密码。',pass);
    if(password!==check.value)return warn('两次输入的密码不一致。',check);
    if(password===secret)return warn('请勿将恢复密钥用作访问密码。',pass);
    const task=job=new AbortController();
    status.className='';submit.disabled=true;el('back').textContent='取消并返回登录';
    for(const f of fields.querySelectorAll('button,input'))f.disabled=true;
    for(const button of fields.querySelectorAll('button')){
      if(button.getAttribute('aria-pressed')==='true'){
        button.previousElementSibling.type='password';
        button.setAttribute('aria-pressed','false');
        button.setAttribute('aria-label','显示'+button.previousElementSibling.getAttribute('aria-label'));
      }
    }
    for(const f of inputs)f.value='';
    try{
      const {blob,version}=await makePackage(secret,password,task.signal);
      if(job!==task)return;
      download.href=URL.createObjectURL(blob);
      download.download='private-archive-'+version+'.zip';
      fields.hidden=submit.hidden=el('note').hidden=true;
      download.hidden=false;download.focus();
      status.textContent='加密包已生成，线上密码尚未更改。请用解压后的完整内容替换原站文件并发布。原恢复密钥继续有效。';
    }catch(err){
      if(job!==task)return;
      task.abort();
      for(const f of fields.querySelectorAll('button,input'))f.disabled=false;
      if(err.message==='key')warn('恢复密钥不正确，请重新输入。',owner);
      else warn('未生成发布包。请检查网络与设备空间，刷新后重试。');
    }finally{
      if(job===task){job=null;submit.disabled=false;el('back').textContent='←  返回登录'}
    }
  };
  window.addEventListener('pagehide',clear);
  clear();
  return clear;
})();
