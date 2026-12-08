// Nav: scrolled state
const nav = document.getElementById("nav");
window.addEventListener(
  "scroll",
  () => {
    nav.classList.toggle("scrolled", window.scrollY > 40);
  },
  { passive: true }
);

// Mobile nav toggle
const toggle = document.querySelector(".nav-toggle");
const navLinks = document.getElementById("nav-links");

function isMenuOpen() {
  return navLinks?.classList.contains("open") ?? false;
}

function setMenuOpen(open) {
  navLinks?.classList.toggle("open", open);
  nav.classList.toggle("menu-open", open);
  toggle?.setAttribute("aria-expanded", String(open));
  // The menu covers the page, so Tab must not reach what is behind it. The lightbox
  // can't be open at the same time: each makes the other's opener inert.
  document.querySelectorAll(".skip-link, main, footer, #mix-player").forEach((el) => {
    el.inert = open;
  });
  // The lightbox locks scrolling too; leave it locked while that is open.
  document.body.style.overflow = open || isLightboxOpen() ? "hidden" : "";
}

toggle?.addEventListener("click", () => setMenuOpen(!isMenuOpen()));

// Every link in the nav (the logo and the menu links) scrolls the page, so
// the menu gets out of the way.
nav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    if (isMenuOpen()) setMenuOpen(false);
  });
});

document.addEventListener("keydown", (e) => {
  // While the lightbox is open, Escape is its own (see below).
  if (e.key !== "Escape" || !isMenuOpen() || isLightboxOpen()) return;
  e.preventDefault();
  setMenuOpen(false);
  toggle?.focus();
});

// The menu only exists up to 600px (the same query as the CSS). Widening the
// window (or rotating a phone) past that while it is open hides it but would
// leave the page scroll-locked.
const mobileNav = window.matchMedia("(max-width: 600px)");
const onNavBreakpoint = () => {
  if (!mobileNav.matches && isMenuOpen()) setMenuOpen(false);
};
// Safari before 14 only has the older addListener.
if (mobileNav.addEventListener) mobileNav.addEventListener("change", onNavBreakpoint);
else mobileNav.addListener(onNavBreakpoint);

// Gallery lightbox
const galleryItems = Array.from(document.querySelectorAll(".gallery-item"));
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const counter = document.getElementById("lightbox-counter");
const closeBtn = document.querySelector(".lightbox-close");
const prevBtn = document.querySelector(".lightbox-prev");
const nextBtn = document.querySelector(".lightbox-next");

const photos = galleryItems.map((el) => {
  const img = el.querySelector("img");
  return { src: img.dataset.full || img.src, alt: img.alt };
});
let current = 0;
let opener = null;

function photoLabel(index) {
  return `Photo ${index + 1} of ${photos.length}`;
}

// While a full-size photo loads, the previous one stays on screen: the
// is-loading class dims it and shows a spinner (see the CSS). No aria-busy:
// it would hold back the "Photo N of M" live region inside the dialog.
function setLoading(loading) {
  lightbox.classList.toggle("is-loading", loading);
}

// A failed photo is hidden rather than leaving the previous one on screen
// under the new photo's alt text and counter.
lightboxImg?.addEventListener("load", () => {
  lightboxImg.style.visibility = "";
  setLoading(false);
});
lightboxImg?.addEventListener("error", () => {
  lightboxImg.style.visibility = "hidden";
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
    inertedByLightbox = Array.from(document.body.children).filter(
      (el) => el !== lightbox && el.tagName !== "SCRIPT" && !el.inert
    );
    inertedByLightbox.forEach((el) => {
      el.inert = true;
    });
  } else {
    inertedByLightbox.forEach((el) => {
      el.inert = false;
    });
    inertedByLightbox = [];
  }
}

function openLightbox(index) {
  opener = galleryItems[index];
  show(index);
  // The photo from the last viewing is unrelated: show only the spinner.
  if (!lightboxImg.complete) lightboxImg.style.visibility = "hidden";
  lightbox.hidden = false;
  setBackgroundInert(true);
  document.body.style.overflow = "hidden";
  closeBtn?.focus();
}

function closeLightbox() {
  lightbox.hidden = true;
  setBackgroundInert(false);
  document.body.style.overflow = isMenuOpen() ? "hidden" : "";
  opener?.focus();
  opener = null;
}

galleryItems.forEach((item, i) => {
  item.setAttribute("role", "button");
  item.setAttribute("tabindex", "0");
  item.setAttribute("aria-haspopup", "dialog");
  // A button hides its children, so the photo's description goes in the name too.
  item.setAttribute("aria-label", `Open ${photoLabel(i).toLowerCase()}: ${photos[i].alt}`);
  item.addEventListener("click", () => openLightbox(i));
  item.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openLightbox(i);
    }
  });
});

