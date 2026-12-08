// The mix cards and player live here; each other feature has its own module.
// Those are imported on demand: static imports are fetched at high priority,
// which can compete with the hero images and delay the largest paint. The mixes
// stay in this file because the cards must be on the page before the browser
// scrolls to a #fragment.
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
function span(className, text) {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

// Details are shown as "venue · date · length"; leave a field out when it isn't known.
const MIXES = [
  {
    num: "04",
    title: "Trencadisc @ Born2B",
    venue: "Born2B",
    date: "Jun '26",
    trackId: "2381227773",
    cover: "assets/images/trencadisc-born2b.webp",
  },
  {
    num: "03",
    title: "Moonrise Sessions Vol. 3",
    venue: "Macarena",
    date: "Jan '25",
    length: "1h30",
    trackId: "2245589858",
    cover: "assets/images/moonrise-3.webp",
  },
  {
    num: "02",
    title: "Moonrise Sessions Vol. 2",
    length: "1h",
    trackId: "2152516557",
    cover: "assets/images/moonrise-2.webp",
  },
  {
    num: "01",
    title: "Moonrise Sessions Vol. 1",
    venue: "Sin Sync @ Rouge Cocktail Club",
    trackId: "2113815915",
    cover: "assets/images/moonrise-1.webp",
  },
];

function mixDetails(mix) {
  return [mix.venue, mix.date, mix.length].filter(Boolean).join(" · ");
}

function renderMixes() {
  const list = document.getElementById("mixes-list");
  list.replaceChildren(
    ...MIXES.map((m) => {
      // A <button> may only hold phrasing content, so the card is built from spans.
      const card = document.createElement("button");
      card.className = "mix-row";
      card.type = "button";
      card.dataset.mix = m.num;

      const coverWrap = span("mix-cover-wrap", "");
      const img = document.createElement("img");
      img.className = "mix-thumb";
      img.src = m.cover;
      img.alt = "";
      img.width = 500;
      img.height = 500;
      img.loading = "lazy";
      coverWrap.append(img);
      const overlay = span("mix-cover-overlay", "");
      overlay.append(span("mix-play mono-label", "▶ Play"));
      coverWrap.append(overlay);

      // The button's name comes from its text, kept short: "Play <title>". The
      // decorative parts are hidden from it, and the details become the description.
      // (An aria-label would hide visible text from the name: axe label-content-name-mismatch.)
      overlay.setAttribute("aria-hidden", "true");
      const platform = span("mix-platform mono-label", `SoundCloud · ${m.num}`);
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
  playerMeta.textContent = mixDetails(mix);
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

renderMixes();

// Footer year: the HTML has a fallback for no-JS; keep it current otherwise.
const footerYear = document.getElementById("footer-year");
if (footerYear) footerYear.textContent = String(new Date().getFullYear());
