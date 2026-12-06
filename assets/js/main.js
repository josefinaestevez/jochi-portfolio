// Nav: scrolled state
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

// Mobile nav toggle
const toggle = document.querySelector('.nav-toggle');
const navLinks = document.getElementById('nav-links');

function isMenuOpen() {
  return navLinks?.classList.contains('open') ?? false;
}

function setMenuOpen(open) {
  navLinks?.classList.toggle('open', open);
  nav.classList.toggle('menu-open', open);
  toggle?.setAttribute('aria-expanded', String(open));
  // The lightbox locks scrolling too; leave it locked while that is open.
  document.body.style.overflow = open || isLightboxOpen() ? 'hidden' : '';
}

toggle?.addEventListener('click', () => setMenuOpen(!isMenuOpen()));

// Every link in the nav (the logo and the menu links) scrolls the page, so
// the menu gets out of the way.
nav.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    if (isMenuOpen()) setMenuOpen(false);
  });
});

document.addEventListener('keydown', e => {
  // While the lightbox is open, Escape is its own (see below).
  if (e.key !== 'Escape' || !isMenuOpen() || isLightboxOpen()) return;
  e.preventDefault();
  setMenuOpen(false);
  toggle?.focus();
});

// The menu only exists up to 600px (the same query as the CSS). Widening the
// window (or rotating a phone) past that while it is open hides it but would
// leave the page scroll-locked.
const mobileNav = window.matchMedia('(max-width: 600px)');
const onNavBreakpoint = () => {
  if (!mobileNav.matches && isMenuOpen()) setMenuOpen(false);
};
// Safari before 14 only has the older addListener.
if (mobileNav.addEventListener) mobileNav.addEventListener('change', onNavBreakpoint);
else mobileNav.addListener(onNavBreakpoint);

// Gallery lightbox
const galleryItems = Array.from(document.querySelectorAll('.gallery-item'));
const lightbox     = document.getElementById('lightbox');
const lightboxImg  = document.getElementById('lightbox-img');
const counter      = document.getElementById('lightbox-counter');
const closeBtn     = document.querySelector('.lightbox-close');
const prevBtn      = document.querySelector('.lightbox-prev');
const nextBtn      = document.querySelector('.lightbox-next');

const photos = galleryItems.map(el => {
  const img = el.querySelector('img');
  return { src: img.dataset.full || img.src, alt: img.alt };
});
let current = 0;
let opener  = null;

function photoLabel(index) {
  return `Photo ${index + 1} of ${photos.length}`;
}

// While a full-size photo loads, the previous one stays on screen: the
// is-loading class dims it and shows a spinner (see the CSS). No aria-busy:
// it would hold back the "Photo N of M" live region inside the dialog.
function setLoading(loading) {
  lightbox.classList.toggle('is-loading', loading);
}

// A failed photo is hidden rather than leaving the previous one on screen
// under the new photo's alt text and counter.
lightboxImg?.addEventListener('load', () => {
  lightboxImg.style.visibility = '';
  setLoading(false);
});
lightboxImg?.addEventListener('error', () => {
  lightboxImg.style.visibility = 'hidden';
  setLoading(false);
});

function show(index) {
  current = (index + photos.length) % photos.length;
  lightboxImg.src = photos[current].src;
  lightboxImg.alt = photos[current].alt;
  // Already decoded (cached or preloaded): no load state.
  setLoading(!lightboxImg.complete);
  if (counter) counter.textContent = photoLabel(current);
  for (const offset of [-1, 1]) {
    new Image().src = photos[(current + offset + photos.length) % photos.length].src;
  }
}

function isLightboxOpen() {
  return lightbox && !lightbox.hidden;
}

// Everything outside the dialog is made inert while it is open.
// Only elements that weren't inert already are touched, and only they are restored.
let inertedByLightbox = [];

function setBackgroundInert(inert) {
  if (inert) {
    inertedByLightbox = Array.from(document.body.children)
      .filter(el => el !== lightbox && el.tagName !== 'SCRIPT' && !el.inert);
    inertedByLightbox.forEach(el => { el.inert = true; });
  } else {
    inertedByLightbox.forEach(el => { el.inert = false; });
    inertedByLightbox = [];
  }
}

