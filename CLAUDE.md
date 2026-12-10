# CLAUDE.md

Portfolio and booking site for JOCHI (DJ and producer). Live at https://josefinaestevez.github.io/jochi-portfolio/ (GitHub Pages). See `README.md`.

## Stack

- Plain HTML, CSS and JavaScript. No framework, no build step, no `package.json` for the site (only `tests/e2e/` has one, for the browser tests).
- Fully static and host-agnostic: no server code or serverless functions (`tests/e2e/server.mjs` only serves the files to the browser tests). Remote data lives in `assets/data/*.json`, refreshed by a scheduled workflow; the browser reads it with relative paths.
- Events: `.github/workflows/events.yml` runs `.github/scripts/ra-events.mjs` (Node, ES module, no dependencies) daily. It queries the unofficial Resident Advisor GraphQL endpoint, sanitizes the result and commits `assets/data/events.json` when it changed. On failure, an empty response, or partial data with fewer events than the file, it keeps the existing file. See "Events" in `README.md`.
- The Events workflow runs one at a time (its own concurrency group), retries a rejected push by recommitting on the new head of `main` (no rebase, no force). It pushes with the `EVENTS_PUSH_TOKEN` secret (in the `events` environment, limited to `main`) because `main`'s ruleset requires PRs and checks; that push triggers `deploy.yml` normally. The token expires: see "Events" in `README.md` for how it works and how to renew it.
- Hosted on GitHub Pages at a subpath (`/jochi-portfolio/`), so every URL in the site must be relative (`assets/...`, never `/assets/...`). The only absolute URLs are `og:image`, `twitter:image`, `og:url`, the canonical link and the JSON-LD block in `index.html`, which must be absolute (`events-view.js` builds the events' structured data from the canonical link), and the `<base href="/jochi-portfolio/">` in `404.html` (Pages serves it for unknown paths at any depth, so relative paths can't work there; update it if the site moves). The site has no analytics or cookies (Google Analytics was removed, issue #23); adding any needs a consent step first. `index.html` and `404.html` carry the same Content Security Policy `<meta>`: extend it when adding a third-party resource. All fonts are self-hosted WOFF2 files in `assets/fonts/`, under the SIL Open Font License: `assets/fonts/OFL.txt` (deployed with the site) holds each font's copyright line and the license text; add the copyright line there when adding a font.

## Run, test, build

- Run: any static server, e.g. `python3 -m http.server`. Events come from the committed JSON. `node .github/scripts/ra-events.mjs` refreshes `assets/data/events.json` locally (Node.js 18+).
- Node: `.nvmrc` holds the major version (26); CI reads it through `setup-node`'s `node-version-file`. Nothing bumps it for you (Dependabot doesn't track it): update it by hand when Node 26 nears end of life (April 2029), together with `engines.node` (`26.x`) in `tests/e2e/package.json` and its lockfile, and the docs below that name a Node version with it.
- Test: CI (`.github/workflows/ci.yml`) runs on PRs and pushes to `main`: `html-validate` on `index.html` and `404.html` (config in `.htmlvalidate.json`), an offline `lychee` check of internal links, `#anchors` and CSS asset paths, a check that `assets/` paths in `index.html`, `404.html` and `assets/js/*.js` and relative imports in `assets/js/*.js` exist, and the unit tests. Run locally with `node --test 'tests/*.test.mjs'` (Node from `.nvmrc`, built-ins only: `node:test`, `node:assert`, `mock`), `npx html-validate@11.25.0 index.html 404.html`, `lychee --offline --include-fragments index.html assets/css/style.css`, `lychee --offline --include-fragments --root-dir "$PWD/.." 404.html` (resolves the 404 page's `<base>`; the checkout folder must be named `jochi-portfolio`, as in CI) and `scripts/check-assets.sh`.
- Formatting: the shared Prettier config from `project-template` (`.prettierrc`: double quotes, semicolons, es5 trailing commas, 120 columns). CI runs `npx prettier@3.10.2 --check .`; format with `npx prettier@3.10.2 --write .` (HTML `doctype-style` is off in `.htmlvalidate.json` because Prettier writes `<!doctype html>`). The formatting commit is listed in `.git-blame-ignore-revs` (GitHub uses it automatically; locally run `git config blame.ignoreRevsFile .git-blame-ignore-revs`).
- Unit tests live in `tests/` (not deployed). `tests/ra-events.test.mjs` imports `main` and `sanitizeEvents` from `ra-events.mjs`, fakes `fetch` with `mock.method(globalThis, 'fetch', ...)` and writes to a temp dir via `main({ output })`; the script only runs `main()` when executed directly. `tests/events.test.mjs` imports `assets/js/events.js`.
- Browser smoke tests: `tests/e2e/` (Playwright, Chromium, plus `@axe-core/playwright`; pinned in `tests/e2e/package.json` with a lockfile), run by the `e2e` job in `ci.yml`. `playwright.config.mjs` starts `tests/e2e/server.mjs` (Node, no dependencies), which serves only the published files under `/jochi-portfolio/` and `404.html` with status 404 for anything else, like Pages. Tests use a fixed date and a stubbed `events.json`, stub SoundCloud, block other third parties, and fail on console errors, page errors or error responses for site files. Run locally (Node.js 26, from `.nvmrc`): `cd tests/e2e && npm ci && npx playwright install chromium && npx playwright test`. Specs are `*.spec.mjs`, so `node --test 'tests/*.test.mjs'` never picks them up. Use Playwright's auto-waiting and `expect.poll`, never fixed timeouts. Update the tests when a covered behavior changes (see "Browser smoke tests" in `README.md`).
- Lighthouse CI (`.github/workflows/lighthouse.yml`, thresholds in `lighthouserc.json`) also runs on PRs and pushes to `main` against the static files and fails below performance 85, accessibility 95, best practices 95 or SEO 95. Run it locally with `npx @lhci/cli@0.16.1 autorun` (needs Chrome).
- Links: `.github/workflows/links.yml` checks the links in the Markdown files (external and relative) every Monday (and on demand); it does not run on PRs, so a site being down never blocks a change.
- Build: none. `.github/workflows/deploy.yml` copies `index.html`, `404.html`, `google61820f80819df595.html` (Google Search Console ownership file: keep it unchanged, outside Prettier, or the property loses verification) and `assets/` into the Pages artifact as they are; anything else in the repo is not published. It deploys on pushes to `main`, including the Events workflow's token push, and on demand; on PRs it only builds the artifact. Needs Settings > Pages > Source: GitHub Actions. Manual data updates: Actions > Events > Run workflow. In a public repo, scheduled workflows are disabled after 60 days without activity; re-enable them from the Actions tab.

## Structure

```
index.html                      Single page, sections linked by #anchors
404.html                        Not-found page, styled with style.css (paths resolved by its <base>)
google61820f80819df595.html     Google Search Console ownership file (keep byte for byte)
assets/css/style.css            All styles
assets/js/main.js               Mixes and player; imports the feature modules (loaded as `type="module"`)
assets/js/nav.js                Top bar and mobile menu
assets/js/lightbox.js           Gallery lightbox
assets/js/events-view.js        Events list rendering (imports events.js)
assets/js/hash-scroll.js        Keeps #fragment links on target while events load
assets/js/events.js             Pure event helpers (no DOM), imported by events-view.js and the tests
assets/data/events.json         RA events, written by the Events workflow (commit it as `{ "events": [] }` if reset)
assets/images/                  Photos (.webp, with -480/-640 srcset copies and "-full" variants for the lightbox)
assets/fonts/                   Self-hosted fonts and their license (OFL.txt)
assets/press/                   Downloadable press photos
.github/PULL_REQUEST_TEMPLATE.md    Pull request checklist
.github/workflows/deploy.yml        GitHub Pages deploy
.github/workflows/events.yml        Daily RA events update
.github/workflows/links.yml         Weekly external-link check of the Markdown files
.github/scripts/ra-events.mjs       Fetches and sanitizes the RA events
scripts/check-assets.sh         CI check that assets/ paths (index.html, 404.html, JS) and relative JS imports exist
tests/                          Unit tests (`node --test`), not deployed
tests/e2e/                      Browser smoke tests (Playwright) and their static server, not deployed
lighthouserc.json               Lighthouse CI settings and minimum scores
```

## Conventions

- CSS: one stylesheet, kebab-case class names grouped by section (`.hero-*`, `.event-*`, `.gallery-*`), sections marked with `/* ===== NAME ===== */` comments.
- JS: vanilla DOM code, no build step. `main.js` is an ES module (`<script type="module">`, deferred, nothing global) with one module per feature, each loaded by a dynamic `import()` (not static imports, which are high priority), so one that fails takes only its feature down; `events-view.js` imports `events.js` the same way, so the list still shows its error state. The mix cards are static HTML in `index.html` (so crawlers see them without JavaScript, issue #99); `main.js` only opens the player for a card's `data-track-id`. Static elements from `index.html` are used without null checks. Keep `fetchpriority="low"` on the module script and don't add a `modulepreload` for `events.js`: both put high-priority requests next to the hero images and cost Lighthouse performance (measured: LCP 3.4 s to 4.2 s in some runs); keep pure, testable logic in `events.js` (no DOM) and DOM code in the feature modules.
- Accessibility: the gallery lightbox is a native `<dialog>` opened with `showModal()` from `<button>` thumbnails (the browser handles focus, Escape and focus return; arrow keys change photo; horizontal swipes change photo through passive touch listeners that never block pinch-zoom; an `is-loading` class (dimmed photo, spinner) while the full-size photo loads, without `aria-busy`, which would hold back the photo counter's live region). CSS locks scrolling while it is open. Mix cards are `<button>`s in `index.html`; their name is "Play <title>" (no `aria-label`, so the visible title stays in the name), covers have `alt=""`, and the details (venue, date, length, any of them optional) are shown as "venue · date · length" in `.mix-meta` and used as the description (`aria-describedby`; leave both out when there are no details). To add a mix, copy a card in `#mixes-list`, newest first, with its own `data-track-id`, "SoundCloud · NN" label, `mix-meta-NN` id and cover in `assets/images/`. The cards are `disabled` in the HTML and `main.js` enables them, so they never look playable without JavaScript. The mobile menu closes on Escape (focus back to the toggle), on any nav link or the logo, and when the viewport grows past 600px; while open, the skip link, `<main>`, footer and player are `inert`. Keyboard focus rings come from the one global `:focus-visible` rule (override only `outline-offset`). Each photo has its own `alt` (the hero's is empty), repeated in the gallery button's name. Event rows sit in one list per section, with decorations `aria-hidden` and a hidden new-tab note. Events loading, empty and error messages go through the `#events-status` live region, not by replacing it. The "No upcoming dates" line under "Upcoming" is list content, like the rows, not a list state, so it is not announced. Keep `--text-muted` at 4.5:1 contrast or better. `--purple` is the brand purple `#664EFF` (4:1 on `--bg`): use it for fills only, with white text on it; purple text uses `--purple-soft` or `--purple-pale`.
- Images: serve WebP with `width`/`height` set; the hero logo is the LCP element on mobile, so keep it small and `fetchpriority="high"`. Gallery thumbnails use `srcset` (`NAME-480.webp`, `NAME-640.webp`, `NAME.webp`) with `sizes` matching the grid, and the hero has 960/1280/1600/1920/2400w variants; the lightbox keeps loading `data-full` (`NAME-full.webp`). Regenerate the smaller files with `cwebp` as described in "Images" in `README.md`; keep `width`/`height` equal to `NAME.webp` so the layout does not shift.
- Documentation, commit messages and issues are in English.
- Never put tokens or secrets in files served to the browser. Remote data is rendered with DOM APIs (`createElement`, `textContent`, attribute setters), never `innerHTML`; event links are allowed only if they point to `https://ra.co`.
- PRs use `.github/PULL_REQUEST_TEMPLATE.md`; link the issue with `Closes #N`.
- Dependabot (`.github/dependabot.yml`) opens monthly PRs for the GitHub Actions (pinned to SHAs) and for `tests/e2e/` npm dependencies. The tools pinned in workflow `run:` steps (`prettier`, `html-validate`, `@lhci/cli` via `npx`; `prettier` is also named in the Formatting bullet above) are not tracked: bump them by hand.
- Commits and PR titles are conventional commits (`feat:`, `fix:`, `docs:`, `chore:`, ...) followed by a short imperative sentence (`fix: keep the footer year current`). PRs are squash-merged, so the PR title becomes the commit on `main`. Changes go through PRs into `main`. Exception: the Events workflow commits `assets/data/events.json` (`chore: update events`) to `main` directly. History before this convention keeps its plain sentences.

## Workflow

Claude Code commands live in `.claude/commands/`, except `/code-review`, which is built into Claude Code:

- `/qa-feature <description>`: run before every deploy.
- `/qa-app`: full QA pass before releases or sharing the project.
- `/codebase-audit [path]`: periodic review of code quality, security and scalability.
- `/readme [focus]`: check the README against the code and rewrite it.
- `/seo-audit [pages]`: check crawlability, metadata, canonical URLs and structured data; run it again when pages or routes change.
- `/code-review high <PR>`: run after opening a PR, and fix what it finds before calling the PR ready.

Reports are saved in `docs/codebase-audit.md`, `docs/seo-audit.md` and `docs/qa/`.

Findings we keep from the other commands become GitHub issues labelled `P0` (exploitable now or breaks the app), `P1` or `P2`; fixes close them (`Closes #N`). `/code-review` findings are fixed in the PR itself, not filed as issues.
