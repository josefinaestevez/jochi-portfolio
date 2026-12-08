# Codebase audit: JOCHI portfolio (2026-12-08)

Scope: the whole project, at `d94253f`. Analysis only. Checked: all source, workflows and tests; 41 unit tests
(Node 22 locally) and 20 browser tests pass; `npm audit` in `tests/e2e/` finds nothing; UI probed in Chromium at
1280px and 375px. Not checked: Safari, Firefox, real devices, screen readers, real SoundCloud playback.

## 1. Snapshot

Static single page in plain HTML, CSS and ES modules (no build), about 360 lines of HTML, 1,470 of CSS, 690 of JS,
plus a 244-line events script run by GitHub Actions. Hosted on GitHub Pages. The engineering around the site
(tests, CI, workflow permissions, failure handling of the events data, documented decisions) is well above what a
static portfolio usually has. The weaker parts are the browser code: one large `main.js`, hand-written dialog
behaviour, and a stylesheet with repetition and very small type. One real bug turned up, in the mix player.

An interviewer would notice:

1. **Good:** the events pipeline never replaces good data with worse data, and it is unit-tested.
2. **Good:** accessibility is deliberate (focus management, live regions, reduced motion, axe in CI).
3. **Bad:** `assets/js/main.js` holds six unrelated features in one file.

## 2. Findings

| ID  | Area          | Finding                                                           | Location                          | Severity | Effort |
| --- | ------------- | ----------------------------------------------------------------- | --------------------------------- | -------- | ------ |
| F1  | Correctness   | Back button reloads old mixes in the hidden player                | `assets/js/main.js:592-611`       | High     | S      |
| F2  | Accessibility | Tab leaves the open mobile menu for content hidden behind it      | `assets/js/main.js:19-43`         | Med      | S      |
| F3  | UI            | Text of 9–10px, and a hero label that is hard to read             | `assets/css/style.css`            | Med      | S      |
| F4  | Accessibility | Every photo is described as "JOCHI"                               | `index.html:66-258`               | Med      | S      |
| F5  | Accessibility | Event rows are not a list and read their decorations aloud        | `assets/js/main.js:291-311`       | Low      | S      |
| F6  | UI            | Two focus styles: brand ring on some controls, browser default    | `assets/css/style.css:1033-1039`  | Low      | S      |
| F7  | Architecture  | Lightbox re-implements what `<dialog>` and `<button>` provide     | `assets/js/main.js:110-266`       | Med      | M      |
| F8  | Architecture  | `main.js` mixes six features                                      | `assets/js/main.js`               | Med      | M      |
| F9  | Readability   | Unused data, unreachable branches, uneven legacy fallbacks        | `assets/js/main.js`               | Low      | S      |
| F10 | Readability   | CSS: dead and duplicated rules, misleading class, literal colours | `assets/css/style.css`            | Low      | M      |
| F11 | Robustness    | Without JavaScript: no mixes, endless "Loading…", no mobile nav   | `index.html:145-158`              | Low      | M      |
| F12 | DX            | Docs and comments describe things that no longer exist            | `CLAUDE.md`, `deploy.yml`         | Low      | S      |
| F13 | Security      | No Content Security Policy                                        | `index.html`, `404.html`          | Low      | S      |
| F14 | Security      | The ruleset-bypassing token is a repo-wide secret                 | `.github/workflows/events.yml`    | Low      | S      |
| F15 | Testing       | Browser tests run in Chromium only                                | `tests/e2e/playwright.config.mjs` | Low      | M      |
| F16 | Performance   | The About photo has no `srcset`                                   | `index.html:117`                  | Low      | S      |

## 3. Details

### F1. Back button reloads old mixes in the hidden player