function openLightbox(index) {
  opener = galleryItems[index];
  show(index);
  // The photo from the last viewing is unrelated: show only the spinner.
  if (!lightboxImg.complete) lightboxImg.style.visibility = 'hidden';
  lightbox.hidden = false;
  setBackgroundInert(true);
  document.body.style.overflow = 'hidden';
  closeBtn?.focus();
}

function closeLightbox() {
  lightbox.hidden = true;
  setBackgroundInert(false);
  document.body.style.overflow = isMenuOpen() ? 'hidden' : '';
  opener?.focus();
  opener = null;
}

galleryItems.forEach((item, i) => {
  item.setAttribute('role', 'button');
  item.setAttribute('tabindex', '0');
  item.setAttribute('aria-haspopup', 'dialog');
  item.setAttribute('aria-label', `Open ${photoLabel(i).toLowerCase()}`);
  item.addEventListener('click', () => openLightbox(i));
  item.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(i); }
  });
});

closeBtn?.addEventListener('click', closeLightbox);
prevBtn?.addEventListener('click', () => show(current - 1));
nextBtn?.addEventListener('click', () => show(current + 1));
lightbox?.addEventListener('click', e => {
  if (e.target === lightbox && !justSwiped()) closeLightbox();
});

// Swipe left or right on touch screens to change photo. The listeners are
// passive and never cancel anything, so pinch-zoom and scrolling work as
// usual. Gestures with more than one finger, mostly vertical ones and those
// made while the page is pinch-zoomed in (where one finger pans) are ignored.
const SWIPE_MIN_X = 50;   // px
const SWIPE_MAX_MS = 800;
let swipe = null;
let swipedAt = 0;

function justSwiped() {
  return Date.now() - swipedAt < 400;
}

function isZoomedIn() {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

lightbox?.addEventListener('touchstart', e => {
  if (e.touches.length !== 1 || isZoomedIn()) {
    swipe = null;
    return;
  }
  const t = e.touches[0];
  swipe = { x: t.clientX, y: t.clientY, time: Date.now() };
}, { passive: true });

lightbox?.addEventListener('touchmove', e => {
  if (e.touches.length > 1) swipe = null;
}, { passive: true });

lightbox?.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });

