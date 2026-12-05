'use strict';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const number = value => String(value).padStart(2, '0');
const projectUrl = project => `project.html?work=${project.id}&v=12`;
const projectImage = (project, imageClass = '', loading = 'lazy') => `<img class="${imageClass}" src="assets/${project.cover}" alt="${project.alt}" width="1280" height="854" loading="${loading}" draggable="false">`;

const workGroups = [
  {id: 'digital', label: 'UI 设计', english: 'Interface', description: '展馆无障碍导览', projects: ['tide']},
  {id: 'visual', label: '平面设计', english: 'Graphic Design', description: '声音节识别与街角图鉴', projects: ['soft-signal', 'form-index']},
  {id: 'commerce', label: '电商设计', english: 'E-commerce', description: '模块台灯商品详情', projects: ['still-objects']},
  {id: 'other', label: '其他设计', english: 'Other Work', description: '声音档案与纸浆包装', projects: ['afterlight', 'moss']}
];

function setupMenu() {
  const toggle = document.querySelector('.menu-toggle');
  if (!toggle) return;
  const nav = document.getElementById(toggle.getAttribute('aria-controls'));
  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  }
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') === 'false'));
  nav.addEventListener('click', event => {
    if (event.target.closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    setOpen(false);
    toggle.focus();
  });
}

function playOpening() {
  const opening = document.getElementById('opening');
  if (location.hash || reducedMotion.matches) return;
  try {
    if (sessionStorage.getItem('yun-works-opened')) return;
    sessionStorage.setItem('yun-works-opened', '1');
  } catch {
    // The intro remains usable when the browser disables storage.
  }
  opening.hidden = false;
  const start = performance.now();
  const counter = opening.querySelector('output');
  function advance(now) {
    const progress = Math.min(1, (now - start) / 570);
    counter.value = number(Math.round(progress * 100));
    opening.style.setProperty('--opening-progress', progress);
    if (progress < 1) {
      requestAnimationFrame(advance);
      return;
    }
    opening.classList.add('is-finished');
    opening.addEventListener('transitionend', () => { opening.hidden = true; }, {once: true});
  }
  requestAnimationFrame(advance);
}

function setupDirectory() {
  const toggle = document.getElementById('folder-toggle');
  const panel = document.getElementById('folder-contents');
  const action = toggle.querySelector('.folder-action');
  document.getElementById('folder-links').innerHTML = workGroups.map((group, index) => {
    const project = projects.find(item => item.id === group.projects[0]);
    return `<a class="folder-link" href="#project-grid" data-all-works aria-label="${group.label}，查看全部项目">
      <div class="folder-card-meta" aria-hidden="true"><span>${number(index + 1)}</span><span>YUN / 2026</span></div>
      ${projectImage(project)}
      <div class="folder-card-name"><span>${group.english}</span><strong>${group.label}</strong></div>
      <p>${group.description}</p>
      <span class="folder-card-link" aria-hidden="true">查看项目 <span>↗</span></span>
    </a>`;
  }).join('');
  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    panel.classList.toggle('is-open', open);
    action.firstChild.textContent = open ? '收起 ' : '展开 ';
  }
  toggle.addEventListener('click', () => setOpen(panel.inert));
  document.getElementById('index').addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panel.inert) return;
    event.stopPropagation();
    setOpen(false);
    toggle.focus({preventScroll: true});
  });
}

function setupProjectGrid() {
  const grid = document.getElementById('project-grid');
  const filters = document.getElementById('project-filters');
  filters.innerHTML = [{id: 'all', label: '全部'}, ...workGroups].map((group, index) =>
    `<button type="button" data-group="${group.id}" aria-pressed="${index === 0}">${group.label}</button>`).join('');
  grid.innerHTML = projects.map((project, index) => `
    <article class="project-tile" id="project-${project.id}" data-project="${project.id}" style="--project-tint:${project.tint}">
      <a href="${projectUrl(project)}" aria-label="${project.category}：${project.title}">
        <div class="tile-caption"><span>${number(index + 1)} / ${project.category}</span><span aria-hidden="true">↗</span></div>
        <figure>${projectImage(project)}</figure>
        <div class="tile-details"><h3>${project.title}</h3><p>${project.subtitle}</p></div>
      </a>
    </article>`).join('');
  const tiles = [...grid.children];
  const buttons = [...filters.children];
  function selectGroup(id) {
    const group = workGroups.find(item => item.id === id);
    tiles.forEach(tile => { tile.hidden = !!group && !group.projects.includes(tile.dataset.project); });
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.group === id)));
  }
  filters.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) selectGroup(button.dataset.group);
  });
  document.querySelectorAll('[data-all-works]').forEach(link => {
    link.addEventListener('click', () => selectGroup('all'));
  });
}