closeBtn?.addEventListener("click", closeLightbox);
prevBtn?.addEventListener("click", () => show(current - 1));
nextBtn?.addEventListener("click", () => show(current + 1));
lightbox?.addEventListener("click", (e) => {
  if (e.target === lightbox && !justSwiped()) closeLightbox();
});

// Swipe left or right on touch screens to change photo. The listeners are
// passive and never cancel anything, so pinch-zoom and scrolling work as
// usual. Gestures with more than one finger, mostly vertical ones and those
// made while the page is pinch-zoomed in (where one finger pans) are ignored.
const SWIPE_MIN_X = 50; // px
const SWIPE_MAX_MS = 800;
let swipe = null;
let swipedAt = 0;

function justSwiped() {
  return Date.now() - swipedAt < 400;
}

function isZoomedIn() {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

lightbox?.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length !== 1 || isZoomedIn()) {
      swipe = null;
      return;
    }
    const t = e.touches[0];
    swipe = { x: t.clientX, y: t.clientY, time: Date.now() };
  },
  { passive: true }
);

lightbox?.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length > 1) swipe = null;
  },
  { passive: true }
);

lightbox?.addEventListener(
  "touchcancel",
  () => {
    swipe = null;
  },
  { passive: true }
);

lightbox?.addEventListener(
  "touchend",
  (e) => {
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
  },
  { passive: true }
);

// Keep Tab inside the dialog while it is open.
function trapFocus(e) {
  const focusable = [closeBtn, prevBtn, nextBtn].filter(Boolean);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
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

document.addEventListener("keydown", (e) => {
  if (!isLightboxOpen()) return;
  if (e.key === "Tab") trapFocus(e);
  if (e.key === "Escape") {
    e.preventDefault();
    closeLightbox();
  }
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    show(current - 1);
  }
  if (e.key === "ArrowRight") {
    e.preventDefault();
    show(current + 1);
  }
});

// ===== RA EVENTS =====
// The date, upcoming/past split, past-event cap and link rules live in events.js (see there). It is
// imported on demand, so if it fails to load only the events list shows its
// error state; the rest of this file keeps working.
async function fetchEvents() {
  const res = await fetch("assets/data/events.json");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { events } = await res.json();
  if (!Array.isArray(events)) throw new Error("Unexpected events file");
  return events;
}

function textOf(value) {
  return typeof value === "string" ? value : "";
}

