'use strict';

const caseRoot = document.getElementById('case-main');
const section = (id, className, content) => `<section class="${className}" id="${id}"><div class="shell">${content}</div></section>`;
const heading = (title, description = '') => `<div class="demo-header"><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}</div>`;
const notesMarkup = (notes, className) => notes.map(([title, description]) =>
  `<article class="${className}"><h3>${title}</h3><p>${description}</p></article>`).join('');
const arrows = (prev, next) => `
    <button class="arrow-button step-previous" type="button" aria-label="${prev}">←</button>
    <output aria-live="polite"></output>
    <button class="arrow-button step-next" type="button" aria-label="${next}">→</button>`;

function caseNotes(project) {
  return section('design-notes', 'case-notes', heading('设计思路') + `
    <div class="case-note-grid">${notesMarkup(project.notes, 'case-note')}</div>`);
}

function caseIntro(project) {
  const title = project.id === 'soft-signal'
    ? `${project.title}<small>${project.category}</small>`
    : `${project.category}<span class="outline">${project.title}</span>`;
  const cover = project.id === 'still-objects'
    ? '<div class="campaign" id="hero-campaign"></div>'
    : `<figure class="case-cover"><div>${projectImage(project, '', 'eager')}</div><figcaption>${project.subtitle} / 概念效果图</figcaption></figure>`;
  return `<section class="case-intro">
    ${project.id === 'afterlight' ? `<div class="case-backdrop" aria-hidden="true">${projectImage(project, '', 'eager')}</div>` : ''}
    <div class="shell case-intro-inner">
      <div class="case-intro-text">
        <p class="section-kicker"><span class="status-dot" aria-hidden="true"></span>YUN / 竞赛方向演示提案</p>
        <h1>${title}</h1>
        <p class="case-subtitle">${project.lead}</p>
        <p class="case-summary">${project.summary}</p>
        <a class="hero-index-link" href="#case-chapters">浏览案例 <span aria-hidden="true">↓</span></a>
      </div>
      ${cover}
    </div>
  </section>`;
}

function caseDirectory(chapters) {
  return `<nav id="case-chapters" class="case-chapters" aria-label="案例章节">
    <div class="shell"><strong>本页内容</strong><ul>${chapters.map(([id, title], index) =>
      `<li><a href="#${id}"><small>${number(index + 1)}</small> ${title}</a></li>`).join('')}</ul></div>
  </nav>`;
}

function caseTransition(project, next) {
  return `<section class="case-switch" style="--next-color:${next.accent}">
    <div class="case-closing"><div class="shell"><p>${project.title} / 案例结束</p><strong>${project.closing}</strong></div></div>
    <a class="case-next" href="${projectUrl(next)}">
      <div class="shell"><div><span>下一个案例 / ${next.category}</span><strong>${next.title}</strong></div><span class="next-arrow" aria-hidden="true">↗</span></div>
    </a>
  </section>`;
}

function appSections(project) {
  return section('app-flow', 'feature-section', heading('从入口到展厅', '先确认通行条件，再选路线，沿途能随时找到帮助。') + `
    <div class="app-flow">
      <article><span>01 / 看地图</span><div class="route-map" aria-hidden="true"><b>入口</b><b>展厅</b><b>电梯</b></div><h3>先判断哪里能进</h3><p>用平面图标出入口和展厅之间的位置关系。</p></article>
      <article><span>02 / 选路线</span><ul class="route-list"><li>平台入口 <span>无台阶</span></li><li>连廊通道 <span>有缓坡</span></li><li>大厅电梯 <span>可换层</span></li></ul><h3>把路线条件列出来</h3><p>用清晰的文字标签辅助识别不同路线。</p></article>
      <article><span>03 / 找服务</span><ol class="route-timeline"><li>进馆 <strong>大厅服务台</strong></li><li>途中 <strong>休息点</strong></li><li>抵达 <strong>无障碍洗手间</strong></li></ol><h3>沿途也能找到帮助</h3><p>让服务设施跟着导览路线一起显示。</p></article>
    </div>`) + section('app-preview', 'case-demo app-demo', heading('试用同路导览', '切换地图、路线和服务。手机屏幕可以独立滚动。') + `
    <div class="app-preview">
      <div class="app-preview-art">${projectImage(project)}<div class="app-swatches" aria-label="界面色板"><span>海军蓝</span><span>薄荷绿</span><span>暖白</span></div></div>
      <div class="app-handset">
        <div class="device phone"><div class="device-scroll" id="app-screen" tabindex="0" role="region" aria-label="同路手机界面"></div></div>
        <div class="device-tabs" aria-label="应用页面">${['地图', '路线', '服务'].map((label, index) =>
          `<button type="button" aria-pressed="${index === 0}">${label}</button>`).join('')}</div>
      </div>
    </div>`);
}

