# CLAUDE.md

Portfolio and booking site for JOCHI (DJ and producer). Live at https://josefinaestevez.github.io/jochi-portfolio/ (GitHub Pages). See `README.md`.

## Stack

- Plain HTML, CSS and JavaScript. No framework, no build step, no `package.json`.
- Fully static and host-agnostic: no server code or serverless functions. Remote data lives in `assets/data/*.json`, refreshed by scheduled workflows; the browser reads it with relative paths.
- Events: `.github/workflows/events.yml` runs `.github/scripts/ra-events.mjs` (Node, ES module, no dependencies) daily. It queries the unofficial Resident Advisor GraphQL endpoint, sanitizes the result and commits `assets/data/events.json` when it changed. On failure, an empty response, or partial data with fewer events than the file, it keeps the existing file. See "Events" in `README.md`.
- Instagram feed: `.github/workflows/instagram.yml` runs `.github/scripts/instagram-feed.mjs` daily with the `INSTAGRAM_TOKEN` repository secret and commits `assets/data/instagram.json`. See "Instagram feed" in `README.md` for setup and token renewal.
- Each data workflow has its own concurrency group, retries a rejected push by recommitting on the new head of `main` (no rebase, no force), and, when it commits, calls `.github/workflows/deploy.yml` as a reusable workflow (commits pushed with `GITHUB_TOKEN` don't trigger the push event).
- Hosted on GitHub Pages at a subpath (`/jochi-portfolio/`), so every URL in the site must be relative (`assets/...`, never `/assets/...`). The only absolute URL is `og:image`, which must be absolute. Google Analytics is set up in `index.html`; `gtag.js` is loaded after the `load` event (or 3 s, whichever is first) so it does not delay first paint. All fonts are self-hosted WOFF2 files in `assets/fonts/`.

## Run, test, build

- Run: any static server, e.g. `python3 -m http.server`. Events and Instagram posts come from the committed JSON. `node .github/scripts/ra-events.mjs` refreshes `assets/data/events.json` locally (Node.js 18+).
- Test: CI (`.github/workflows/ci.yml`) runs on PRs and pushes to `main`: `html-validate` on `index.html` (config in `.htmlvalidate.json`), an offline `lychee` check of internal links, `#anchors` and CSS asset paths, and a check that `assets/` paths in `index.html` and `main.js` exist. Run locally with `npx html-validate@11.25.0 index.html`, `lychee --offline --include-fragments index.html assets/css/style.css` and `scripts/check-assets.sh`. No unit tests.
- Lighthouse CI (`.github/workflows/lighthouse.yml`, thresholds in `lighthouserc.json`) also runs on PRs and pushes to `main` against the static files and fails below performance 85, accessibility 95, best practices 95 or SEO 95. Run it locally with `npx @lhci/cli@0.16.1 autorun` (needs Chrome).
- Build: none. `.github/workflows/deploy.yml` copies `index.html` and `assets/` into the Pages artifact as they are; anything else in the repo is not published. It deploys on pushes to `main`, when called by a data workflow, and on demand; on PRs it only builds the artifact. Needs Settings > Pages > Source: GitHub Actions. Manual data updates: Actions > Events / Instagram feed > Run workflow. In a public repo, scheduled workflows are disabled after 60 days without activity; re-enable them from the Actions tab.

## Structure

```
index.html                      Single page, sections linked by #anchors
assets/css/style.css            All styles
assets/js/main.js               Navigation, gallery lightbox, mixes, events, Instagram
assets/data/events.json         RA events, written by the Events workflow (commit it as `{ "events": [] }` if reset)
assets/data/instagram.json      Instagram posts, written by the workflow (commit it as `{ "posts": [] }` if reset)
assets/images/                  Photos (.webp, plus "-full" variants for the lightbox)
assets/fonts/                   Self-hosted fonts
assets/press/                   Downloadable press photos
.github/workflows/deploy.yml        GitHub Pages deploy (reusable)
.github/workflows/events.yml        Daily RA events update
.github/scripts/ra-events.mjs       Fetches and sanitizes the RA events
.github/workflows/instagram.yml     Daily Instagram feed update
.github/scripts/instagram-feed.mjs  Fetches and sanitizes the posts
scripts/check-assets.sh         CI check that assets/ paths exist
lighthouserc.json               Lighthouse CI settings and minimum scores
```

## Conventions

- CSS: one stylesheet, kebab-case class names grouped by section (`.hero-*`, `.event-*`, `.gallery-*`), sections marked with `/* ===== NAME ===== */` comments.
- JS: vanilla DOM code in a single script, no modules; single quotes and semicolons.
- Accessibility: the gallery lightbox is a modal dialog (focus moved in, trapped, and returned to the opening photo; Escape and arrow keys work). Events loading, empty and error messages go through the `#events-status` live region, not by replacing it. Keep `--text-muted` at 4.5:1 contrast or better.
- Images: serve WebP with `width`/`height` set; the hero logo is the LCP element on mobile, so keep it small and `fetchpriority="high"`.
- Never put tokens or secrets in files served to the browser. Remote data is rendered with DOM APIs (`createElement`, `textContent`, attribute setters), never `innerHTML`; Instagram URLs are allowed only if they are `https:`, and event links only if they point to `https://ra.co`.
- Commit messages: short imperative sentences ("Keep the footer year current"); changes go through PRs into `main`. Exception: the data workflows commit `assets/data/instagram.json` ("Update Instagram feed") and `assets/data/events.json` ("Update events") to `main` directly.

## Workflow

Claude Code commands live in `.claude/commands/`:

- `/qa-feature <description>`: run before every deploy.
- `/qa-app`: full QA pass before releases or sharing the project.
- `/code-review [path]`: periodic code-quality review.

Reports are saved in `docs/code-review.md` and `docs/qa/`.
