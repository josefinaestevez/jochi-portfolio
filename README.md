# JOCHI — DJ & Producer

Portfolio and booking site for JOCHI, a DJ and producer based in Barcelona.
Promoters can listen to mixes, see past and upcoming dates, browse photos,
download press material and get in touch.

## Demo

**Live:** https://josefinaestevez.github.io/jochi-portfolio/

## Stack

- Plain HTML, CSS and JavaScript (ES modules): no framework, no build step
- Self-hosted WOFF2 fonts (Instrument Serif, Manrope, Space Mono)
- SoundCloud embeds for mixes
- Data: one static JSON file of Resident Advisor events, refreshed by a
  scheduled GitHub Actions workflow
- Hosted on [GitHub Pages](https://pages.github.com/), deployed by a GitHub
  Actions workflow

## Getting started

The site needs only a static file server: nothing to install or build, and no
environment variables. The tests need Node.js (version in `.nvmrc`).

Any static file server works, for example:

```sh
python3 -m http.server
```

then open http://localhost:8000. To see `404.html` styled, serve the
parent directory instead and open
http://localhost:8000/jochi-portfolio/404.html (its base is
`/jochi-portfolio/`, so the checkout folder must have that name). Or run
`node tests/e2e/server.mjs`, which serves the site under `/jochi-portfolio/`
like Pages, 404 page included, at http://127.0.0.1:8828/jochi-portfolio/. Opening `index.html` straight from disk
(`file://`) doesn't work: `main.js` is an ES module and the events are fetched.
The events come from
the committed JSON file. To refresh `assets/data/events.json` locally, run
`node .github/scripts/ra-events.mjs` (Node.js 18 or later).

## Scripts and checks