function setupAppPreview(project) {
  const screen = document.getElementById('app-screen');
  const tabs = [...screen.closest('.app-handset').querySelectorAll('button')];
  const panes = [
    ['展馆地图', [['平台入口', '从广场一侧进入，路线不经过台阶。'], ['大厅电梯', '连接入口层与二层展厅。'], ['二层展厅', '从电梯出来，沿主连廊抵达。']]],
    ['选择可达路线', [['短程路线', '平台入口 → 大厅电梯 → 二层展厅。'], ['少坡度路线', '东侧入口 → 连廊 → 大厅电梯。'], ['路线状态', '出发前查看电梯开放说明。']]],
    ['馆内服务', [['服务台', '入口大厅左侧，可以咨询通行条件。'], ['休息点', '主连廊中段，靠近二层电梯。'], ['无障碍洗手间', '二层连廊靠展厅一侧。']]]
  ];
  function show(index) {
    const [title, items] = panes[index];
    screen.innerHTML = `<div class="device-screen-heading"><span>${project.title}</span><strong>${title}</strong></div>
      ${index === 0 ? '<div class="route-map" aria-hidden="true"><b>入口</b><b>展厅</b><b>电梯</b></div>' : ''}
      ${notesMarkup(items, 'device-screen-section')}`;
    screen.scrollTop = 0;
    tabs.forEach((tab, tabIndex) => tab.setAttribute('aria-pressed', String(index === tabIndex)));
  }
  tabs.forEach((tab, index) => tab.addEventListener('click', () => show(index)));
  show(0);
}

function webSections(project) {
  return section('web-system', 'case-demo web-demo', heading('给街区声音建立索引', '把录音、地点、时段和文字说明放在同一个阅读层级。') + `
    <div class="web-specs">
      <article><span>地点索引</span><strong>菜场入口</strong><p>把录音定位到容易理解的街区场景。</p></article>
      <article><span>时段标签</span><strong>After Dusk</strong><p>用时间线组织一天里的声音变化。</p></article>
      <article><span>文字记录</span><strong>叫卖 / 脚步</strong><p>为静音浏览保留场景和声音描述。</p></article>
    </div>
    <div class="web-preview" id="web-preview">
      <div class="web-preview-head"><h3>响应式预览</h3><div class="device-tabs"><button type="button" data-view="desktop" aria-pressed="true">桌面</button><button type="button" data-view="mobile" aria-pressed="false">手机</button></div></div>
      <div class="web-mock" data-view="desktop">
        <div class="web-mock-bar"><b>${project.title}</b><span>声音索引　/　关于</span></div>
        <div class="web-mock-art">${projectImage(project)}<div><strong>After Dusk</strong><span>傍晚的街道 / 声音记录预览</span></div></div>
        <div class="web-mock-collection"><span>市场与沿街商铺</span><span>广场与公共空间</span></div>
      </div>
    </div>`);
}

