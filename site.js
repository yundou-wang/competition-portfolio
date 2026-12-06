'use strict';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const number = value => String(value).padStart(2, '0');
const projectUrl = project => `project.html?work=${project.id}&v=24`;
const projectImage = (project, imageClass = '', loading = 'lazy') => `<img class="${imageClass}" src="assets/${project.cover}" alt="${project.alt}" width="1280" height="854" loading="${loading}" draggable="false">`;

const workGroups = [
  {label: 'UI 设计', english: 'Interface', projectId: 'tide'},
  {label: '平面设计', english: 'Graphic Design', projectId: 'soft-signal'},
  {label: '电商设计', english: 'E-commerce', projectId: 'still-objects'},
  {label: '其他设计', english: 'Other Work', projectId: 'afterlight'}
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

function renderDirectoryGroups(container) {
  container.innerHTML = workGroups.map((group, index) => {
    const project = projects.find(item => item.id === group.projectId);
    return `<a class="folder-link" href="${projectUrl(project)}" aria-label="${group.label}，查看${project.title}">
      <div class="folder-card-meta" aria-hidden="true"><span>${number(index + 1)}</span><span>YUN / 2026</span></div>
      ${projectImage(project)}
      <div class="folder-card-name"><span>${group.english}</span><strong>${group.label}</strong></div>
      <p>${project.subtitle}</p>
      <span class="folder-card-link" aria-hidden="true">查看${project.title} <span>↗</span></span>
    </a>`;
  }).join('');
}

function setupDirectory(section) {
  const toggle = section.querySelector('.folder-toggle');
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));
  const groups = panel.querySelector('[data-folder-groups]');
  const awards = panel.querySelector('[data-award-strip]');
  const resetAwards = awards && setupAwardStrip(awards);
  function setOpen(open) {
    if (open && groups && !groups.firstElementChild) renderDirectoryGroups(groups);
    if (open && resetAwards) resetAwards();
    toggle.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    panel.classList.toggle('is-open', open);
  }
  toggle.addEventListener('click', () => setOpen(panel.inert));
  if (section.id === 'index-2025' && new URLSearchParams(location.search).get('folder') === '2025') {
    setOpen(true);
  }
  section.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panel.inert) return;
    event.stopPropagation();
    setOpen(false);
    toggle.focus({preventScroll: true});
  });
}