lightbox?.addEventListener('touchend', e => {
  const start = swipe;
  swipe = null;
  if (!start || e.touches.length || isZoomedIn()) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - start.x;
  const dy = t.clientY - start.y;
  if (Math.abs(dx) < SWIPE_MIN_X || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  if (Date.now() - start.time > SWIPE_MAX_MS) return;
  swipedAt = Date.now();
  // Like a carousel: swiping left brings the next photo.
  show(current + (dx < 0 ? 1 : -1));
}, { passive: true });

// Keep Tab inside the dialog while it is open.
function trapFocus(e) {
  const focusable = [closeBtn, prevBtn, nextBtn].filter(Boolean);
  const first = focusable[0];
  const last  = focusable[focusable.length - 1];
  if (!lightbox.contains(document.activeElement)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  } else if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

document.addEventListener('keydown', e => {
  if (!isLightboxOpen()) return;
  if (e.key === 'Tab')        trapFocus(e);
  if (e.key === 'Escape')     { e.preventDefault(); closeLightbox(); }
  if (e.key === 'ArrowLeft')  { e.preventDefault(); show(current - 1); }
  if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
});

// ===== RA EVENTS =====
// The date, ordering and link rules live in events.js (see there). It is
// imported on demand, so if it fails to load only the events list shows its
// error state; the rest of this file keeps working.
async function fetchEvents() {
  const res = await fetch('assets/data/events.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { events } = await res.json();
  if (!Array.isArray(events)) throw new Error('Unexpected events file');
  return events;
}

function textOf(value) {
  return typeof value === 'string' ? value : '';
}

function span(className, text) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

function eventRow(ev, today, { eventUrl, fmtDate, isPastEvent }) {
  const venue = textOf(ev.venue);
  const loc   = [textOf(ev.city), textOf(ev.country)].filter(Boolean).join(', ');

  const row = document.createElement('a');
  row.className = 'event-row';
  row.classList.toggle('is-past', isPastEvent(ev, today));
  row.href   = eventUrl(ev.url);
  row.target = '_blank';
  row.rel    = 'noopener';

  row.append(
    span('event-date', fmtDate(ev.date)),
    span('event-sep', '/'),
    span('event-name', textOf(ev.title) || venue || '—'),
  );
  if (venue) row.append(span('event-sep', '/'), span('event-venue', venue));
  if (loc)   row.append(span('event-sep', '/'), span('event-location', loc));
  row.append(span('event-arrow', '↗'));
  return row;
}

// #events-status is a live region that stays in place, so screen readers
// announce the loading, empty and error messages when its text changes.
// The Resident Advisor link right after #events-list is the way forward.
function setEventsStatus(status, message) {
  status.textContent = message;
  status.hidden = !message;
}

function renderEventList(rows, list, status) {
  list.querySelectorAll('.event-row').forEach(row => row.remove());
  if (!rows.length) {
    setEventsStatus(status, 'No events to show right now. See the full list on Resident Advisor below.');
    return;
  }
  setEventsStatus(status, '');
  list.append(...rows);
}

function renderError(list, status) {
  list.querySelectorAll('.event-row').forEach(row => row.remove());
  setEventsStatus(status, 'Couldn\'t load events. See them on Resident Advisor below.');
}

async function initEvents() {
  const list   = document.getElementById('events-list');
  const status = document.getElementById('events-status');
  if (!list || !status) {
    stopWatchingHash();
    return;
  }

  try {
    const [helpers, data] = await Promise.all([import('./events.js'), fetchEvents()]);
    // One "today" for both the order and the past style, so they always agree.
    const today  = helpers.todayInEventZone();
    const events = helpers.orderEvents(helpers.validEvents(data), today);
    renderEventList(events.map(ev => eventRow(ev, today, helpers)), list, status);
  } catch (err) {
    console.warn('Events failed to load:', err.message);
    renderError(list, status);
  }
  returnToHashTarget();
}

// ===== SCROLL POSITION WHILE EVENTS LOAD =====
// The browser scrolls to the #fragment before the events list has rendered.
// The rows then push everything below the list (Gallery, Contact) further
// down, out of view. Once the list is in, go back to the target, unless the
// visitor has since scrolled, pressed a key, tapped, clicked or moved focus.
// Following an in-page link resumes it. Reloads and history moves don't:
// there the browser restores the visitor's own position, which may not be the
// #fragment.
const navEntry = performance.getEntriesByType?.('navigation')[0];
// Safari before 15 has no navigation entry: fall back to the older API (1 reload, 2 back/forward).
const restoresScroll = navEntry
  ? ['reload', 'back_forward'].includes(navEntry.type)
  : [1, 2].includes(performance.navigation?.type);
let followHash = !restoresScroll;
const stopFollowingHash = () => { followHash = false; };
const followNewHash = e => {
  if (e.target.closest?.('a[href^="#"]')) followHash = true;
};
const userMoves = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'focusin'];
userMoves.forEach(type => window.addEventListener(type, stopFollowingHash, { capture: true, passive: true }));
// A link's click comes after its pointerdown, focusin or keydown, so it wins.
window.addEventListener('click', followNewHash, { capture: true });

function hashTarget() {
  try {
    return location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  } catch {
    return null; // malformed %-escape
  }
}

// Jump without the page's smooth scrolling. (Not { behavior: 'instant' }:
// older browsers reject that value and throw.)
function jumpTo(target) {
  const root = document.documentElement;
  root.style.scrollBehavior = 'auto';
  target.scrollIntoView();
  root.style.scrollBehavior = '';
}

function stopWatchingHash() {
  followHash = false;
  userMoves.forEach(type => window.removeEventListener(type, stopFollowingHash, { capture: true }));
  window.removeEventListener('click', followNewHash, { capture: true });
}

function returnToHashTarget() {
  const target = followHash ? hashTarget() : null;
  if (!target) {
    stopWatchingHash();
    return;
  }
  jumpTo(target);
  const again = () => { if (followHash) jumpTo(target); };
  // Chromium can apply one more frame of its smooth scroll to the fragment
  // after the jump, and fonts or images still loading can shift the page a
  // few pixels. Repeat the jump on the next frame and at the load event,
  // unless the visitor has moved by then.
  requestAnimationFrame(() => {
    again();
    if (document.readyState === 'complete') {
      stopWatchingHash();
    } else {
      window.addEventListener('load', () => { again(); stopWatchingHash(); }, { once: true });
    }
  });
}

initEvents();

// ===== MIXES =====
const MIXES = [
  {
    num: '04',
    title: 'Trencadisc @ Born2B',
    meta: 'Born2B · Jun \'26',
    url: 'https://soundcloud.com/jochimusica/trencadisc-born2b',
    trackId: '2381227773',
    cover: 'assets/images/trencadisc-born2b.webp',
  },
  {
    num: '03',
    title: 'Moonrise Sessions Vol. 3',
    meta: 'Macarena · Jan \'25 · 1h30',
    url: 'https://soundcloud.com/jochimusica/moonrise-sessions-vol-3',
    trackId: '2245589858',
    cover: 'assets/images/moonrise-3.webp',
  },
  {
    num: '02',
    title: 'Moonrise Sessions Vol. 2',
    meta: 'Minimal Deep Tech · 1h',
    url: 'https://soundcloud.com/jochimusica/moonrise-sessions-vol-2',
    trackId: '2152516557',
    cover: 'assets/images/moonrise-2.webp',
  },
  {
    num: '01',
    title: 'Moonrise Sessions Vol. 1',
    meta: 'Sin Sync · Rouge Cocktail Club',
    url: 'https://soundcloud.com/jochimusica/moonrise-sessions-vol-1',
    trackId: '2113815915',
    cover: 'assets/images/moonrise-1.webp',
  },
];

function renderMixes() {
  const list = document.getElementById('mixes-list');
  if (!list) return;

  if (!MIXES.length) {
    list.innerHTML = '<p class="mixes-empty">Mixes coming soon.</p>';
    return;
  }

  list.innerHTML = MIXES.map((m) => {
    const thumb = m.cover
      ? `<img class="mix-thumb" src="${m.cover}" alt="${m.title}" loading="lazy" />`
      : `<div class="mix-thumb-placeholder"></div>`;
    return `
      <div class="mix-row" role="button" tabindex="0" data-mix="${m.num}">
        <div class="mix-cover-wrap">
          ${thumb}
          <div class="mix-cover-overlay">
            <span class="mix-play">▶ Play</span>
          </div>
        </div>
        <div class="mix-info">
          <span class="mix-platform">SoundCloud · ${m.num}</span>
          <span class="mix-title">${m.title}</span>
          <span class="mix-meta">${m.meta}</span>
        </div>
      </div>`;
  }).join('');

  list.querySelectorAll('.mix-row').forEach((row, i) => {
    row.addEventListener('click', () => openPlayer(MIXES[i], row));
    row.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPlayer(MIXES[i], row); }
    });
  });
}