function setupWebPreview() {
  const root = document.getElementById('web-preview');
  const preview = root.querySelector('.web-mock');
  const buttons = [...root.querySelectorAll('button')];
  buttons.forEach(button => button.addEventListener('click', () => {
    preview.dataset.view = button.dataset.view;
    buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  }));
}

const spreads = [
  {key: 'cover', title: '街角图鉴', copy: '招牌、建筑与街道观察', note: '从店面和路人的视角，记录街角的日常线索。'},
  {key: 'contents', title: '目录', copy: '01　街角立面\n02　字样与材料\n03　夜间导视', note: '先定位街角，再看细节，最后观察夜间变化。'},
  {key: 'form', title: '街角立面', copy: '用整页照片交代店面、招牌与步道之间的位置关系。', note: '在过街处回看店面，可以看到转角两侧的导视。'},
  {key: 'material', title: '字样与材料', copy: '把金属字、手写涂层和玻璃贴字放在同一组跨页里比较。', note: '金属字 / 手绘漆面 / 玻璃贴字'},
  {key: 'light', title: '夜间导视', copy: '同一块招牌在夜间的阅读距离由光照和角度共同决定。', note: '用侧光勾出边界，让店名和入口在夜色里保持可读。'},
  {key: 'back', title: '阅读完成', copy: '街角图鉴 / 地方记录', note: 'YUN / WORKS · 竞赛方向演示提案'}
];

function bookPage(spread, index, side, project) {
  const content = side === 'left'
    ? `<span class="leaf-no">${number(index * 2 + 1)} / ${project.title}</span>
      <h3>${spread.title}</h3><p>${spread.copy}</p>`
    : `<span class="leaf-no">${number(index * 2 + 2)} / ${spread.title}</span>
      <div class="spread-art">
        ${['cover', 'form', 'light'].includes(spread.key) ? projectImage(project) : '<span aria-hidden="true"></span>'}
      </div><p>${spread.note}</p>`;
  return `<div class="book-page book-page-${side} spread-${spread.key}">${content}</div>`;
}

function bookSection() {
  return section('book-preview', 'case-demo book-demo', heading('从封面读到封底', '点按按钮，或聚焦画册后按方向键。触屏可以左右划动。') + `
    <div class="book-scene">
      <div class="book" tabindex="0" role="region" aria-label="双页画册预览"></div>
      <div class="arrow-group demo-controls" aria-label="画册翻页">${arrows('上一跨页', '下一跨页')}</div>
    </div>`);
}

function setupBook(project) {
  const root = document.getElementById('book-preview');
  const book = root.querySelector('.book');
  const previous = root.querySelector('.step-previous');
  const next = root.querySelector('.step-next');
  const counter = root.querySelector('output');
  let current = 0;
  let swipe = null;

  function show(index, animate = true) {
    const old = current;
    current = index;
    book.innerHTML = ['left', 'right'].map(side => bookPage(spreads[index], index, side, project)).join('');
    counter.textContent = `${number(index + 1)} / ${number(spreads.length)}`;
    previous.disabled = index === 0;
    next.disabled = index === spreads.length - 1;
    if (!animate || reducedMotion.matches) return;

    const forward = index > old;
    const oldSide = forward ? 'right' : 'left';
    const newSide = forward ? 'left' : 'right';
    const leaf = document.createElement('div');
    leaf.className = `book-leaf ${forward ? 'forward' : 'backward'}`;
    leaf.setAttribute('aria-hidden', 'true');
    leaf.innerHTML = `<div class="leaf-face">${bookPage(spreads[old], old, oldSide, project)}</div>
      <div class="leaf-face leaf-face-back">${bookPage(spreads[index], index, newSide, project)}</div>`;
    leaf.addEventListener('animationend', () => leaf.remove(), {once: true});
    book.append(leaf);
  }
  function move(delta) {
    const index = current + delta;
    if (index >= 0 && index < spreads.length) show(index);
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  book.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });
  book.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') swipe = {id: event.pointerId, x: event.clientX, y: event.clientY};
  });
  book.addEventListener('pointerup', event => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  });
  book.addEventListener('pointercancel', () => { swipe = null; });
  show(0, false);
}

