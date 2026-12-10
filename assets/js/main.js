// The mix player lives here; each other feature has its own module.
// Those are imported on demand: static imports are fetched at high priority,
// which can compete with the hero images and delay the largest paint.
const load = (module, init) => module.then(init).catch((err) => console.error(err));

// First, so it sees the visitor's moves while the events load.
const hashScroll = load(import("./hash-scroll.js"), (m) => m.initHashScroll());
load(import("./nav.js"), (m) => m.initNav());
load(import("./lightbox.js"), (m) => m.initLightbox());
import("./events-view.js").then(
  async (m) => {
    await m.initEvents();
    (await hashScroll)?.();
  },
  // events-view.js shows its own errors; this is for when it never arrives.
  (err) => {
    console.warn("Events failed to load:", err.message);
    document.getElementById("events-status").textContent = "Couldn't load events. See them on Resident Advisor below.";
  }
);

// ===== MIXES AND PLAYER =====
// The mix cards are in index.html, so crawlers see them without JavaScript.
// Each one names its SoundCloud track in data-track-id and is disabled until here.
function mixFromCard(card) {
  return {
    title: card.querySelector(".mix-title-text").textContent.trim(),
    details: card.querySelector(".mix-meta")?.textContent.trim() ?? "",
    cover: card.querySelector(".mix-thumb").getAttribute("src"),
    trackId: card.dataset.trackId,
  };
}

function initMixes() {
  for (const card of document.querySelectorAll("#mixes-list .mix-row")) {
    card.addEventListener("click", () => openPlayer(mixFromCard(card), card));
    card.disabled = false;
  }
}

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

function openPlayer(mix, opener) {
  playerOpener = opener;
  playerThumb.src = mix.cover;
  playerThumb.alt = "";
  playerTitle.textContent = mix.title;
  playerMeta.textContent = mix.details;
  loadPlayer(
    `https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/${mix.trackId}&color=%23664eff&auto_play=true&hide_related=true&show_comments=false&show_user=false&show_reposts=false&show_teaser=false&visual=false&show_artwork=false`
  );
  playerBar.classList.add("active");
}

// Coming back with Back can restore the frame's last mix, which would autoplay
// in the closed player.
loadPlayer("about:blank");

playerClose.addEventListener("click", () => {
  playerBar.classList.remove("active");
  // The closed player is visibility: hidden, so give focus back to the mix card.
  if (playerBar.contains(document.activeElement)) playerOpener?.focus();
  setTimeout(() => {
    // Skip if another mix was opened in the meantime.
    if (!playerBar.classList.contains("active")) loadPlayer("about:blank");
  }, 350);
});

initMixes();

// Footer year: the HTML has a fallback for no-JS; keep it current otherwise.
const footerYear = document.getElementById("footer-year");
if (footerYear) footerYear.textContent = String(new Date().getFullYear());
