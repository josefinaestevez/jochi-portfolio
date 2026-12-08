// The browser scrolls to the #fragment before the events list has rendered.
// The rows then push everything below the list (Gallery, Contact) further
// down, out of view. Once the list is in, go back to the target, unless the
// visitor has since scrolled, pressed a key, tapped, clicked or moved focus.
// Following an in-page link resumes it. Reloads and history moves don't:
// there the browser restores the visitor's own position, which may not be the
// #fragment.
// Call early. Returns the function to call once the events are on the page.
export function initHashScroll() {
  const [navEntry] = performance.getEntriesByType("navigation");
  const restoresScroll = ["reload", "back_forward"].includes(navEntry?.type);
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

  return returnToHashTarget;
}