function brandSections(project) {
  return section('brand-system', 'feature-section brand-system', heading('把声音带进街区', '同一组声波图形出现在海报、导视卡和活动角色上。') + `
    <div class="brand-grid">
      <figure class="brand-proof">${projectImage(project)}<figcaption>声音节海报与参与卡</figcaption></figure>
      <article><div class="signal-samples" aria-hidden="true"><i></i><i></i><i></i></div><h3>声波标志</h3><p>通过三圈圆的相对偏移，表达声音向室外扩散。</p></article>
      <article><div class="signal-character" aria-hidden="true"><span></span></div><h3>回声角色</h3><p>让圆形获得朝向，作为路线图上的活动点提示。</p></article>
      <article><div class="brand-swatches"><span>荧光青柠</span><span>墨黑</span><span>纸白</span></div><h3>现场识别</h3><p>亮色用于定位活动点，黑色和纸白用于地图与文字。</p></article>
    </div>`);
}

function packagingSections(project) {
  const boards = [
    ['01 / 纸浆外盒', '开合轴和盒缘加厚，便于多次打开与复位。', 'box'],
    ['02 / 茶叶补充袋', '绿色内袋露出拉口，便于从纸浆外盒中整袋提起。', 'label'],
    ['03 / 纤维与色板', '以纸浆原色为底，茶绿色区分补充袋，米白留给使用说明。', 'paper'],
    ['04 / 折线与拆分', '用折线和步骤图说明开盖、换袋和分开处理的顺序。', 'flat']
  ];
  return section('packaging-archive', 'packaging-archive', `
    <div class="demo-header"><h2>Refill <em>Packaging.</em></h2><p>外盒、茶叶内袋、材料与结构展开。</p></div>
    <div class="pack-grid">${boards.map(([title, text, kind]) => `<article class="pack-board pack-${kind}">
      <h3>${title}</h3><div class="pack-visual">${['box','label'].includes(kind) ? projectImage(project) : '<div aria-hidden="true"><i></i><i></i><i></i></div>'}</div><p>${text}</p>
    </article>`).join('')}</div>`);
}

const campaignViews = [
  {key: 'lamp', title: '用久一点的台灯。', label: '桌面照明', text: '在日常桌面上，乳白灯罩将光散开，保留柔和的侧光。'},
  {key: 'material', title: '坏一件，换一件。', label: '模块结构', text: '灯罩、灯体和底座分别标出，帮助读者判断需要更换的部件。'},
  {key: 'home', title: '先看配件，再装回去。', label: '装配步骤', text: '详情页把对位、安装和完成检查放在同一个段落里。'}
];

function setupCampaign(project) {
  const root = document.getElementById('hero-campaign');
  root.innerHTML = `<div class="device phone campaign-phone"><div class="device-scroll" tabindex="0" role="region" aria-label="手机商品详情页"></div></div>
    <div class="arrow-group demo-controls" aria-label="切换手机商品页">${arrows('上一个手机详情', '下一个手机详情')}</div>`;
  const screen = root.querySelector('.device-scroll');
  const counter = root.querySelector('output');
  const previous = root.querySelector('.step-previous');
  const next = root.querySelector('.step-next');
  let current = 0;
  function show(index) {
    current = index;
    const view = campaignViews[index];
    screen.innerHTML = `<div class="device-screen-heading"><span>${view.label}</span><strong>${view.title}</strong></div>
      ${projectImage(project, 'campaign-image preview-' + view.key, 'eager')}
      <div class="device-screen-section"><h3>${project.title}</h3><p>${view.text}</p></div>`;
    screen.scrollTop = 0;
    counter.textContent = `${number(index + 1)} / ${number(campaignViews.length)}`;
    previous.disabled = index === 0;
    next.disabled = index === campaignViews.length - 1;
  }
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  show(0);
}