CI (`.github/workflows/ci.yml`) runs on every pull request and on pushes to
`main`. It checks formatting with [Prettier](https://prettier.io/) (`npx prettier@3.10.2 --check .`, config in `.prettierrc`), runs the unit tests in `tests/`, validates `index.html` and `404.html` with [html-validate](https://html-validate.org/)
(rules in `.htmlvalidate.json`) and checks internal links, `#anchors` and asset
paths offline with [lychee](https://lychee.cli.rs/). The site has no root
`package.json`, so there are no `lint`, `typecheck` or `build` scripts. To run
the same checks locally:

```sh
npx prettier@3.10.2 --check .
node --test 'tests/*.test.mjs'
npx html-validate@11.25.0 index.html 404.html
lychee --offline --include-fragments index.html assets/css/style.css
lychee --offline --include-fragments --root-dir "$PWD/.." 404.html
scripts/check-assets.sh
```

The second lychee run checks `404.html`, whose links start at its
`<base href="/jochi-portfolio/">`; it needs the checkout folder to be named
`jochi-portfolio` (as it is in CI).

The unit tests use only Node's built-in test runner (`node:test`, the Node.js version in `.nvmrc`;
no `package.json`, nothing to install):

- `tests/ra-events.test.mjs` runs `.github/scripts/ra-events.mjs` with a fake
  `fetch` and writes to a temp dir: which fields and URLs are kept, invalid
  events dropped, duplicates and order, and that failures, timeouts, empty or
  partial responses keep the existing file, with RA's error text escaped.
- `tests/events.test.mjs` covers `assets/js/events.js`, the pure helpers the
  page uses: the upcoming/past split in several time zones, date formatting,
  ordering, the cap on past events, and the `ra.co`-only links.

`tests/` is not part of the deployed site.

External links are not checked on pull requests. `links.yml` checks the links
in the Markdown files every Monday, so another site being down never blocks a
change. Dependabot opens monthly PRs for the GitHub Actions and the test
dependencies. Version updates wait until a release is 7 days old; security
updates don't.

### Browser smoke tests

`tests/e2e/` holds a [Playwright](https://playwright.dev/) smoke suite
(`smoke.spec.mjs`), run in CI by the "Browser smoke tests" job in `ci.yml`
with Chromium. It is the only part of the repo with a `package.json` (pinned
`@playwright/test` and `@axe-core/playwright`, with a lockfile); the site
itself still has no build step or dependencies. Playwright starts
`tests/e2e/server.mjs`, a small Node server (no dependencies) that serves the
site like Pages does: under `/jochi-portfolio/`, only the published files
(`index.html`, `404.html`, `google61820f80819df595.html`, `assets/`), and `404.html` with status 404 for any
other path.

Every test runs at a fixed date (15 June 2026) with a stubbed
`events.json`, so it doesn't depend on today or on the committed data.
The SoundCloud player is stubbed and any other
third-party request is blocked. A test fails if the page logs a console
error (warnings are not checked), throws, or gets an error response for one
of its own files. The only console errors ignored are those logged from the
stubbed third-party hosts (`THIRD_PARTY_HOSTS` in the spec) and Chromium's
"Failed to load resource" for a page the test opens as a 404 on purpose. The tests cover:

- the home page loading every file, including lazy images and the press ZIP;
- events under "Upcoming" and "Past" (order, the past cap, `ra.co`-only
  links, titles visible at 375 and 1280px), the "booking open" line and the
  error state;
- long event names shown in full, and a failed events module saying so;
- the open player not covering the phone menu;
- deep links to `#contact` and `#gallery` landing on the target when the
  events arrive after the browser has scrolled;
- the lightbox: keyboard open, arrow keys, modal focus, Escape, focus return,
  and swipes at phone size;
- the mobile menu: the page behind it is inert, and Escape, a link, and
  widening the window close it;
- the skip link being the first Tab stop and moving focus past the nav;
- a mix card opening the player, the footer staying visible above it, and
  focus returning to the card on close (375 and 1280px);
- the mix cards, with their names and details, being in the HTML without
  JavaScript, and disabled there (issue #99);
- playing mixes adding no browser history, so Back leaves the page;
- coming back to the page not reloading the last mix;
- no horizontal overflow at 375, 768 and 1280px;
- the 404 page at a nested unknown path, styled, with a working home link;
- no [axe](https://github.com/dequelabs/axe-core) violations on the home
  and 404 pages at 375 and 1280px.

To run them locally (Node.js 26, from `.nvmrc`):

```sh
cd tests/e2e
npm ci
npx playwright install chromium
npx playwright test             # starts server.mjs on port 8828
npx playwright show-report      # after a failure: HTML report with traces
```

`E2E_PORT=9000 npx playwright test` uses another port. `npm run serve` (or
`node tests/e2e/server.mjs` from the repo root) starts the same server on
its own, to browse the site and its 404 page at
http://127.0.0.1:8828/jochi-portfolio/. In CI, the HTML report and the traces
of failed tests are uploaded as the `playwright-report` artifact.

### Lighthouse CI

`.github/workflows/lighthouse.yml` runs [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci)
on every pull request and push to `main`. It serves the repo as static files
(not the deployed site) and fails if the median of five runs scores below:

| Category       | Minimum |
| -------------- | ------- |
| Performance    | 85      |
| Accessibility  | 95      |
| Best practices | 95      |
| SEO            | 95      |

Thresholds live in `lighthouserc.json`. Events come from
the committed `assets/data/events.json`. The HTML reports are uploaded as the
`lighthouse-reports` artifact of the run.

To run it locally (needs Chrome):

```sh
npx @lhci/cli@0.16.1 autorun
```

Reports are written to `.lighthouseci/` (git-ignored).

## Project structure

```
index.html                      Single page
404.html                        Not-found page (served by Pages for unknown paths)
google61820f80819df595.html     Google Search Console ownership file (keep byte for byte)
assets/css/style.css            Styles
assets/js/main.js               Mixes and player; loads the modules below on demand (ES module)
assets/js/nav.js                Top bar and mobile menu
assets/js/lightbox.js           Gallery photo viewer
assets/js/events-view.js        Renders the events list
assets/js/hash-scroll.js        Keeps #section links on target while events load
assets/js/events.js             Event helpers: upcoming/past split, past cap, dates, links
assets/data/events.json         RA events (written by the Events workflow)
assets/images/                  Photos, logo, mix covers
assets/fonts/                   Self-hosted fonts (WOFF2) and their license (OFL.txt)
assets/press/                   Downloadable press photos
.github/workflows/deploy.yml    GitHub Pages deploy
.github/workflows/events.yml    Daily events update
.github/workflows/ci.yml        Checks and browser tests
.github/workflows/lighthouse.yml  Lighthouse CI
.github/scripts/ra-events.mjs   Fetches and sanitizes the RA events
scripts/check-assets.sh         CI check that assets/ paths (index.html, 404.html, JS) and JS imports exist
tests/                          Unit tests (node --test), not deployed
tests/e2e/                      Browser smoke tests (Playwright) and their static server, not deployed
lighthouserc.json               Lighthouse CI settings and minimum scores
```

## Technical decisions

- **No framework, no build step.** It is one page, and the files are served as
  written, so any static host works. Trade-off: nothing is minified or
  templated.
- **Events are a committed JSON file.** Resident Advisor has no public API, so
  a scheduled workflow queries it and commits the result; if RA breaks, the
  site keeps the last good list. Trade-off: data can be a day old, and pushing
  to the protected `main` needs a personal token that expires.
- **Feature modules load on demand.** Static imports are fetched at high
  priority and can compete with the hero image. The mix cards are plain HTML,
  so search engines and link previews see them without JavaScript, and
  `main.js` only opens the player. Trade-off: the menu and gallery wait for one
  more request.
- **Browser features over custom code.** The lightbox is a `<dialog>`, the page
  behind the menu is `inert`, and the layout reacts to the open player with
  `:has()`. Trade-off: it needs a recent browser (Safari 15.4 or later).
- **No analytics or cookies.** Adding them would need a consent step first.
  Trade-off: there is no traffic data.

## Events

The site is fully static: no server code, no serverless functions. The part
that changes over time, the events list (from Resident Advisor), is a JSON
file in `assets/data/` that a scheduled GitHub Actions workflow refreshes and
commits. The browser only ever reads that file, through a relative path, so
the site works the same at a domain root or under a subpath like `/jochi-portfolio/`.

The workflow runs daily at 04:41 UTC and can also be run by hand (see
[Manual updates](#manual-updates)).
It runs one at a time (its own concurrency group) and pushes straight to
`main` with the `EVENTS_PUSH_TOKEN` secret, without rebasing or forcing. If
`main` moved between checkout and push (for example, a merged PR), the push
is rejected; the workflow then commits the new file again on top of the new
head of `main` and retries, up to three times.

`main` has a ruleset that requires PRs and passing checks. The workflow
bypasses it with a fine-grained personal access token (repository
`jochi-portfolio` only, permission **Contents: Read and write**) saved as the
secret `EVENTS_PUSH_TOKEN` of the `events` environment, which only `main` can
use; the repo admin role is allowed to bypass the
ruleset. GitHub does not let `GITHUB_TOKEN` bypass rulesets on a personal
repo. **The token expires (at most a year):** when it does, the workflow fails
and the events stop updating until you create a new token and run
`gh secret set EVENTS_PUSH_TOKEN --env events` (the run fails early with a message when the
secret is missing). The token is only handed to the push step, not stored in
the checkout while the fetch script runs.

Because the push uses your token, the commits show up in the audit log as
pushes by the repo owner, and each one starts CI, Lighthouse and a deploy. If
that deploy fails, it shows under **Deploy to GitHub Pages**, not under
**Events**.

### Fetching

`.github/workflows/events.yml` runs `.github/scripts/ra-events.mjs` (Node,
no dependencies). RA has no public API, so the script queries the same
GraphQL endpoint the ra.co website uses, with a fixed query for the artist's
upcoming and past events (20 of each). It keeps only what the list needs
(id, date, title, venue, city, country, and the ra.co event URL, `https:`
only), drops duplicates, sorts by date, and writes
`{ "events": [...] }`. The file is committed only when it changed.

This endpoint is **undocumented and unofficial**: it can change or break
without notice. The file is never overwritten with worse data:

- The request fails, or the response is missing the event lists: the run
  **fails** (GitHub emails a failure notice) and the file is kept.
- RA sends events but none has the expected fields (its format probably
  changed): the run fails and the file is kept.
- RA returns no events at all: the run warns and the file is kept.
- RA returns GraphQL errors alongside at least one list (partial data, e.g.
  one event it can't resolve): if there are at least as many usable events
  as in the current file, they are written and the run warns; otherwise the
  run fails and the file is kept.

The browser decides which events are upcoming and which are past from the
current date, so the split stays right even though the file can be up to a
day old. An event stays under "Upcoming" until its day has ended everywhere
(UTC-12), so last night's gig moves to "Past" at 12:00 UTC the next day. The
list has an "Upcoming" sub-heading, and a "Past" one when there are past
events; with nothing upcoming it says "No upcoming dates — booking open",
linking to `#contact`.
Only the six most recent past events are shown; when older ones are left out,
the Resident Advisor link below the list reads "More past events on Resident
Advisor". While the file loads, and if it is empty or can't be loaded, a
message in the `#events-status` live region (announced by screen readers)
points to the RA profile link right below the list.

## Deploy

`.github/workflows/deploy.yml` publishes the site to GitHub Pages with the
official actions (`configure-pages`, `upload-pages-artifact`,
`deploy-pages`). It copies only the site files (`index.html`, `404.html`,
`google61820f80819df595.html` and `assets/`) into the artifact, so the workflows, docs, scripts and config in the repo are
not published. `google61820f80819df595.html` is Google's ownership file for the Search Console property
`https://josefinaestevez.github.io/jochi-portfolio/`: keep it byte for byte (it is in `.prettierignore`), or the
property loses its verification.

It runs:

- on every push to `main` (merging a PR deploys it);
- when the Events workflow committed new data (its commits are pushed with a
  personal token, so they trigger the push event like any other commit);
- by hand from **Actions > Deploy to GitHub Pages > Run workflow**.

Before the first deploy, **Settings > Pages > Build and deployment > Source**
must be set to **GitHub Actions** (a one-time step; until then deploys fail
in `configure-pages`).

It always publishes the head of `main`, and only deploys from `main`. On pull
requests it only builds the artifact, as a check. Deploys run one at a time
(checkout, build and deploy are a single job in the `pages` concurrency
group), so an older version can't be published over a newer one.

If the deploy after an events update fails, the next runs won't retry it,
because the data is already committed and doesn't change again. Run
**Deploy to GitHub Pages** by hand after fixing the cause.

GitHub Pages serves every file with `Cache-Control: max-age=600`, so a
change can take up to 10 minutes to show for returning visitors. There are
no custom headers or redirects (Pages doesn't support them). No `.nojekyll`
file is needed: Jekyll only runs when Pages builds from a branch, not when a
workflow uploads the files.

The Open Graph and Twitter images, `og:url`, the canonical link and the JSON-LD
structured data in `index.html` have to be absolute URLs; change them if the site moves to a custom domain
(`events-view.js` adds the upcoming events as `MusicEvent` data, with the artist `@id` built from the canonical link). The preview
image is `assets/images/og-image.png` (1200×630, the wordmark from the brand
kit on black). Everything else uses
relative paths, except that `404.html` sets `<base href="/jochi-portfolio/">`:
Pages serves it for any unknown path at any depth (`/jochi-portfolio/a/b/c`),
where relative paths would break. Change the base too if the site moves.

## Manual updates

To refresh the events now instead of waiting for the schedule, open
**Actions**, pick **Events**, and click
**Run workflow** with the branch set to `main` (runs started from other
branches do nothing). The site is redeployed if the data changed.
To redeploy without new data, run **Deploy to GitHub Pages** the same way.

In a public repository, GitHub **disables scheduled workflows after 60 days
without activity** in the repo, and emails a warning first. The Events
workflow only commits when the events change, which can be weeks apart, so
it may get disabled during quiet periods. If it shows as disabled in the
Actions tab, open it and click **Enable workflow**.

## Images

Photos are WebP files in `assets/images/`. The browser picks a size from
`srcset`/`sizes`, so phones don't download desktop-sized files:

- **Hero:** `hero-960`, `hero-1280`, `hero-1600`, `hero-1920` and
  `hero-2400.webp`. `sizes` is `max(100vw, 66svh, 424px)`, the width the photo
  is drawn at (it covers the full-height hero, aspect ratio 1280×1933).
- **About:** reuses the gallery's `8` files. The photo is cropped from 3:4 to
  2:3, so `sizes` is 1.125 times the width of its box.
- **Gallery:** each photo has a thumbnail (`NAME.webp`, 795 to 1060 px wide),
  two smaller copies (`NAME-480.webp`, `NAME-640.webp`) and a large version for
  the lightbox (`NAME-full.webp`, read from `data-full`). `sizes` matches the
  grid: half the viewport up to 960px wide, a third above.

The copies are made with `cwebp` (`brew install webp` or `apt install webp`).
The gallery copies come from `NAME-full.webp`; the output is deterministic, so
running this again rewrites the existing copies with the same bytes. From the
repo root:

```sh
(
  cd assets/images || exit 1
  for f in *-full.webp; do
    [ -f "$f" ] || continue
    n=${f%-full.webp}
    for w in 480 640; do cwebp -q 82 -m 6 -resize "$w" 0 "$f" -o "$n-$w.webp"; done
  done
)
```

To add a gallery photo, start from the original (JPEG or PNG) and make the
large and thumbnail versions, then run the loop above:

```sh
cwebp -q 82 -m 6 -resize 0 2000 original.jpg -o assets/images/NAME-full.webp
cwebp -q 85 -m 6 -resize 0 1200 original.jpg -o assets/images/NAME.webp
```

Then copy the markup of another gallery item: `srcset` with the `-480` and
`-640` files plus `NAME.webp` at its real width (for example `800w`),
`width`/`height` set to the size of `NAME.webp`, and `data-full`.
`scripts/check-assets.sh` fails if a file named in `src`, `srcset` or
`data-full` is missing.

To change the hero photo, make every size from the original, not from another
WebP (re-encoding a WebP adds compression artifacts each time):

```sh
for w in 960 1280 1600 1920 2400; do
  cwebp -q 82 -m 6 -resize "$w" 0 original.jpg -o "assets/images/hero-$w.webp"
done
```

If its aspect ratio is not 1280×1933, update the `width`/`height` of the hero
`<img>` and the `66svh` and `424px` in its `sizes` (hero height times the
photo's width/height ratio, with a 640px minimum height).

## Accessibility notes

- Gallery photos are buttons that open a native modal `<dialog>`. Inside it,
  the arrow keys change photo, Escape closes it, the page behind it can't
  take focus (Tab can still reach the browser's toolbar), and focus returns
  to the photo that opened it. On touch screens
  a horizontal swipe changes photo too (ignored while pinch-zoomed in or
  with two fingers). While a full-size photo loads, the previous one is
  dimmed and a spinner shows (a still ring with reduced motion); when the
  lightbox opens, or if a photo fails to load, the previous photo is hidden
  instead. The dialog doesn't get `aria-busy`, so the "Photo N of M"
  announcement isn't held back.
- Mix cards are buttons named "Play <title>", with the details (venue ·
  date · length) as their description. "▶ Play" and the focus ring show on
  keyboard focus as well as hover. If focus is in the player when it closes
  (for example, its close button was used with the keyboard), it goes back
  to the card that opened it.
- The mobile menu closes with Escape (focus returns to the menu button),
  when a link or the logo is used, and when the window gets wider than the
  mobile breakpoint. While it is open, the page behind it is `inert`.
- A "Skip to content" link is the first Tab stop, and every control shows
  the same purple focus ring.
- Every photo has its own description (the hero background has none). Event
  links are grouped in lists, skip the decorative separators and say they
  open Resident Advisor in a new tab.
- A shared link to a section below the events (for example `#contact`)
  lands on it even though the events list renders after the browser has
  scrolled: once the list is in, the page goes back to the target, unless
  the visitor has already scrolled, clicked, tapped or pressed a key.
- Muted text (`--text-muted`) meets WCAG AA contrast (4.5:1) on the page
  backgrounds. Keep it that way when changing colours.

## Credits

Photos by [@i_ulius](https://www.instagram.com/i_ulius/).

Fonts: [Instrument Serif](https://github.com/Instrument/instrument-serif),
[Manrope](https://github.com/googlefonts/manrope) and
[Space Mono](https://github.com/googlefonts/spacemono), under the
[SIL Open Font License 1.1](assets/fonts/OFL.txt).

Built with AI assistance (Claude Code).

## License

The source code is released under the [MIT License](LICENSE).

The fonts in `assets/fonts/` keep their own license, the
[SIL Open Font License 1.1](assets/fonts/OFL.txt).

Photos, music, logos and other branding are **not** covered by the license.
They are © JOCHI / their respective owners, all rights reserved.