// ===== FLOATING PLAYER =====
const playerBar    = document.getElementById('mix-player');
const playerIframe = document.getElementById('mix-player-iframe');
const playerThumb  = document.getElementById('mix-player-thumb');
const playerTitle  = document.getElementById('mix-player-title');
const playerMeta   = document.getElementById('mix-player-meta');
const playerClose  = document.getElementById('mix-player-close');
let playerOpener = null;

function openPlayer(mix, opener) {
  playerOpener = opener;
  playerThumb.hidden  = !mix.cover;
  if (mix.cover) playerThumb.src = mix.cover;
  playerThumb.alt     = mix.title;
  playerTitle.textContent = mix.title;
  playerMeta.textContent  = mix.meta;
  playerIframe.src = `https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/${mix.trackId}&color=%239d87c8&auto_play=true&hide_related=true&show_comments=false&show_user=false&show_reposts=false&show_teaser=false&visual=false&show_artwork=false`;
  playerBar.classList.add('active');
}

playerClose?.addEventListener('click', () => {
  playerBar.classList.remove('active');
  // The closed player is visibility: hidden, so give focus back to the mix row.
  if (playerBar.contains(document.activeElement)) playerOpener?.focus();
  setTimeout(() => {
    // Skip if another mix was opened in the meantime.
    if (!playerBar.classList.contains('active')) playerIframe.src = '';
  }, 350);
});

renderMixes();

// Footer year: the HTML has a fallback for no-JS; keep it current otherwise.
const footerYear = document.getElementById('footer-year');
if (footerYear) footerYear.textContent = String(new Date().getFullYear());