function tabletSection(project) {
  return section('tablet-preview', 'case-demo tablet-demo', heading('平板商品长页', '在设备画面内滚动，左侧显示当前浏览进度。') + `
    <div class="device-content">
      <div class="tablet-readout"><span>${project.title}</span><output class="progress-percent" aria-label="浏览进度" aria-live="off">0%</output><p class="device-caption">详情页浏览进度</p></div>
      <div class="device-stage"><div class="device tablet"><div class="device-scroll" tabindex="0" role="region" aria-label="平板商品详情示意">
        <div class="device-screen-heading"><span>模块照明 / ${project.title}</span><strong>用久一点的台灯。</strong></div>
        ${projectImage(project)}
        <div class="tablet-feature-grid">${notesMarkup([
          ['灯罩', '乳白半球把光扩散到阅读区域。'],
          ['灯体', '金属连接件保留可辨认的对位结构。'],
          ['底座', '把重量集中在桌面，为灯罩留出轻量轮廓。'],
          ['更换步骤', '断电后对照配件说明，再按标记复位。']
        ], 'device-screen-section')}</div>
        <div class="device-screen-section tablet-foot"><h3>让更换部件更容易理解</h3><p>配件表与装配说明集中在长页末尾。</p></div>
      </div></div></div>
    </div>`);
}

function setupTablet() {
  const root = document.getElementById('tablet-preview');
  const screen = root.querySelector('.device-scroll');
  const progress = root.querySelector('output');
  function update() {
    const limit = Math.max(1, screen.scrollHeight - screen.clientHeight);
    progress.textContent = `${Math.round(Math.max(0, Math.min(1, screen.scrollTop / limit)) * 100)}%`;
  }
  screen.addEventListener('scroll', update, {passive: true});
  new ResizeObserver(update).observe(screen);
  update();
}

const caseFormats = {
  tide: {chapters: [['app-flow', '体验路径'], ['app-preview', '手机预览']], render: appSections, setup: setupAppPreview},
  afterlight: {chapters: [['web-system', '视觉系统与响应式预览']], render: webSections, setup: setupWebPreview},
  'form-index': {chapters: [['book-preview', '双页画册']], render: bookSection, setup: setupBook},
  'soft-signal': {chapters: [['brand-system', '识别、角色与应用']], render: brandSections},
  moss: {chapters: [['packaging-archive', '包装展板']], render: packagingSections},
  'still-objects': {
    chapters: [['hero-campaign', '手机详情'], ['tablet-preview', '平板长页']],
    render: tabletSection,
    setup: project => { setupCampaign(project); setupTablet(); }
  }
};

function renderCase() {
  const id = new URLSearchParams(location.search).get('work');
  const index = projects.findIndex(project => project.id === id);
  if (index < 0) {
    caseRoot.innerHTML = '<section class="shell case-missing"><h1>找不到这个案例</h1><a href="index.html?v=24#work-list">浏览全部作品</a></section>';
    return;
  }
  const project = projects[index];
  const next = projects[(index + 1) % projects.length];
  const format = caseFormats[id];
  document.title = `${project.title} · YUN / WORKS`;
  document.body.dataset.case = id;
  caseRoot.style.setProperty('--project-tint', project.tint);
  caseRoot.style.setProperty('--project-ink', project.ink);
  caseRoot.style.setProperty('--project-accent', project.accent);
  caseRoot.innerHTML = caseIntro(project)
    + caseDirectory([...format.chapters, ['design-notes', '设计思路']])
    + format.render(project) + caseNotes(project) + caseTransition(project, next);
  format.setup?.(project);
  if (location.hash) {
    const destination = document.getElementById(location.hash.slice(1));
    destination?.scrollIntoView({behavior: 'instant'});
  }
}

renderCase();