function setupExhibitionReveal() {
  if (reducedMotion.matches || !('IntersectionObserver' in window)) return;

  const exhibition = document.getElementById('exhibition');
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) reveal(entry.target);
    });
  }, {rootMargin: '0px 0px -9% 0px', threshold: .09});

  function reveal(target) {
    target.classList.add('is-revealed');
    observer.unobserve(target);
  }

  exhibition.classList.add('reveal-ready');
  exhibition.querySelectorAll('[data-exhibit-reveal]').forEach(target => observer.observe(target));
  exhibition.addEventListener('focusin', event => {
    const target = event.target.closest('[data-exhibit-reveal]');
    if (target) reveal(target);
  });
}

function setupGallery(track) {
  track.innerHTML = projects.map(project => `
    <article class="work-card">
      <a href="${projectUrl(project)}" draggable="false" aria-label="${project.title}：${project.category}" style="--project-tint:${project.tint}">
        ${projectImage(project)}
        <div class="work-card-meta"><span>${project.category}</span><h3>${project.title}</h3></div>
      </a>
    </article>`).join('') + `
    <article class="work-card archive-card">
      <a href="#work" data-all-works draggable="false"><span>${number(projects.length)} 个案例</span><strong>全部<br>作品 <span aria-hidden="true">↗</span></strong></a>
    </article>`;

  const cards = [...track.children];
  const previous = document.getElementById('work-prev');
  const next = document.getElementById('work-next');
  const position = document.getElementById('work-position');
  const progress = document.querySelector('.work-progress');
  let drag = null;
  let ignoreDragClick = false;
  let frame = 0;
  let target = null;
  let current = 0;
  const step = () => cards[1].offsetLeft - cards[0].offsetLeft;
  const clamp = index => Math.min(cards.length - 1, Math.max(0, index));

  function updateGallery() {
    frame = 0;
    const spacing = step();
    if (!spacing) return;
    const location = track.scrollLeft / spacing;
    current = clamp(Math.round(location));
    if (target !== null && Math.abs(location - target) < .025) target = null;

    cards.forEach((card, index) => {
      const side = Math.max(-3, Math.min(3, index - location));
      card.style.setProperty('--distance', Math.abs(side).toFixed(3));
      card.style.setProperty('--angle', `${side * -4}deg`);
      card.style.zIndex = String(20 - Math.round(Math.abs(index - location) * 4));
      card.classList.toggle('is-current', index === current);
    });
    const label = `${number(current + 1)} / ${number(cards.length)}`;
    if (position.textContent !== label) position.textContent = label;
    previous.disabled = current === 0;
    next.disabled = current === cards.length - 1;
    progress.style.setProperty('--progress', Math.max(1 / cards.length, (current + 1) / cards.length));
  }
  function queueUpdate() {
    if (!frame) frame = requestAnimationFrame(updateGallery);
  }
  function goTo(index, animate = true) {
    target = clamp(index);
    const behavior = animate && !reducedMotion.matches ? 'smooth' : 'instant';
    track.scrollTo({left: target * step(), behavior});
  }
  function move(direction) { goTo((target ?? current) + direction); }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home' || event.key === 'End') goTo(event.key === 'Home' ? 0 : cards.length - 1);
    else move(event.key === 'ArrowLeft' ? -1 : 1);
  });
  track.addEventListener('focusin', event => {
    const card = event.target.closest('.work-card');
    if (card && event.target.matches(':focus-visible')) goTo(cards.indexOf(card));
  });
  track.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    ignoreDragClick = false;
    target = null;
    drag = {id: event.pointerId, x: event.clientX, left: track.scrollLeft, moved: false};
  });
  track.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.x;
    if (!drag.moved && Math.abs(distance) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      track.classList.add('is-dragging');
      track.setPointerCapture(event.pointerId);
    }
    track.scrollLeft = drag.left - distance;
  });
  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.moved) {
      const offset = track.scrollLeft;
      ignoreDragClick = true;
      track.classList.remove('is-dragging');
      goTo(Math.round(offset / step()));
    }
    drag = null;
  }
  window.addEventListener('pointerup', endDrag);
  track.addEventListener('lostpointercapture', endDrag);
  track.addEventListener('pointercancel', endDrag);
  track.addEventListener('click', event => {
    if (!ignoreDragClick || event.detail === 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    ignoreDragClick = false;
  }, true);
  track.addEventListener('scroll', queueUpdate, {passive: true});
  track.addEventListener('scrollend', () => { target = null; });
  track.addEventListener('touchstart', () => { target = null; ignoreDragClick = false; }, {passive: true});
  track.addEventListener('wheel', () => { target = null; }, {passive: true});
  new ResizeObserver(queueUpdate).observe(track);
  if (matchMedia('(min-width: 861px)').matches) goTo(2, false);
  updateGallery();
}

setupMenu();
const gallery = document.getElementById('work-list');
if (gallery) {
  setupGallery(gallery);
  setupDirectory();
  setupProjectGrid();
  setupExhibitionReveal();
  playOpening();
}
