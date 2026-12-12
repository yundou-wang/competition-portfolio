'use strict';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const number = value => String(value).padStart(2, '0');
const projectUrl = project => `project.html?work=${project.id}&v=24`;
const projectImage = (project, imageClass = '', loading = 'lazy', deferred = false) => `<img class="${imageClass}" ${deferred ? 'data-src' : 'src'}="assets/${project.cover}" alt="${project.alt}" width="1280" height="854" loading="${loading}" draggable="false">`;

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

function setupDirectory(section) {
  const toggle = section.querySelector('.folder-toggle');
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));
  const awards = panel.querySelector('[data-award-strip]');
  const prepareAwards = awards && setupAwardStrip(awards, panel);
  const year = section.dataset.folderYear;
  function setOpen(open, remember = true) {
    if (remember) {
      const folders = {...history.state?.folders, [year]: open};
      history.replaceState({...history.state, folders}, '');
    }
    panel.inert = !open;
    if (prepareAwards) prepareAwards(open);
    toggle.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('is-open', open);
  }
  toggle.addEventListener('click', () => setOpen(panel.inert));
  const url = new URL(location.href);
  if (year === '2026' && (url.searchParams.get('folder') === '2025' || url.hash === '#index-2025')) {
    url.searchParams.set('folder', '2026');
    url.hash = section.id;
    history.replaceState(history.state, '', url);
    section.scrollIntoView({behavior:'instant'});
  }
  if (history.state?.folders?.[year] ?? (url.searchParams.get('folder') === year)) setOpen(true, false);
  section.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panel.inert) return;
    event.stopPropagation();
    setOpen(false);
    toggle.focus({preventScroll: true});
  });
}