function span(className, text) {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

// Shown, but left out of the accessible name.
function decoration(className, text) {
  const el = span(className, text);
  el.setAttribute("aria-hidden", "true");
  return el;
}

function eventRow(ev, today, { eventUrl, fmtDate, isPastEvent }) {
  const venue = textOf(ev.venue);
  const loc = [textOf(ev.city), textOf(ev.country)].filter(Boolean).join(", ");

  const row = document.createElement("a");
  row.className = "event-row";
  row.classList.toggle("is-past", isPastEvent(ev, today));
  row.href = eventUrl(ev.url);
  row.target = "_blank";
  row.rel = "noopener";

  row.append(
    span("event-date", fmtDate(ev.date)),
    decoration("event-sep", "/"),
    span("event-name", textOf(ev.title) || venue || "—")
  );
  if (venue) row.append(decoration("event-sep", "/"), span("event-venue", venue));
  if (loc) row.append(decoration("event-sep", "/"), span("event-location", loc));
  row.append(decoration("event-arrow", "↗"), span("visually-hidden", "(opens Resident Advisor in a new tab)"));
  return row;
}

function eventsHeading(text) {
  const heading = document.createElement("h3");
  heading.className = "events-heading";
  heading.textContent = text;
  return heading;
}

function eventsGroup(rows) {
  const group = document.createElement("ul");
  group.className = "events-group";
  // Safari drops the list role from lists without markers.
  group.setAttribute("role", "list");
  group.append(
    ...rows.map((row) => {
      const item = document.createElement("li");
      item.append(row);
      return item;
    })
  );
  return group;
}

// Shown under "Upcoming" when nothing is booked yet. It is part of the list,
// like the rows, not a list state: #events-status stays for loading, empty and error.
function noUpcomingLine() {
  const line = document.createElement("p");
  line.className = "events-none";
  const link = document.createElement("a");
  link.href = "#contact";
  link.textContent = "booking open";
  line.append("No upcoming dates — ", link);
  return line;
}

// #events-status is a live region that stays in place, so screen readers
// announce the loading, empty and error messages when its text changes.
// The Resident Advisor link right after #events-list is the way forward.
function setEventsStatus(status, message) {
  status.textContent = message;
  status.hidden = !message;
}

// Removes everything a previous render added, keeping the live region.
function clearEventList(list, status) {
  [...list.children].forEach((el) => {
    if (el !== status) el.remove();
  });
}

// When older events are left out, the RA link below the list says where they are.
function setRaLinkText(raLink, morePast) {
  if (raLink)
    raLink.textContent = morePast ? "More past events on Resident Advisor →" : "Full profile on Resident Advisor →";
}

function renderEventList({ upcoming, past, hiddenPast }, toRow, list, status, raLink) {
  clearEventList(list, status);
  setRaLinkText(raLink, hiddenPast > 0);
  if (!upcoming.length && !past.length && !hiddenPast) {
    setEventsStatus(status, "No events to show right now. See the full list on Resident Advisor below.");
    return;
  }
  setEventsStatus(status, "");
  list.append(eventsHeading("Upcoming"), upcoming.length ? eventsGroup(upcoming.map(toRow)) : noUpcomingLine());
  if (past.length) list.append(eventsHeading("Past"), eventsGroup(past.map(toRow)));
}

function renderError(list, status, raLink) {
  clearEventList(list, status);
  setRaLinkText(raLink, false);
  setEventsStatus(status, "Couldn't load events. See them on Resident Advisor below.");
}

async function initEvents() {
  const list = document.getElementById("events-list");
  const status = document.getElementById("events-status");
  const raLink = document.querySelector("#events .events-ra-link");
  if (!list || !status) {
    stopWatchingHash();
    return;
  }

  try {
    const [helpers, data] = await Promise.all([import("./events.js"), fetchEvents()]);
    // One "today" for both the split and the past style, so they always agree.
    const today = helpers.todayInEventZone();
    const split = helpers.splitEvents(helpers.validEvents(data), today);
    renderEventList(split, (ev) => eventRow(ev, today, helpers), list, status, raLink);
  } catch (err) {
    console.warn("Events failed to load:", err.message);
    renderError(list, status, raLink);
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
const navEntry = performance.getEntriesByType?.("navigation")[0];
// Safari before 15 has no navigation entry: fall back to the older API (1 reload, 2 back/forward).
const restoresScroll = navEntry
  ? ["reload", "back_forward"].includes(navEntry.type)
  : [1, 2].includes(performance.navigation?.type);
let followHash = !restoresScroll;
const stopFollowingHash = () => {
  followHash = false;
};
const followNewHash = (e) => {
  if (e.target.closest?.('a[href^="#"]')) followHash = true;
};
const userMoves = ["wheel", "touchstart", "pointerdown", "keydown", "focusin"];
userMoves.forEach((type) => window.addEventListener(type, stopFollowingHash, { capture: true, passive: true }));
// A link's click comes after its pointerdown, focusin or keydown, so it wins.
window.addEventListener("click", followNewHash, { capture: true });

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
  root.style.scrollBehavior = "auto";
  target.scrollIntoView();
  root.style.scrollBehavior = "";
}

function stopWatchingHash() {
  followHash = false;
  userMoves.forEach((type) => window.removeEventListener(type, stopFollowingHash, { capture: true }));
  window.removeEventListener("click", followNewHash, { capture: true });
}

function returnToHashTarget() {
  const target = followHash ? hashTarget() : null;
  if (!target) {
    stopWatchingHash();
    return;
  }
  jumpTo(target);
  const again = () => {
    if (followHash) jumpTo(target);
  };
  // Chromium can apply one more frame of its smooth scroll to the fragment
  // after the jump, and fonts or images still loading can shift the page a
  // few pixels. Repeat the jump on the next frame and at the load event,
  // unless the visitor has moved by then.
  requestAnimationFrame(() => {
    again();
    if (document.readyState === "complete") {
      stopWatchingHash();
    } else {
      window.addEventListener(
        "load",
        () => {
          again();
          stopWatchingHash();
        },
        { once: true }
      );
    }
  });
}

initEvents();

// ===== MIXES =====
// Details are shown as "venue · date · length"; leave a field out when it isn't known.
const MIXES = [
  {
    num: "04",
    title: "Trencadisc @ Born2B",
    venue: "Born2B",
    date: "Jun '26",
    url: "https://soundcloud.com/jochimusica/trencadisc-born2b",
    trackId: "2381227773",
    cover: "assets/images/trencadisc-born2b.webp",
  },
  {
    num: "03",
    title: "Moonrise Sessions Vol. 3",
    venue: "Macarena",
    date: "Jan '25",
    length: "1h30",
    url: "https://soundcloud.com/jochimusica/moonrise-sessions-vol-3",
    trackId: "2245589858",
    cover: "assets/images/moonrise-3.webp",
  },
  {
    num: "02",
    title: "Moonrise Sessions Vol. 2",
    length: "1h",
    url: "https://soundcloud.com/jochimusica/moonrise-sessions-vol-2",
    trackId: "2152516557",
    cover: "assets/images/moonrise-2.webp",
  },
  {
    num: "01",
    title: "Moonrise Sessions Vol. 1",
    venue: "Sin Sync @ Rouge Cocktail Club",
    url: "https://soundcloud.com/jochimusica/moonrise-sessions-vol-1",
    trackId: "2113815915",
    cover: "assets/images/moonrise-1.webp",
  },
];

function mixDetails(mix) {
  return [mix.venue, mix.date, mix.length].filter(Boolean).join(" · ");
}

function renderMixes() {
  const list = document.getElementById("mixes-list");
  if (!list) return;

  if (!MIXES.length) {
    const empty = document.createElement("p");
    empty.className = "mixes-empty";
    empty.textContent = "Mixes coming soon.";
    list.replaceChildren(empty);
    return;
  }

  list.replaceChildren(
    ...MIXES.map((m) => {
      // A <button> may only hold phrasing content, so the card is built from spans.
      const card = document.createElement("button");
      card.className = "mix-row";
      card.type = "button";
      card.dataset.mix = m.num;

      const coverWrap = span("mix-cover-wrap", "");
      if (m.cover) {
        const img = document.createElement("img");
        img.className = "mix-thumb";
        img.src = m.cover;
        img.alt = "";
        img.width = 500;
        img.height = 500;
        img.loading = "lazy";
        coverWrap.append(img);
      } else {
        coverWrap.append(span("mix-thumb-placeholder", ""));
      }
      const overlay = span("mix-cover-overlay", "");
      overlay.append(span("mix-play", "▶ Play"));
      coverWrap.append(overlay);

      // The button's name comes from its text, kept short: "Play <title>". The
      // decorative parts are hidden from it, and the details become the description.
      // (An aria-label would hide visible text from the name: axe label-content-name-mismatch.)
      overlay.setAttribute("aria-hidden", "true");
      const platform = span("mix-platform", `SoundCloud · ${m.num}`);
      platform.setAttribute("aria-hidden", "true");
      const title = span("mix-title", "");
      // The space sits outside the hidden span, where it can't be dropped from the name.
      title.append(span("visually-hidden", "Play"), " ", m.title);

      const info = span("mix-info", "");
      info.append(platform, title);
      const details = mixDetails(m);
      if (details) {
        const meta = span("mix-meta", details);
        meta.id = `mix-meta-${m.num}`;
        meta.setAttribute("aria-hidden", "true");
        card.setAttribute("aria-describedby", meta.id);
        info.append(meta);
      }

      card.append(coverWrap, info);
      card.addEventListener("click", () => openPlayer(m, card));
      return card;
    })
  );
}

// ===== FLOATING PLAYER =====
const playerBar = document.getElementById("mix-player");
const playerIframe = document.getElementById("mix-player-iframe");
const playerThumb = document.getElementById("mix-player-thumb");
const playerTitle = document.getElementById("mix-player-title");
const playerMeta = document.getElementById("mix-player-meta");
const playerClose = document.getElementById("mix-player-close");
let playerOpener = null;

// Setting iframe.src adds a history entry, so Back would step through earlier
// mixes in the player. replace() navigates the frame without one.
function loadPlayer(url) {
  playerIframe.contentWindow.location.replace(url);
}

// Coming back with Back can restore the frame's last mix, which would autoplay
// in the closed player.
loadPlayer("about:blank");

function openPlayer(mix, opener) {
  playerOpener = opener;
  playerThumb.hidden = !mix.cover;
  if (mix.cover) playerThumb.src = mix.cover;
  playerThumb.alt = "";
  playerTitle.textContent = mix.title;
  playerMeta.textContent = mixDetails(mix);
  loadPlayer(
    `https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/${mix.trackId}&color=%23664eff&auto_play=true&hide_related=true&show_comments=false&show_user=false&show_reposts=false&show_teaser=false&visual=false&show_artwork=false`
  );
  playerBar.classList.add("active");
}

playerClose?.addEventListener("click", () => {
  playerBar.classList.remove("active");
  // The closed player is visibility: hidden, so give focus back to the mix card.
  if (playerBar.contains(document.activeElement)) playerOpener?.focus();
  setTimeout(() => {
    // Skip if another mix was opened in the meantime.
    if (!playerBar.classList.contains("active")) loadPlayer("about:blank");
  }, 350);
});

renderMixes();

// Footer year: the HTML has a fallback for no-JS; keep it current otherwise.
const footerYear = document.getElementById("footer-year");
if (footerYear) footerYear.textContent = String(new Date().getFullYear());
