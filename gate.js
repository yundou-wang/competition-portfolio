'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const pass=el('pass'), submit=el('unlock'), error=el('error');
  const sw=navigator.serviceWorker;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const panel=document.querySelector('section');
  const glare=document.querySelector('.gleam');
  const portrait=document.querySelector('.illustration img:not(.detail)');
  const skin=new Image();
  skin.src='./blink.webp';
  panel.hidden=false;
  const motion=portraitMotion(document.querySelector('.blink'),portrait,skin,reduce,panel);
  // The previous worker only allowed PNG art. Retry the three public layers
  // after takeover without interrupting typing or reloading the form.
  if(sw?.controller){
    function refreshArt(version){
      portrait.src='./portrait.webp?'+version;
      skin.src='./blink.webp?'+version;
      document.querySelector('main').style.backgroundImage='url("./pearl.webp?'+version+'")';
    }
    sw.addEventListener('controllerchange',()=>{
      if(!portrait.naturalWidth||!skin.naturalWidth)refreshArt('updated');
    },{once:true});
    if(portrait.complete&&!portrait.naturalWidth)refreshArt('retry');
  }
  let reflection;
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
    const t=setTimeout(()=>reject(Error('timeout')),data.op==='unlock'?120000:20000);
    ch.port1.onmessage=e=>{clearTimeout(t);resolve(e.data)};
    sw.controller.postMessage(data,[ch.port2]);
  });
  const eyes=document.querySelectorAll('.field button');
  let revealTimer;
  function show(button,visible){
    const input=button.previousElementSibling;
    input.type=visible?'text':'password';
    button.setAttribute('aria-pressed',String(visible));
    button.setAttribute('aria-label',(visible?'隐藏':'显示')+(input.getAttribute('aria-label')||'密码'));
  }
  function conceal(){
    clearTimeout(revealTimer);
    for(const button of eyes)show(button,false);
    motion.cover(false);
  }
  for(const button of eyes)button.onclick=()=>{
    const wasPressed=button.getAttribute('aria-pressed')==='true';
    conceal();
    if(!wasPressed){
      const wait=motion.cover(true);
      // Keep masking until the eyelids meet. A second press cancels a pending reveal.
      button.setAttribute('aria-pressed','true');
      button.setAttribute('aria-label','隐藏'+(button.previousElementSibling.getAttribute('aria-label')||'密码'));
      const reveal=()=>{
        if(button.disabled||button.closest('form').hidden)return conceal();
        motion.finishCover();
        show(button,true);
      };
      if(wait)revealTimer=setTimeout(reveal,wait);
      else reveal();
    }
    button.previousElementSibling.focus();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)conceal()});
  addEventListener('pagehide',()=>{pass.value='';conceal()});
  el('help').addEventListener('submit',conceal);
  const recoveryNotice=el('recoveryNotice');
  el('recoveryScript').addEventListener('load',()=>{
    if(el('help').onsubmit)recoveryNotice.hidden=true;
  });
  function toggle(help){
    if(!el('help').onsubmit || typeof resetArchiveForm!=='function'){
      conceal();
      recoveryNotice.hidden=false;
      return;
    }
    recoveryNotice.hidden=true;
    resetArchiveForm();
    pass.value='';error.textContent='';pass.removeAttribute('aria-invalid');
    conceal();
    el('login').hidden=help;el('help').hidden=!help;
    panel.setAttribute('aria-labelledby',help?'recoveryTitle':'title');
    (help?el('ownerKey'):pass).focus();
  }
  function enter(manual=false){
    if(!manual||reduce.matches)return location.reload();
    motion.depart();
    const box=submit.getBoundingClientRect();
    document.body.style.setProperty('--originX',(box.left+box.width/2)+'px');
    document.body.style.setProperty('--originY',(box.top+box.height/2)+'px');
    document.querySelector('main').inert=true;
    document.body.classList.add('leaving');
    // Only carry a short-lived animation cue across the authenticated navigation.
    setTimeout(()=>{
      try{sessionStorage.setItem('archive:arrival:'+location.pathname,String(Date.now()))}catch{}
      location.reload();
    },800);
  }
  el('forgot').onclick=()=>toggle(true);
  el('back').onclick=()=>toggle(false);
  document.onkeydown=e=>{if(e.key==='Escape'&&!el('help').hidden)toggle(false)};
  pass.oninput=()=>{error.textContent='';pass.removeAttribute('aria-invalid')};
  // Snapshot the submitted value before any network wait or password-manager update.
  el('login').onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled)return;
    const input=pass.value.trim();
    if(!input){error.textContent='请输入访问密码。';pass.focus();return}
    const bytes=new TextEncoder().encode(input);
    error.textContent='';submit.disabled=true;el('forgot').disabled=true;
    conceal();
    pass.readOnly=true;el('eye').disabled=true;
    submit.setAttribute('aria-busy','true');
    const controller=new AbortController();
    const deadline=setTimeout(()=>controller.abort(),90000);
    let stage='config';
    const slow=setTimeout(()=>{
      submit.querySelector('span').textContent=stage==='session'?'正在加载档案…':'网络较慢，正在连接…';
    },8000);
    const waiting=setTimeout(()=>{
      el('progress').textContent='正在验证密码';
      submit.querySelector('span').textContent='正在验证…';
    },500);
    try{
      const response=await fetch('vault.json',{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error('config');
      const meta=await response.json();
      clearTimeout(deadline);
      if(meta.layout!==2||meta.rounds!==600000||!meta.salt||!meta.wrap)throw Error('config');
      const utf=new TextEncoder();
      const seed=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
      bytes.fill(0);
      pass.value='';
      const kek=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:meta.rounds,salt:decode(meta.salt)},seed,{name:'AES-GCM',length:256},false,['decrypt']);
      const data=decode(meta.wrap);
      stage='password';
      const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:utf.encode('visitor')},kek,data.slice(12));
      stage='session';
      clearTimeout(waiting);
      el('progress').textContent='密码正确，正在打开档案';
      submit.querySelector('span').textContent='正在打开…';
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
      pass.readOnly=false;el('eye').disabled=false;
      const wrong=stage==='password'&&ex.name==='OperationError';
      if(wrong){
        error.textContent=/[０-９]/.test(input)?'密码不正确，请检查是否输入了全角数字。':'密码不正确，请核对输入或浏览器自动填入的密码。';
        pass.setAttribute('aria-invalid','true');
        pass.parentNode.classList.add('wrong');
        setTimeout(()=>pass.parentNode.classList.remove('wrong'),400);
      }else if(stage==='session'){
        error.textContent=el('stay').checked?'密码已通过，但档案未打开。请取消免密后重试。':'密码已通过，但档案加载失败。请检查网络后刷新重试。';
      }else{
        error.textContent='暂时无法验证密码，请检查网络后重试。';
      }
      submit.disabled=false;el('forgot').disabled=false;pass.focus();
    }finally{
      clearTimeout(deadline);
      clearTimeout(slow);
      bytes.fill(0);
    }
  };
  // Keep transport errors separate from form validation and editing.
  const connection=el('connection');
  function reportConnection(message){
    motion.skip();
    connection.querySelector('span').textContent=message;
    connection.hidden=false;
  }
  const delayed=setTimeout(()=>reportConnection('连接较慢，可以继续等待或重新连接。'),12000);
  el('boot').hidden=true;
  panel.closest('main').classList.remove('booting');
  (async()=>{
    submit.querySelector('span').textContent='正在连接…';
    if(!sw||!crypto.subtle)throw Error('secure context');
    await sw.register('./worker.js',{updateViaCache:'none'});
    await sw.ready;
    if(!sw.controller)await new Promise(r=>sw.addEventListener('controllerchange',r,{once:true}));
    const active=await rpc({op:'status'});
    connection.hidden=true;
    if(active)return enter();
    submit.querySelector('span').textContent='Unlock';
    submit.disabled=false;
  })().catch(()=>{
    submit.querySelector('span').textContent='连接失败';
    reportConnection(!sw||!crypto.subtle
      ?'浏览器未提供登录所需的功能。请使用 HTTPS 地址，并允许本站使用网站数据。'
      :'连接失败，请检查网络和浏览器的网站数据设置。');
  }).finally(()=>clearTimeout(delayed));
})();
// Only redraw the small eye layer while its pose changes. The portrait remains
// usable on its own if canvas, the second drawing, or motion is unavailable.
function portraitMotion(canvas, portrait, skin, reduce, panel) {
  const smooth = (x) => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  };
  let face;
  try {
    face = canvas.getContext('2d');
  } catch {}
  const gate = panel.closest('main');
  const art = portrait.parentElement;
  const detail = art.querySelector('.detail');
  let hd = false, waiting = false, fallbackTimer, mix = 0;
  if (!face || !window.Path2D) {
    gate.classList.remove('opening');
    return { cover: () => 0, finishCover() {}, depart() {}, skip() {} };
  }
  let intro = !reduce.matches && !document.hidden;
  let began, camera, watchdog;
  if (!intro) gate.classList.remove('opening');
  let timer,
    frame,
    blink,
    hover,
    departing = false,
    covered = false;
  let gaze = [0, 0, 0],
    target = gaze,
    from = gaze,
    start = 0;
  let lid = 0,
    forced = null;
  const available = () =>
    !waiting && !reduce.matches && !document.hidden && skin.naturalWidth && portrait.naturalWidth;
  function request() {
    if (!frame && available()) frame = requestAnimationFrame(tick);
  }
  function schedule() {
    clearTimeout(timer);
    if (intro || !available() || covered || departing) return;
    timer = setTimeout(
      () => {
        if (!available() || covered || departing) return;
        blink = { at: performance.now(), slow: Math.random() < 0.2 };
        request();
      },
      6000 + Math.random() * 5000,
    );
  }
  // One clock drives both opening blinks and the pull-back. The same portrait
  // and eye surface stay in place as the responsive login view is revealed.
  function compose() {
    art.style.removeProperty('transform');
    const box = art.getBoundingClientRect();
    const w = innerWidth, h = innerHeight;
    camera = {
      x: w * .5 - (box.left + box.width * .32),
      y: h * (w < h ? .43 : .454) - (box.top + box.height * .42),
      scale: Math.max(h * 1.17, Math.min(h * 2.49, w * 1.4)) / box.height,
    };
  }
  function finishIntro() {
    if (!intro) return;
    intro = false;
    waiting = false;
    clearTimeout(fallbackTimer);
    mix = 0;
    detail.hidden = true;
    art.style.removeProperty('--mix');
    clearTimeout(watchdog);
    gate.classList.remove('opening','revealing');
    gate.classList.add('ready');
    gate.style.removeProperty('--reveal');
    art.style.removeProperty('transform');
    art.style.removeProperty('visibility');
    panel.inert = false;
    gate.removeEventListener('click',finishIntro);
    panel.removeEventListener('focusin',finishIntro);
    panel.removeEventListener('pointerdown',finishIntro);
    document.removeEventListener('keydown',shortcut);
    blink = null;
    fit();
    aim();
    request();
    schedule();
  }
  function shortcut(event) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (['Escape','Enter',' '].includes(event.key)) {
      event.preventDefault();
      finishIntro();
    } else if (event.key==='Tab' || event.key.length===1) {
      if(event.key==='Tab') event.preventDefault();
      finishIntro();
      document.getElementById('pass').focus({preventScroll:true});
    }
  }
  function openingFrame(now) {
    if (began===undefined) {
      began=now;
      clearTimeout(watchdog);
      watchdog=setTimeout(finishIntro,9500);
      compose();
      fit();
    }
    const t = now - began;
    if (t >= 7940) {finishIntro();return}
    if (hd) {
      // Keep full detail through the second blink and dissolve during camera motion.
      mix = 1 - smooth((t-5990)/1200);
      art.style.setProperty('--mix', mix);
    }
    const pull = smooth((t-5450)/2490);
    const zoom = 1+(camera.scale*(1+.06*smooth(t/5500))-1)*(1-pull);
    const dx = camera.x*(1-pull), dy = camera.y*(1-pull);
    art.style.transform = `translateX(-32%) translate(${dx}px,${dy}px) scale(${zoom})`;
    art.style.visibility = 'visible';
    if (t>=6350) {
      // As soon as the form fades in, the first click or keystroke must reach it.
      panel.inert=false;
      gate.classList.add('revealing');
      gate.style.setProperty('--reveal',smooth((t-6350)/1440));
    }
    gaze[0] = 4*(smooth((t-2440)/460)-smooth((t-3400)/700));
    if (t>=1320 && t<1760) blink={at:began+1320,slow:false};
    else if (t>=4205 && t<5230) blink={at:began+4205,slow:true};
    else blink=null;
  }
  function tick(now) {
    frame = 0;
    if (!available()) return;
    const p = smooth((now - start) / 350);
    gaze = target.map((n, i) => from[i] + (n - from[i]) * p);
    if (intro) openingFrame(now);
    let down = 0,
      amount = 0;
    if (blink) {
      const t = now - blink.at;
      const pulse = (a, b, d, e) => smooth((t - a) / (b - a)) - smooth((t - d) / (e - d));
      if (blink.slow) {
        down = pulse(0, 305, 655, 1025);
        amount = 0.17 * pulse(155, 325, 775, 895) + 0.83 * pulse(295, 455, 555, 815);
      } else amount = pulse(0, 140, 205, 440);
      if (t >= (blink.slow ? 1025 : 440)) {
        blink = null;
        schedule();
      }
    }
    lid = Math.min(1, gaze[2] + amount + 0.05 * down);
    if (forced) {
      const u = smooth((now - forced.at) / forced.duration);
      lid = forced.source + ((covered || departing ? 1 : lid) - forced.source) * u;
      if (u === 1) forced = null;
    } else if (covered || departing) lid = 1;
    try {
      drawPose(face, lid, gaze[0], gaze[1] + down * 18, now / 1000);
      canvas.hidden = false;
    } catch {
      finishIntro();
      canvas.hidden = true;
      clearTimeout(timer);
      return;
    }
    if (intro || blink || forced || p < 1) request();
  }
  function aim() {
    const control = hover || document.activeElement;
    const mobile = matchMedia('(max-width:760px),(max-aspect-ratio:1/1)').matches;
    let next = [0, 0, 0];
    if (panel.contains(control)) {
      if (control.closest('.primary')) next = mobile ? [0, 23, 0.112] : [31, 18, 0.112];
      else if (control.closest('.field button')) next = mobile ? [19, 19, 0.05] : [42, 8, 0.037];
      else if (control.closest('.field')) next = mobile ? [0, 18, 0.07] : [36, 8, 0.037];
    }
    if (target.every((n, i) => n === next[i])) return;
    from = gaze;
    target = next;
    start = performance.now();
    request();
  }
  panel.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    hover = e.target.closest('.field button,.primary,.field');
    aim();
  });
  panel.addEventListener('pointerleave', () => {
    hover = null;
    aim();
  });
  panel.addEventListener('focusin', () => {
    hover = null;
    aim();
  });
  panel.addEventListener('focusout', () => queueMicrotask(aim));
  // Match the displayed pixel grid to avoid aliasing on the thin lash lines.
  function fit(){
    const width = portrait.offsetWidth * 330 / 1672 * (intro && camera ? camera.scale*1.06 : 1);
    const height = Math.min(intro && hd ? 880 : 440, Math.max(1, Math.round(width * devicePixelRatio / 3)));
    if (height === canvas.height) return;
    canvas.width = 3 * height;
    canvas.height = height;
    face.setTransform(height / 440, 0, 0, height / 440, 0, 0);
    request();
  }
  addEventListener('resize', () => { if(intro && camera)compose(); fit(); aim(); });
  if (window.ResizeObserver) new ResizeObserver(fit).observe(portrait);
  function reset() {
    if (document.hidden || reduce.matches) finishIntro();
    cancelAnimationFrame(frame);
    frame = 0;
    blink = null;
    forced = null;
    canvas.hidden = true;
    document.body.classList.toggle('paused', document.hidden);
    if (available()) {
      fit();
      aim();
      request();
    }
    schedule();
  }
  for (const image of [portrait, skin]) {
    image.addEventListener('load', reset);
    image.addEventListener('error', () => {finishIntro();reset()});
  }
  if (intro) {
    // The preceding service worker denies close.webp. Retry after takeover,
    // but never interrupt a fallback shot that is already playing.
    const sw = navigator.serviceWorker;
    const previous = sw?.controller;
    waiting = true;
    function settleDetail(loaded) {
      if (!waiting) return;
      clearTimeout(fallbackTimer);
      waiting = false;
      hd = loaded;
      detail.hidden = !loaded;
      reset();
    }
    detail.onload = () => settleDetail(true);
    detail.onerror = () => {
      if (!previous || sw.controller !== previous) settleDetail(false);
    };
    if (previous) sw.addEventListener('controllerchange', () => {
      if (waiting) detail.src = './close.webp?updated';
    }, {once:true});
    fallbackTimer = setTimeout(() => settleDetail(false), 3200);
    detail.src = './close.webp';
    panel.inert=true;
    gate.addEventListener('click',finishIntro);
    panel.addEventListener('focusin',finishIntro,{once:true});
    panel.addEventListener('pointerdown',finishIntro,{once:true});
    document.addEventListener('keydown',shortcut);
    watchdog=setTimeout(finishIntro,4000);
    if ([portrait,skin].some(img=>img.complete&&!img.naturalWidth)) finishIntro();
  }
  reduce.addEventListener('change', reset);
  document.addEventListener('visibilitychange', reset);
  reset();
  return {
    skip:finishIntro,
    cover(value) {
      if (departing || value === covered) return 0;
      covered = value;
      blink = null;
      const duration = value ? 220 : 360;
      forced = { at: performance.now(), source: lid, duration };
      schedule();
      request();
      return available() && !canvas.hidden ? duration : 0;
    },
    finishCover() {
      if (!covered || !available()) return;
      forced = null;
      cancelAnimationFrame(frame);
      tick(performance.now());
    },
    depart() {
      finishIntro();
      departing = true;
      clearTimeout(timer);
      blink = null;
      forced = { at: performance.now(), source: lid, duration: 300 };
      request();
    },
  };
  // Hand drawn artwork in the local coordinates of the left eye, reflected for its pair.
  function drawEyes(c, amount, gx, gy, time) {
    const e = amount,
      o = 1 - e,
      m = (a, b) => a * o + b * e;
    const shadow = smooth((e - 0.06) / 0.69);
    const dip = 12 * smooth(e / 0.52) + 9 * smooth((e - 0.44) / 0.48);
    c.save();
    c.translate(370, 340);
    c.scale(0.25, 0.25);
    for (const right of [false, true]) {
      c.save();
      if (right) {
        c.translate(1316, 0);
        c.scale(-1, 1);
      }
      function shape(d, color, w = 0) {
        let path = new Path2D(d);
        if (w) {
          c.lineWidth = w;
          c.strokeStyle = color;
          c.stroke(path);
        } else {
          c.fillStyle = color;
          c.fill(path);
        }
      }
      function grad(y0, y1, ...a) {
        const g = c.createLinearGradient(0, y0, 0, y1);
        a.forEach((s, i) => g.addColorStop(i / (a.length - 1), s));
        return g;
      }
      function oval(x, y, w, h, f) {
        c.beginPath();
        c.ellipse(x, y, w, h, 0, 0, 7);
        c.fillStyle = f;
        c.fill();
      }
      // Clean skin from the supplied second pose, below the stationary fringe.
      c.save();
      c.clip(new Path2D('M75 82H555V246 L520 330 L224 333 L191 252 H75Z'));
      if (right) {
        c.save();
        c.translate(1316, 0);
        c.scale(-1, 1);
      }
      c.drawImage(skin, 370, 340, 330, 110, 0, 0, 1320, 440);
      if (right) c.restore();
      c.restore();
      shape(
        'M194 260 L190 258 L185 228 Q350 202 524 234 L551 342 L226 342 L203 305 L195 278Z',
        grad(222, 344, '#ffedf600', '#ffedf6', '#ffedf6', '#ffedf6', '#ffedf6', '#ffedf600'),
      );
      shape('M197 269 L202 253 Q365 246 528 258 L544 332 L227 338 L209 300 L197 272Z', '#ffedf6');
      // Soften only the skin backing at the outer corners and the hairline.
      if (mix > 0) {
        c.save();
        c.beginPath();
        c.rect(0, 0, 600, 400);
        c.clip();
        c.globalCompositeOperation = 'destination-in';
        const edge = 'rgba(0,0,0,' + (1-mix) + ')';
        const fade = c.createLinearGradient(70, 0, 565, 0);
        for (const [x, color] of [[70, edge], [110, '#000'], [519, '#000'], [553, edge]])
          fade.addColorStop((x-70)/495, color);
        c.fillStyle = fade;
        c.fillRect(0, 0, 600, 400);
        const top = c.createLinearGradient(0, 77, 0, 145);
        top.addColorStop(0, edge);
        top.addColorStop(.72, '#000');
        c.fillStyle = top;
        c.fillRect(0, 0, 600, 400);
        c.beginPath();
        c.rect(0, 0, 181, 400);
        c.clip();
        const base = c.createLinearGradient(0, 205, 0, 252);
        base.addColorStop(0, '#000');
        base.addColorStop(1, edge);
        c.fillStyle = base;
        c.fillRect(0, 0, 184, 335);
        c.restore();
      }
      // Corner and lower lid rise slightly as the eyelids meet.
      let y = m(204, 290),
        z = m(244, 294),
        a = m(152, 332),
        b = m(173, 323);
      const upper = 'M189 ' + y + ' C286 ' + a + ' 423 ' + b + ' 519 ' + z;
      const lower =
        ' C474 ' +
        m(308, 308) +
        ' 382 ' +
        m(326, 331) +
        ' 305 ' +
        m(305, 320) +
        ' Q237 ' +
        m(285, 313) +
        ' 193 ' +
        y +
        'Z';
      const open = new Path2D(upper + lower);
      if (o > 0.008) {
        c.save();
        c.clip(open);
        c.fillStyle = grad(185, 309, '#b9abc6', '#e8deef', '#fffafd', '#fffafd');
        c.fillRect(171, 120, 370, 214);
        c.save();
        c.translate((right ? 369 : 377) + gx * (right ? -1 : 0.96), 219 + gy + dip);
        c.scale(1 - (0.034 * gx) / 42, 1);
        const iris = new Path2D('M-87 -53 C-112 124 92 166 87 -30 C68 -118 -66 -128 -87 -53Z');
        c.fillStyle = grad(-46, 99, '#372049', '#62438f', '#926adb', '#dab5fd', '#a269a5');
        c.fill(iris);
        c.clip(iris);
        oval(0, 3, 81, 95, grad(-36, 93, '#492f75', '#7f59b7', '#b193ed', '#e4c2fc', '#fce8ff'));
        oval(-2, 31, 46, 54, grad(-17, 89, '#5438838c', '#b098eb60', '#f5eaff25'));
        oval(0, 78, 34, 31, grad(49, 97, '#fff2fc90', '#fff5fb'));
        // Darken only the iris beneath the lid, maintaining the violet lower rim.
        c.save();
        c.globalAlpha = shadow * 0.86;
        c.fillStyle = grad(-3, 94, '#412567', '#684590', '#9570ca', '#ba90dd');
        c.fillRect(-115, -90, 230, 230);
        c.restore();
        for (let k = 0; k < 32; k++) {
          let t = k * 0.196;
          shape(
            'M' +
              63 * Math.sin(t) +
              ' ' +
              67 * Math.cos(t) +
              ' l' +
              12 * Math.sin(t) +
              ' ' +
              14 * Math.cos(t),
            '#ffefff2c',
            1.6,
          );
        }
        oval(7, 1, 12.6, 35.5, grad(-33, 37, '#311948', '#492178', '#6440a5'));
        oval(6, -3, 6, 25, '#42237099');
        c.save();
        c.globalAlpha = 1 - shadow * 0.5;
        let s = 1.5 * Math.sin(time * 1.22) - gx * 0.125 * (right ? -1 : 1);
        oval(7 + s, -14, 15, 14, '#f4edff66');
        oval(8 + s, -15, 10, 10, '#fff');
        oval(3 + s, -7, 4, 5, '#fff');
        oval(-43, 0, 6, 4, '#f4dfff7a');
        oval(-83, 12, 10, 3, '#fff5ffeb');
        oval(86, 25, 9, 3, '#ffefff');
        c.restore();
        c.restore();
        // Shadow follows the actual lash arc, with a soft fall-off across the sclera.
        c.save();
        c.strokeStyle = '#38164f';
        const arc = new Path2D(upper);
        for (let j = 0; j < 10; j++) {
          c.globalAlpha = (0.165 + 0.17 * shadow) / 10;
          c.lineWidth = 15 + j * 8;
          c.stroke(arc);
        }
        c.globalAlpha = shadow * 0.08;
        c.fillStyle = '#503260';
        c.fill(open);
        c.restore();
        c.restore();
        c.save();
        c.globalAlpha = o * o;
        shape(
          'M215 ' + (y + 8) + ' Q295 ' + m(339, 329) + ' 450 300 Q311 350 215 ' + (y + 8),
          '#af607e96',
        );
        shape('M310 302 l-13 12 19 -10 M267 281 l-10 10 18 -6 M344 306 l-8 9 15 -8', '#ad688aac');

        c.restore();
      }
      // Crease, lash arc, lash tips. Upper and lower contours share the corners.
      const crease =
        'M219 ' + m(149, 257) + ' C287 ' + m(110, 270) + ' 417 ' + m(118, 276) + ' 510 ' + m(177, 261);
      shape(
        crease +
          ' Q498 ' +
          m(170, 264) +
          ' 474 ' +
          m(165, 266) +
          ' C390 ' +
          m(130, 283) +
          ' 284 ' +
          m(121, 274) +
          ' 219 ' +
          m(149, 257),
        '#be67888a',
      );
      const L = m(109, 133),
        T = m(195, 273);
      let lashes =
        'M' +
        L +
        ' ' +
        T +
        ' Q145 ' +
        m(201, 281) +
        ' 191 ' +
        m(178, 275) +
        ' C289 ' +
        m(145, 307) +
        ' 406 ' +
        m(135, 307) +
        ' 526 ' +
        m(240, 282) +
        ' C432 ' +
        m(171, 324) +
        ' 286 ' +
        m(171, 346) +
        ' 203 ' +
        m(222, 304) +
        ' L' +
        m(177, 193) +
        ' ' +
        m(212, 295) +
        'Z';
      shape(lashes, grad(m(150, 261), m(233, 330), '#67375a', '#341735', '#713456', '#a66181'));
      shape(
        'M181 ' +
          m(198, 284) +
          ' C257 ' +
          m(145, 312) +
          ' 401 ' +
          m(134, 319) +
          ' 488 ' +
          m(206, 295) +
          ' C378 ' +
          m(151, 312) +
          ' 262 ' +
          m(162, 324) +
          ' 181 ' +
          m(198, 284),
        '#b576ae5e',
      );
      c.save();
      c.globalAlpha = 1 - 0.86 * smooth((e - 0.62) / 0.38);
      shape(
        'M213 ' +
          m(183, 287) +
          ' L158 ' +
          m(151, 281) +
          ' Q200 ' +
          m(161, 284) +
          ' 248 ' +
          m(163, 285) +
          'Z M315 ' +
          m(173, 307) +
          ' Q263 ' +
          m(155, 284) +
          ' 230 ' +
          m(131, 279) +
          ' Q278 ' +
          m(151, 284) +
          ' 368 ' +
          m(164, 312) +
          'Z',
        '#4c203f',
      );
      c.restore();
      shape(
        'M186 ' +
          (y - 7) +
          ' L220 ' +
          (y - 10) +
          ' Q231 ' +
          m(266, 313) +
          ' 275 ' +
          m(293, 324) +
          ' Q219 ' +
          m(267, 314) +
          ' 176 ' +
          (y - 2) +
          'Z',
        grad(y - 12, y + 78, '#491a3d', '#904067', '#b46781'),
      );
      shape(
        'M181 ' +
          y +
          ' C286 ' +
          (a - 8) +
          ' 423 ' +
          (b - 7) +
          ' 523 ' +
          z +
          ' C423 ' +
          (b + 8) +
          ' 286 ' +
          (a + 9) +
          ' 192 ' +
          (y + 10) +
          'Z',
        '#441c3e',
      );
      // A lock of hair stays in front of the eyelid.
      shape('M300 102 Q319 152 375 192 Q338 146 341 105 Q332 131 332 142 Q314 123 300 102', '#8d6b9b');
      shape('M304 100 Q325 154 375 192 Q333 139 337 107 Q330 131 330 140 Q314 120 304 100', '#fff8ff');
      c.restore();
    }
    c.restore();
  }
  // Feather the skin boundary into the portrait while keeping each lash at full contrast.

  function drawPose(face, ...args) {
    face.clearRect(0, 0, 1320, 440);
    face.save();
    face.scale(4, 4);
    face.translate(-370, -340);
    drawEyes(face, ...args);
    face.restore();
    face.save();
    face.globalCompositeOperation = 'destination-in';
    let g = face.createLinearGradient(0, 0, 0, 440);
    for (let [p, a] of [
      [0, 0],
      [106, 0],
      [120, 0.4],
      [131, 1],
      [304, 1],
      [317, 0.97],
      [342, 0],
      [440, 0],
    ])
      g.addColorStop(p / 440, 'rgba(0,0,0,' + a + ')');
    face.fillStyle = g;
    face.fillRect(0, 0, 1320, 440);
    face.restore();
  }
}
