// The top bar and the mobile menu.
export function initNav() {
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
    return navLinks.classList.contains("open");
  }

  function setMenuOpen(open) {
    navLinks.classList.toggle("open", open);
    nav.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    // The menu covers the page, so Tab must not reach what is behind it.
    document.querySelectorAll(".skip-link, main, footer, #mix-player").forEach((el) => {
      el.inert = open;
    });
    document.body.style.overflow = open ? "hidden" : "";
  }

  toggle.addEventListener("click", () => setMenuOpen(!isMenuOpen()));

  // Every link in the nav (the logo and the menu links) scrolls the page, so
  // the menu gets out of the way.
  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (isMenuOpen()) setMenuOpen(false);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !isMenuOpen()) return;
    e.preventDefault();
    setMenuOpen(false);
    toggle.focus();
  });

  // The menu only exists up to 600px (the same query as the CSS). Widening the
  // window (or rotating a phone) past that while it is open hides it but would
  // leave the page scroll-locked.
  const mobileNav = window.matchMedia("(max-width: 600px)");
  const onNavBreakpoint = () => {
    if (!mobileNav.matches && isMenuOpen()) setMenuOpen(false);
  };
  mobileNav.addEventListener("change", onNavBreakpoint);
}