**Status.** Fixed in [#77](https://github.com/josefinaestevez/jochi-portfolio/pull/77), including a restored mix
autoplaying when coming back to the page. The text below describes the code before the fix.

**Problem.** Changing `iframe.src` adds an entry to the tab's history. Measured: `history.length` grows with each
mix after the first and once more on close. After playing three mixes and closing the player, Back does not leave
the page: it loads the previous mix into the hidden player.

**Why it matters.** Back looks broken, and the hidden URL has `auto_play=true`, so audio can start with no visible
controls (autoplay with the real widget not verified).

**Fix.** Navigate the frame without adding history, and add an e2e assertion on `history.length`.

```js
// before
playerIframe.src = url;
// after (also for closing, with "about:blank")
playerIframe.contentWindow.location.replace(url);
```

### F2. Tab leaves the open mobile menu for content hidden behind it

**Problem.** The menu covers the page below the nav, but `<main>` and the footer stay focusable. Tabbing past
"Contact" moves focus to mix cards the visitor cannot see.

**Why it matters.** WCAG 2.2 2.4.11 (focus not obscured). The lightbox already handles this with `inert`.

**Fix.** Reuse that: make everything but `#nav` inert while the menu is open.

```js
function setMenuOpen(open) {
  // ...
  document.querySelectorAll("main, footer, #mix-player").forEach((el) => (el.inert = open));
}
```

The lightbox and the menu must not undo each other's `inert`; one small helper for both avoids that.

### F3. Text of 9–10px, and a hero label that is hard to read

**Problem.** Labels, venues, mix details, credits and the footer are set at `0.54rem`–`0.62rem` (8.6–9.9px), with
wide letter spacing. `.hero-label` is a pale purple at `opacity: 0.8` over a bright brick wall; at 1280px it is
barely legible.

**Why it matters.** It is the first line that says who this is, and promoters mostly read on phones.

**Fix.** A small type scale with a floor around 11–12px, and a stronger scrim or no opacity on the hero label.

```css
:root {
  --text-xs: 0.7rem;
  --text-sm: 0.8rem;
}
```

Visual change: compare screenshots before merging.

### F4. Every photo is described as "JOCHI"

**Problem.** The hero, the About photo and all six gallery photos have `alt="JOCHI"`; the lightbox repeats it.

**Why it matters.** A screen reader user hears the same word eight times and learns nothing.

**Fix.** Describe each photo ("JOCHI mixing at a booth under purple light"). Use `alt=""` for the hero photo if the
heading is enough.

### F5. Event rows are not a list and read their decorations aloud

**Problem.** Rows are bare `<a>` siblings, and the `/` separators and `↗` are part of each link's name. Nothing
says the link opens a new tab.

**Fix.** Render a `<ul>` per section, mark `.event-sep` and `.event-arrow` `aria-hidden="true"`, and add hidden
text "(opens Resident Advisor in a new tab)". Selectors in `smoke.spec.mjs` and CSS (`~`, borders) need a check.

### F6. Two focus styles

**Problem.** Gallery, lightbox and mix cards use a brand outline; nav links, buttons, event rows and social links
get the browser's blue ring. There is also no skip link past the nav.

**Fix.** One global rule, and drop the per-component copies where they match.

```css
:focus-visible {
  outline: 2px solid var(--purple-pale);
  outline-offset: 2px;
}
```

### F7. Lightbox re-implements what `<dialog>` and `<button>` provide

**Problem.** About 60 lines manage `inert`, a focus trap, Escape and focus return by hand, and JavaScript turns
gallery `<div>`s into buttons with `role`, `tabindex` and a keydown handler (`main.js:149-161`).

**Why it matters.** "Why not `<dialog>`?" is a likely interview question.

**Fix.** `<dialog>` with `showModal()` gives the modal behaviour, Escape and focus return; `<button>` in the HTML
gives keyboard activation.

```html
<button type="button" class="gallery-item" aria-haspopup="dialog" aria-label="Open photo 1 of 6">…</button>
<dialog id="lightbox" aria-label="Photo viewer">…</dialog>
```

Behaviour change: native dialogs let Tab reach the browser's own toolbar, so the Tab-cycle test changes.

### F8. `main.js` mixes six features

**Problem.** Nav, lightbox and swipe, events rendering, hash scrolling, mixes data and the player share one
617-line module with shared top-level state. `setMenuOpen` and `closeLightbox` call into each other's state.

**Fix.** One module per feature (`nav.js`, `lightbox.js`, `events-view.js`, `hash-scroll.js`, `mixes.js`), each
exporting an `init`.

**Constraint.** `CLAUDE.md` records that extra high-priority module requests cost mobile LCP. Static imports must be
measured with Lighthouse before merging.

### F9. Unused data, unreachable branches, uneven legacy fallbacks

- `MIXES[].url` is never read (`main.js:482-509`): the player uses `trackId`.
- The "Mixes coming soon" and placeholder-cover branches cannot run with the hard-coded list (`:522-528`, `:548-550`).
- Fallbacks for Safari <14 and <15 (`:52-54`, `:401-405`) sit beside `inert` and `:has()`, which need Safari 15.4+.
- Elements that are always in the HTML are guarded in some places (`toggle?.`, `lightbox?.`) and not in others.

**Fix.** Delete them (and their CSS), and pick one rule for static elements.

### F10. CSS cleanup

- `.hero-title` sets font properties and a mobile font size, but only contains an image.
- `.mix-row:focus-visible .mix-cover-overlay` is declared twice; hover and focus rules are written out separately.
- `.events-ra-link` also styles the SoundCloud link (`index.html:146`): it is a generic text link.
- `rgba(244, 242, 236, …)` appears with several alphas instead of tokens; the mono label style is repeated many times.

**Fix.** Remove the dead rules, add a `.mono-label` and a `.text-link` class, and tokens for the repeated colours.

### F11. Without JavaScript

**Problem.** The mixes section is empty, Events says "Loading events…" for good, and on phones the menu links
cannot be opened.

**Fix.** A `<noscript>` line with the SoundCloud and RA links, hiding the loading text; show the nav links unless a
`js` class is set.

### F12. Docs and comments describe things that no longer exist

- `deploy.yml` says the Events workflow "calls this" and `CLAUDE.md` says it deploys "when called by the Events
  workflow": there is no `workflow_call`; the token push triggers it.
- `CLAUDE.md` says the browser tests need "Node.js 22.12+, which `.nvmrc`'s latest 22 satisfies"; `.nvmrc` is 26
  and `package.json` requires 26.

### F13. No Content Security Policy

**Problem.** Pages cannot send headers, but a `<meta>` policy works. There is no injection path today (DOM APIs
only), so this is defence in depth.

```html
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; img-src 'self' data:; frame-src https://w.soundcloud.com; object-src 'none'; base-uri 'self'; form-action 'none'"
/>
```

### F14. The ruleset-bypassing token is a repo-wide secret

**Problem.** `EVENTS_PUSH_TOKEN` acts as repo admin on contents, and any workflow run from any branch of this repo
can read it. Only the owner can push today.

**Fix.** Move the secret into an `events` environment limited to `main` and set `environment: events` on the job.
Needs a one-time `gh secret set --env events` by the owner.

### F15. Browser tests run in Chromium only

**Problem.** The code has Safari-specific paths and the audience is largely on iPhones, yet WebKit is never run.

**Fix.** Add `webkit` and `firefox` projects in CI (the swipe test already skips non-Chromium). Firefox also needs
per-browser handling: Playwright has no `isMobile` there, and the console fixture ignores a Chromium-only error.

### F16. The About photo has no `srcset`

**Problem.** It loads the 900px `8.webp` (136 KB), while `8-480.webp` and `8-640.webp` exist and the gallery uses them.

**Fix.** Add `srcset` and `sizes` matching the About column.

## 4. Quick wins

F1 (fixed), F12, F16, F2, F4, F13.

## 5. Security summary

| Point                          | Status | Note                                                                                                     |
| ------------------------------ | ------ | -------------------------------------------------------------------------------------------------------- |
| Secrets & config               | 🟡     | None found in code or history; secret scanning and push protection on; token scope: F14. No `.env` used. |
| Dependencies                   | 🟢     | No runtime dependencies; `npm audit` clean; actions pinned to SHAs, least-privilege `permissions`.       |
| Authentication & authorization | ➖     | No accounts, server or API.                                                                              |
| Untrusted input                | 🟢     | RA data sanitized in CI, rendered with `textContent`, links limited to `https://ra.co`.                  |
| Browser hardening              | 🟡     | `rel="noopener"` everywhere; no CSP (F13). Headers, CORS and cookies are not controllable or not used.   |
| Errors & data exposure         | 🟢     | Generic user messages; no analytics or cookies. Rate limits do not apply.                                |

**Scalability.** Little applies. Past events are capped at 6 shown and 20 fetched. Adding a mix means editing JS
and revisiting the fixed 4-column grid (`style.css:683-689`); adding a photo means copying 15 lines of HTML. Both
are fine at this size.

## 6. Strengths

- Events data: validated, deduplicated, never overwritten with worse data, failures surfaced in Actions.
- Defence in depth on links: checked both in the CI script and in the browser.
- Pure helpers separated from the DOM and tested across time zones; the upcoming/past rule is well reasoned.
- Browser tests that fail on console errors and stub third parties, served like Pages including the 404.
- Lighthouse thresholds in CI, with performance decisions written down with measurements.
- Pinned actions, `persist-credentials: false`, and a token only given to the step that pushes.

## 7. Proposed plan

| Batch | Findings | Commit                                                        |
| ----- | -------- | ------------------------------------------------------------- |
| 1     | F1       | `fix: keep the mix player out of the browser history`         |
| 2     | F12, F16 | `chore: correct stale docs and add srcset to the About photo` |
| 3     | F2, F6   | `fix: keep focus visible in the menu and across the site`     |
| 4     | F4, F5   | `fix: describe the photos and the event links`                |
| 5     | F3       | `fix: raise the smallest text sizes`                          |
| 6     | F13, F14 | `chore: add a CSP and scope the events token`                 |
| 7     | F7       | `refactor: use dialog and buttons for the gallery`            |
| 8     | F9, F8   | `refactor: split main.js by feature`                          |
| 9     | F10      | `refactor: clean up the stylesheet`                           |
| 10    | F11      | `fix: degrade cleanly without JavaScript`                     |
| 11    | F15      | `test: run the browser tests in WebKit and Firefox`           |
