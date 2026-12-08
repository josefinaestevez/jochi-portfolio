// The gallery's photo viewer.
export function initLightbox() {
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
  lightboxImg.addEventListener("load", () => {
    lightboxImg.style.visibility = "";
    setLoading(false);
  });
  lightboxImg.addEventListener("error", () => {
    lightboxImg.style.visibility = "hidden";
    setLoading(false);
  });

  function show(index) {
    current = (index + photos.length) % photos.length;
    lightboxImg.src = photos[current].src;
    lightboxImg.alt = photos[current].alt;
    // Already decoded (cached or preloaded): no load state.
    setLoading(!lightboxImg.complete);
    counter.textContent = photoLabel(current);
    for (const offset of [-1, 1]) {
      new Image().src = photos[(current + offset + photos.length) % photos.length].src;
    }
  }

  // showModal() traps focus, closes on Escape and returns focus to the photo; the
  // CSS locks the page's scrolling while it is open.
  function openLightbox(index) {
    show(index);
    // The photo from the last viewing is unrelated: show only the spinner.
    if (!lightboxImg.complete) lightboxImg.style.visibility = "hidden";
    lightbox.showModal();
  }

  function closeLightbox() {
    lightbox.close();
  }

  galleryItems.forEach((item, i) => {
    // The description goes in the name: the label replaces the button's content.
    item.setAttribute("aria-label", `Open ${photoLabel(i).toLowerCase()}: ${photos[i].alt}`);
    item.addEventListener("click", () => openLightbox(i));
  });

  closeBtn.addEventListener("click", closeLightbox);
  prevBtn.addEventListener("click", () => show(current - 1));
  nextBtn.addEventListener("click", () => show(current + 1));
  lightbox.addEventListener("click", (e) => {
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

  lightbox.addEventListener(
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

  lightbox.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length > 1) swipe = null;
    },
    { passive: true }
  );

  lightbox.addEventListener(
    "touchcancel",
    () => {
      swipe = null;
    },
    { passive: true }
  );

  lightbox.addEventListener(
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

  lightbox.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      show(current - 1);
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      show(current + 1);
    }
  });
}