function setupAwardStrip(strip, panel) {
  const rail = strip.querySelector('.award-rail');
  const cards = [...rail.children];
  const duration = 920;
  const stagger = 50;
  let moving = [];
  panel.style.setProperty('--award-close-duration', `${duration}ms`);

  function prepareMotion(open) {
    // Measure stationary slots, not the links that may still be moving.
    const view = rail.getBoundingClientRect();
    const center = (view.left + view.right) / 2;
    const visible = [];
    const start = Math.max(0, Math.floor(rail.scrollLeft / (cards[0].getBoundingClientRect().width + (parseFloat(getComputedStyle(rail).columnGap) || 0))) - 1);
    for (let i = start; i < cards.length; i++) {
      const card = cards[i];
      const rect = card.getBoundingClientRect();
      if (rect.left >= view.right) break;
      if (rect.right > view.left) {
        visible.push({card, offset: center - (rect.left + rect.right) / 2});
      }
    }
    const travel = duration - stagger * (visible.length - 1);
    panel.style.setProperty('--award-travel', `${travel}ms`);
    for (const card of moving) {
      if (!visible.some(item => item.card === card)) card.removeAttribute('data-award-motion');
    }
    moving = visible.map(({card, offset}, i) => {
      card.style.setProperty('--award-stack-x', `${offset}px`);
      card.style.setProperty('--award-delay', `${(open ? i : visible.length - 1 - i) * stagger}ms`);
      return card;
    });
    // Commit the initial stack positions before enabling the opening transition.
    if (open) void rail.offsetWidth;
    for (const card of moving) card.setAttribute('data-award-motion', '');
  }

  if (cards.length < 2) return prepareMotion;

  const controls = strip.querySelector('.award-controls');
  const [previous, next] = controls.querySelectorAll(':scope > button');
  const position = controls.querySelector('output');
  const mobile = matchMedia('(max-width: 700px)');
  const visibleCount = () => Math.min(mobile.matches ? 1 : 4, cards.length);
  const last = () => cards.length - visibleCount();
  const step = () => (cards.at(-1).offsetLeft - cards[0].offsetLeft) / (cards.length - 1);
  const maxScroll = () => rail.scrollWidth - rail.clientWidth;
  const clamp = index => Math.min(Math.max(0, index), last());
  const key = 'award-position:' + location.pathname.replace(/[^/]*$/, '') + panel.id;
  let anchor = 0;
  let offset = 0;
  let columns = visibleCount();
  let spacing = 0;
  let first;
  // A tab remembers its own year and position. Private browsing may deny storage.
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (Number.isInteger(saved?.anchor) && saved.anchor >= 0 && saved.anchor < cards.length) {
      anchor = saved.anchor;
      offset = saved.columns === columns && Number.isFinite(saved.offset) ? clamp(saved.offset) : anchor;
    }
  } catch {}

  function save() {
    try { sessionStorage.setItem(key, JSON.stringify({anchor, offset, columns})); } catch {}
  }
  window.addEventListener('pagehide', save);
  rail.addEventListener('scrollend', save);
  let target = null;
  let wheelPosition = 0;
  let wheelFrame = 0;
  let lockedLeft = 0;
  let nearby = false;
  let placing = false;
  let pending = 0;
  let slots = [];
  const covers = cards.map(card => card.querySelector('img'));
  for (const img of covers) {
    if (!img.srcset) continue;
    const useOriginal = () => img.removeAttribute('srcset');
    img.addEventListener('error', useOriginal, {once: true});
    if (img.complete && !img.naturalWidth) useOriginal();
  }

  let lastMove = 0;
  let idleId;
  const loaded = new Set();
  const suspended = new WeakMap();

  function requestCover(img, priority) {
    if (!img) return;
    loaded.add(img);
    if (img.fetchPriority !== priority) img.fetchPriority = priority;
    if (img.loading !== 'eager') img.loading = 'eager';
    const source = suspended.get(img);
    if (source) {
      if (source.srcset) img.srcset = source.srcset;
      img.src = source.src;
      suspended.delete(img);
    }
  }

  function loadWindow(direction, fast = false) {
    if (!nearby || panel.inert) return;
    const start = first ?? 0;
    const end = start + visibleCount();
    const batch = ++pending;
    // Include the partially exposed cards at both edges.
    const onScreen = covers.slice(Math.max(0, start - 1), end + 1);
    for (const img of onScreen) requestCover(img, 'high');
    const count = navigator.connection?.saveData ? 0 : fast ? 7 : 4;
    const ahead = direction > 0
      ? covers.slice(end + 1, end + 1 + count)
      : covers.slice(Math.max(0, start - 1 - count), Math.max(0, start - 1)).reverse();
    const preload = () => {
      if (batch !== pending || panel.inert || !nearby) return;
      for (const img of ahead) requestCover(img, 'low');
      // Retain a buffer for reversing direction, release distant mobile images.
      if (!mobile.matches || loaded.size <= 25) return;
      const keep = new Set(covers.slice(Math.max(0, start - 12), end + 12));
      for (const img of loaded) {
        if (keep.has(img) || !img.complete || !img.naturalWidth) continue;
        suspended.set(img, {src: img.getAttribute('src'), srcset: img.srcset});
        img.loading = 'lazy';
        img.removeAttribute('srcset');
        img.removeAttribute('src');
        loaded.delete(img);
      }
    };
    if ('requestIdleCallback' in window) {
      window.cancelIdleCallback?.(idleId);
      idleId = requestIdleCallback(preload, {timeout: fast ? 120 : 500});
    } else {
      clearTimeout(idleId);
      idleId = setTimeout(preload, fast ? 50 : 120);
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      if (nearby) loadWindow(1);
    }, {rootMargin: '100px 0px'}).observe(rail);
  } else nearby = true;

  function update() {
    const left = rail.scrollLeft;
    const endOfRail = maxScroll();
    if (columns !== visibleCount() || spacing !== step()) return layout();
    const start = spacing > 0 ? clamp(Math.round(left / spacing)) : 0;
    if (target !== null && Math.abs(left - Math.min(target * spacing, endOfRail)) < 1) target = null;
    previous.disabled = left < 1;
    next.disabled = spacing <= 0 || !last() || left >= endOfRail - 1;
    offset = spacing ? left / spacing : 0;
    if (first === start) return;
    if (!rotating && (anchor < start || anchor >= start + columns)) anchor = start;
    const now = performance.now();
    const fast = first !== undefined && (Math.abs(first - start) > 1 || now - lastMove < 150);
    lastMove = now;
    const direction = start < first ? -1 : 1;
    first = start;
    const visible = visibleCount();
    const end = number(first + visible);
    const range = visible === 1 ? end : `${number(first + 1)}–${end}`;
    const label = `${range} / ${number(cards.length)}`;
    position.value = label;
    jump.setAttribute('aria-label', label + '，输入编号跳转');
    const from = Math.max(0, first - 1);
    const nextSlots = cards.slice(from, first + 5);
    for (const card of slots) {
      if (!nextSlots.includes(card)) delete card.dataset.awardSlot;
    }
    slots = nextSlots;
    slots.forEach((card, i) => {
      card.dataset.awardSlot = from + i - first + (cards.length === 2 ? 1 : 0);
    });
    loadWindow(direction, fast);
  }

  function stopWheel() {
    cancelAnimationFrame(wheelFrame);
    wheelFrame = 0;
  }

  function followWheel() {
    const distance = wheelPosition - rail.scrollLeft;
    const finished = Math.abs(distance) < 2;
    rail.scrollLeft = finished ? wheelPosition : rail.scrollLeft + distance * .35;
    wheelFrame = finished ? 0 : requestAnimationFrame(followWheel);
  }

  function place() {
    stopWheel();
    target = null;
    const start = clamp(Math.round(offset));
    if (anchor < start || anchor >= start + columns) offset = anchor;
    lockedLeft = Math.min(maxScroll(), clamp(offset) * spacing);
    rail.scrollTo({left: lockedLeft, behavior: 'instant'});
    first = undefined;
    update();
  }

  let resizeFrame;
  let rotating = false;
  function layout() {
    if (columns !== visibleCount()) {
      // Scroll snapping may still use the old rail width during rotation.
      rotating = true;
      offset = anchor;
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = requestAnimationFrame(() => {
          rotating = false;
          offset = anchor;
          spacing = step();
          place();
        });
      });
    }
    columns = visibleCount();
    strip.style.setProperty('--award-visible', columns);
    strip.dataset.awardVisible = columns;
    strip.toggleAttribute('data-award-overflow', last() > 0);
    controls.hidden = last() === 0;
    rail.tabIndex = last() ? 0 : -1;
    spacing = step();
    place();
  }

  const jump = controls.querySelector('.award-jump');
  const form = controls.querySelector('form');
  const input = form.querySelector('input');
  form.querySelector('span').textContent = '/ ' + cards.length;
  input.setAttribute('aria-label', '输入作品编号，1 到 ' + cards.length);
  function finishJump(focus = false) {
    form.hidden = true;
    jump.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-invalid');
    input.setCustomValidity('');
    if (focus) jump.focus({preventScroll: true});
  }
  jump.addEventListener('click', () => {
    jump.setAttribute('aria-expanded', 'true');
    form.hidden = false;
    input.value = number(first + 1);
    input.focus({preventScroll: true});
    input.select();
  });
  input.addEventListener('blur', () => finishJump());
  input.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    finishJump(true);
  });
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    input.setCustomValidity('');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = input.value.trim();
    const index = Number(value) - 1;
    if (!/^\d+$/.test(value) || index < 0 || index >= cards.length) {
      input.setAttribute('aria-invalid', 'true');
      input.setCustomValidity('请输入 1 到 ' + cards.length + ' 之间的整数');
      input.reportValidity();
      input.select();
      return;
    }
    finishJump(true);
    anchor = index;
    offset = index;
    place();
    save();
  });

  let touch;
  rail.addEventListener('pointerdown', event => {
    touch = event.pointerType === 'touch' ? {x: event.clientX, y: event.clientY} : null;
  }, {passive: true});
  rail.addEventListener('pointermove', event => {
    if (touch && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 10) touch.moved = true;
  }, {passive: true});
  rail.addEventListener('click', event => {
    if (event.detail && touch?.moved) {
      event.preventDefault();
      return;
    }
    const index = cards.indexOf(event.target.closest('.award-slot'));
    if (index < 0) return;
    anchor = index;
    save();
  }, true);

  function move(direction) {
    stopWheel();
    target = clamp((target ?? first) + direction);
    requestCover(covers[direction > 0 ? target + columns - 1 : target], 'high');
    const smooth = !reducedMotion.matches;
    rail.scrollTo({
      left: target * step(),
      behavior: smooth ? 'smooth' : 'auto'
    });
    if (!smooth) update();
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  rail.addEventListener('keydown', event => {
    if (!last() || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });
  rail.addEventListener('scroll', () => {
    if (panel.inert) {
      // A final native smooth-scroll frame can arrive after the close click.
      if (Math.abs(rail.scrollLeft - lockedLeft) > 1) rail.scrollLeft = lockedLeft;
      return;
    }
    if (rail.scrollLeft > 0 && !rail.hasAttribute('data-award-browsing') && !placing) rail.setAttribute('data-award-browsing', '');
    update();
  }, {passive: true});
  rail.addEventListener('pointerdown', () => {
    stopWheel();
    target = null;
  }, {passive: true});
  rail.addEventListener('focusin', event => {
    const index = cards.indexOf(event.target.closest('.award-slot'));
    if (index < first || index >= first + visibleCount()) target = null;
  });
  if (cards.length > 4) rail.addEventListener('wheel', event => {
    const mode = event.deltaMode;
    const {deltaX, deltaY} = event;
    if (event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(deltaY) <= Math.abs(deltaX)) {
      stopWheel();
      target = null;
      return;
    }
    if (mobile.matches || !event.cancelable) return;
    const left = rail.scrollLeft;
    const endOfRail = maxScroll();
    if ((deltaY < 0 && left < 1) || (deltaY > 0 && left >= endOfRail - 1)) return;
    event.preventDefault();
    target = null;
    const pixelsPerUnit = mode === WheelEvent.DOM_DELTA_LINE ? 16 : mode === WheelEvent.DOM_DELTA_PAGE ? step() : 1;
    const start = wheelFrame && Math.sign(wheelPosition - left) === Math.sign(deltaY) ? wheelPosition : left;
    wheelPosition = Math.round(Math.min(Math.max(start + deltaY * pixelsPerUnit, 0), endOfRail));
    if (reducedMotion.matches) rail.scrollLeft = wheelPosition;
    else if (!wheelFrame) wheelFrame = requestAnimationFrame(followWheel);
  }, {passive: false});
  mobile.addEventListener('change', layout);
  const awardResize = new ResizeObserver(() => {
    if (spacing !== step() || columns !== visibleCount()) layout();
    else if (!panel.inert) update();
  });
  awardResize.observe(rail);
  awardResize.observe(cards[0]);
  layout();
  window.addEventListener('pageshow', event => {
    if (event.persisted && !panel.inert) place();
  });
  return open => {
    if (open) {
      delete rail.dataset.awardBrowsing;
      placing = true;
      place();
      requestAnimationFrame(() => { placing = false; });
    } else {
      finishJump();
      save();
      stopWheel();
      target = null;
      lockedLeft = rail.scrollLeft;
      rail.scrollTo({left: lockedLeft, behavior: 'instant'});
    }
    prepareMotion(open);
  };
}

function setupSectionBackgrounds() {
  const sections = document.querySelectorAll('[data-deferred-background]');
  function show(section) {
    if (!section?.hasAttribute('data-deferred-background')) return;
    section.removeAttribute('data-deferred-background');
    for (const img of section.querySelectorAll('img[data-src]')) {
      img.src = img.dataset.src;
      delete img.dataset.src;
    }
  }
  if (!('IntersectionObserver' in window)) {
    sections.forEach(show);
    return;
  }

  // Adjacent full-height sections share an edge even when only one is visible.
  const observer = new IntersectionObserver(entries => {
    entries.forEach(({target, isIntersecting}) => {
      if (!isIntersecting) return;
      show(target);
      observer.unobserve(target);
    });
  }, {rootMargin: '-1px 0px'});
  sections.forEach(section => observer.observe(section));
  const sectionFor = hash => document.getElementById(hash.slice(1))?.closest('section');
  show(sectionFor(location.hash));
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    const target = sectionFor(link.hash);
    if (!target) continue;
    for (const event of ['pointerenter', 'focus', 'click']) {
      link.addEventListener(event, () => show(target), {once: true});
    }
  }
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
        ${projectImage(project, '', 'lazy', true)}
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
  setupGallery(gallery);
  setupSectionBackgrounds();
  document.querySelectorAll('[data-folder-year]').forEach(setupDirectory);
  setupExhibitionReveal();
}