function setupAwardStrip(strip) {
  const rail = strip.querySelector('.award-rail');
  const cards = [...rail.children];
  if (cards.length < 2) return;

  const controls = strip.querySelector('.award-controls');
  const [previous, next] = controls.querySelectorAll('button');
  const position = controls.querySelector('output');
  const mobile = matchMedia('(max-width: 700px)');
  const visibleCount = () => Math.min(mobile.matches ? 1 : 4, cards.length);
  const last = () => cards.length - visibleCount();
  const step = () => cards[1].offsetLeft - cards[0].offsetLeft;
  const clamp = index => Math.min(Math.max(0, index), last());
  let first = 0;
  let target = null;
  let wheel = null;

  cards.forEach((card, i) => { card.dataset.awardNumber = number(i + 1); });

  function update() {
    first = clamp(Math.round(rail.scrollLeft / step()));
    if (first === target) target = null;
    const visible = visibleCount();
    const end = number(first + visible);
    const range = visible === 1 ? end : `${number(first + 1)}–${end}`;
    const label = `${range} / ${number(cards.length)}`;
    if (position.value !== label) position.value = label;
    previous.disabled = first === 0;
    next.disabled = first === last();
    cards.forEach((card, i) => {
      card.dataset.awardSlot = i - first + (cards.length === 2 ? 1 : 0);
    });
  }

  function reset() {
    target = null;
    wheel = null;
    rail.scrollLeft = 0;
    update();
  }

  function layout() {
    strip.style.setProperty('--award-visible', visibleCount());
    strip.dataset.awardVisible = visibleCount();
    strip.toggleAttribute('data-award-overflow', last() > 0);
    controls.hidden = last() === 0;
    rail.tabIndex = last() ? 0 : -1;
    reset();
  }

  function move(direction) {
    const index = target ?? first;
    const destination = clamp(index + direction);
    if (index === destination) return;
    target = destination;
    rail.scrollTo({
      left: destination * step(),
      behavior: reducedMotion.matches ? 'auto' : 'smooth'
    });
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  rail.addEventListener('keydown', event => {
    if (!last() || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });
  rail.addEventListener('scroll', update, {passive: true});
  rail.addEventListener('pointerdown', () => { target = null; }, {passive: true});
  rail.addEventListener('focusin', event => {
    const index = cards.indexOf(event.target);
    if (index < first || index >= first + visibleCount()) target = null;
  });
  if (cards.length > 4) rail.addEventListener('wheel', event => {
    const mode = event.deltaMode;
    const {deltaX, deltaY, timeStamp} = event;
    if (event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(deltaY) <= Math.abs(deltaX)) {
      wheel = null;
      target = null;
      return;
    }
    const direction = Math.sign(deltaY);
    const index = target ?? first;
    if (clamp(index + direction) === index || !event.cancelable) {
      wheel = null;
      return;
    }
    event.preventDefault();
    if (!wheel || wheel.direction !== direction || timeStamp - wheel.lastEvent > 160) {
      wheel = {direction, distance: 0, lastEvent: timeStamp, lastMove: -Infinity};
    }
    const pixelsPerUnit = mode === WheelEvent.DOM_DELTA_LINE ? 16 : mode === WheelEvent.DOM_DELTA_PAGE ? step() : 1;
    wheel.lastEvent = timeStamp;
    wheel.distance += Math.abs(deltaY) * pixelsPerUnit;
    if (wheel.distance < 36 || timeStamp - wheel.lastMove < 170) return;
    wheel.lastMove = timeStamp;
    wheel.distance = 0;
    move(direction);
  }, {passive: false});
  mobile.addEventListener('change', layout);
  layout();
  return reset;
}

function setupSectionBackgrounds() {
  const sections = document.querySelectorAll('[data-deferred-background]');
  const show = section => section.removeAttribute('data-deferred-background');
  if (!('IntersectionObserver' in window)) {
    sections.forEach(show);
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(({target, isIntersecting}) => {
      if (!isIntersecting) return;
      show(target);
      observer.unobserve(target);
    });
  }, {rootMargin: '150px 0px'});
  sections.forEach(section => observer.observe(section));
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
    </article>`).join('');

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
  let wheel = null;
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
  track.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    const mode = event.deltaMode;
    const {deltaX, deltaY, timeStamp} = event;
    if (event.shiftKey || Math.abs(deltaX) >= Math.abs(deltaY)) {
      target = null;
      wheel = null;
      return;
    }

    const direction = Math.sign(deltaY);
    const index = target ?? current;
    if (clamp(index + direction) === index || !event.cancelable) {
      wheel = null;
      return;
    }

    event.preventDefault();
    if (!wheel || wheel.direction !== direction || timeStamp - wheel.lastEvent > 160) {
      wheel = {direction, distance: 0, lastEvent: timeStamp, lastMove: -Infinity};
    }
    const pixelsPerUnit = mode === WheelEvent.DOM_DELTA_LINE ? 16 : mode === WheelEvent.DOM_DELTA_PAGE ? step() : 1;
    wheel.lastEvent = timeStamp;
    wheel.distance += Math.abs(deltaY) * pixelsPerUnit;
    if (wheel.distance < 36 || timeStamp - wheel.lastMove < 170) return;

    wheel.distance = 0;
    wheel.lastMove = timeStamp;
    move(direction);
  }, {passive: false});
  new ResizeObserver(queueUpdate).observe(track);
  if (matchMedia('(min-width: 861px)').matches) goTo(2, false);
  updateGallery();
}

setupMenu();
const gallery = document.getElementById('work-list');
if (gallery) {
  setupSectionBackgrounds();
  setupGallery(gallery);
  document.querySelectorAll('.index-section').forEach(setupDirectory);
  setupExhibitionReveal();
}
