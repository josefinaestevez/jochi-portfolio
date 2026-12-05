// Nav: scrolled state
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

// Mobile nav toggle
const toggle = document.querySelector('.nav-toggle');
const navLinks = document.getElementById('nav-links');

toggle?.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  toggle.setAttribute('aria-expanded', open);
  nav.classList.toggle('menu-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
});

navLinks?.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    navLinks.classList.remove('open');
    nav.classList.remove('menu-open');
    toggle?.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  });
});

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

function show(index) {
  current = (index + photos.length) % photos.length;
  lightboxImg.src = photos[current].src;
  lightboxImg.alt = photos[current].alt;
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
  lightbox.hidden = false;
  setBackgroundInert(true);
  document.body.style.overflow = 'hidden';
  closeBtn?.focus();
}

function closeLightbox() {
  lightbox.hidden = true;
  setBackgroundInert(false);
  document.body.style.overflow = '';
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
lightbox?.addEventListener('click', e => { if (e.target === lightbox) closeLightbox(); });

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
// Events come from a static file that a scheduled GitHub Actions workflow
// updates once a day from Resident Advisor (.github/workflows/events.yml).
// Each event has id, date (YYYY-MM-DD), title, venue, city, country and an
// optional ra.co url. Whether an event is upcoming or past is worked out here
// from today's date, since the file can be up to a day old.
const EVENT_DATE = /^\d{4}-\d{2}-\d{2}$/;

async function fetchEvents() {
  const res = await fetch('assets/data/events.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { events } = await res.json();
  if (!Array.isArray(events)) throw new Error('Unexpected events file');
  return events.filter(ev =>
    ev && typeof ev === 'object' && typeof ev.id === 'string' &&
    typeof ev.date === 'string' && EVENT_DATE.test(ev.date));
}

// Dates are calendar days, so they are shown as is, not shifted to the visitor's time zone.
function fmtDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
}

// RA dates are zone-less venue-local dates. An event counts as past only once its
// calendar day has ended in every time zone (UTC-12), so it never flips early.
const LATEST_UTC_OFFSET_MS = 12 * 60 * 60 * 1000;

function todayInEventZone(now = new Date()) {
  return new Date(now.getTime() - LATEST_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

function isPastEvent(ev, today = todayInEventZone()) {
  return ev.date < today;
}

const RA_ORIGIN  = 'https://ra.co';
const RA_PROFILE = `${RA_ORIGIN}/dj/jochi`;

// Only link to event pages on ra.co; anything else falls back to the profile.
function eventUrl(value) {
  if (typeof value !== 'string' || !value) return RA_PROFILE;
  try {
    const url = new URL(value);
    return url.origin === RA_ORIGIN ? url.href : RA_PROFILE;
  } catch {
    return RA_PROFILE;
  }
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

function eventRow(ev, today) {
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

function renderEventList(events, list, status) {
  list.querySelectorAll('.event-row').forEach(row => row.remove());
  if (!events.length) {
    setEventsStatus(status, 'No events to show right now. See the full list on Resident Advisor below.');
    return;
  }
  const today = todayInEventZone();
  setEventsStatus(status, '');
  list.append(...events.map(ev => eventRow(ev, today)));
}

function renderError(list, status) {
  list.querySelectorAll('.event-row').forEach(row => row.remove());
  setEventsStatus(status, 'Couldn\'t load events. See them on Resident Advisor below.');
}

async function initEvents() {
  const list   = document.getElementById('events-list');
  const status = document.getElementById('events-status');
  if (!list || !status) return;

  try {
    const events = await fetchEvents();

    const today  = todayInEventZone();
    const future = events.filter(ev => !isPastEvent(ev, today)).sort((a, b) => a.date.localeCompare(b.date));
    const done   = events.filter(ev =>  isPastEvent(ev, today)).sort((a, b) => b.date.localeCompare(a.date));

    renderEventList([...future, ...done], list, status);
  } catch (err) {
    console.warn('Events failed to load:', err.message);
    renderError(list, status);
  }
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

// ===== INSTAGRAM FEED =====
// Posts come from a static file that a scheduled GitHub Actions workflow
// updates (.github/workflows/instagram.yml). If it is missing or empty, the
// grid stays hidden and only the "Follow on Instagram" link shows.
function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function createInstagramItem(post) {
  const href = safeHttpsUrl(post.permalink);
  const src = safeHttpsUrl(post.image);
  if (!href || !src) return null;

  const link = document.createElement('a');
  link.className = 'instagram-item';
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label', post.video ? 'Video on Instagram' : 'Post on Instagram');

  const img = document.createElement('img');
  img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = '';
  img.src = src;
  // Instagram image URLs expire; drop posts whose image no longer loads.
  img.addEventListener('error', () => {
    const grid = link.parentElement;
    link.remove();
    if (grid && !grid.children.length) grid.hidden = true;
  });
  link.append(img);

  if (post.video) {
    const badge = document.createElement('span');
    badge.className = 'instagram-video-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = '\u25B6';
    link.append(badge);
  }
  return link;
}

async function loadInstagramFeed() {
  const grid = document.getElementById('instagram-grid');
  if (!grid) return;

  try {
    const res = await fetch('assets/data/instagram.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { posts } = await res.json();
    if (!Array.isArray(posts)) return;

    const items = posts
      .slice(0, 9)
      .map(post => (post && typeof post === 'object' ? createInstagramItem(post) : null))
      .filter(Boolean);
    if (!items.length) return;

    grid.replaceChildren(...items);
    grid.hidden = false;
  } catch (err) {
    console.warn('Instagram feed failed:', err.message);
  }
}

loadInstagramFeed();

// Footer year: the HTML has a fallback for no-JS; keep it current otherwise.
const footerYear = document.getElementById('footer-year');
if (footerYear) footerYear.textContent = String(new Date().getFullYear());
