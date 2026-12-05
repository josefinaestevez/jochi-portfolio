# CLAUDE.md

Portfolio and booking site for JOCHI (DJ and producer). Live at https://jochimusica.netlify.app/. See `README.md`.

## Stack

- Plain HTML, CSS and JavaScript. No framework, no build step, no `package.json`.
- One Netlify Function (`netlify/functions/ra-events.js`, CommonJS) that proxies the unofficial Resident Advisor GraphQL endpoint for the events list.
- Instagram feed: `.github/workflows/instagram.yml` runs `.github/scripts/instagram-feed.mjs` (Node, ES module, no dependencies) daily with the `INSTAGRAM_TOKEN` repository secret and commits `assets/data/instagram.json`. Don't depend on Netlify for it (the site may move to GitHub Pages). See "Instagram feed" in `README.md` for setup and token renewal.
- Hosted on Netlify. Google Analytics is set up in `index.html`; `gtag.js` is loaded after the `load` event (or 3 s, whichever is first) so it does not delay first paint. All fonts are self-hosted WOFF2 files in `assets/fonts/`.

## Run, test, build

- Run: `npx netlify-cli dev` serves the site and the function at http://localhost:8888 (Node.js 18+). Any static server works, but the events list then shows its fallback.
- Test: CI (`.github/workflows/ci.yml`) runs on PRs and pushes to `main`: `html-validate` on `index.html` (config in `.htmlvalidate.json`), an offline `lychee` check of internal links, `#anchors` and CSS asset paths, and a check that `assets/` paths in `index.html` and `main.js` exist. Run locally with `npx html-validate@11.25.0 index.html`, `lychee --offline --include-fragments index.html assets/css/style.css` and `scripts/check-assets.sh`. No unit tests.
- Lighthouse CI (`.github/workflows/lighthouse.yml`, thresholds in `lighthouserc.json`) also runs on PRs and pushes to `main` against the static files and fails below performance 85, accessibility 95, best practices 95 or SEO 95. Run it locally with `npx @lhci/cli@0.16.1 autorun` (needs Chrome).
- Build: none. The files are deployed as they are. TODO: confirm the Netlify deploy settings (there is no `netlify.toml`).

## Structure

```
index.html                      Single page, sections linked by #anchors
assets/css/style.css            All styles
assets/js/main.js               Navigation, gallery lightbox, mixes, events, Instagram
assets/data/instagram.json      Instagram posts, written by the workflow (commit it as `{ "posts": [] }` if reset)
assets/images/                  Photos (.webp, plus "-full" variants for the lightbox)
assets/fonts/                   Self-hosted fonts
assets/press/                   Downloadable press photos
netlify/functions/ra-events.js  Resident Advisor events proxy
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
- The RA function takes no input and rejects query strings with a 400. Keep it that way so it can't be used as a general proxy.
- Never put tokens or secrets in files served to the browser. Remote data is rendered with DOM APIs (`createElement`, `textContent`, attribute setters), never `innerHTML`; Instagram URLs are allowed only if they are `https:`.
- Commit messages: short imperative sentences ("Keep the footer year current"); changes go through PRs into `main`. Exception: the Instagram workflow commits `assets/data/instagram.json` to `main` directly ("Update Instagram feed").

## Workflow

Claude Code commands live in `.claude/commands/`:

- `/qa-feature <description>`: run before every deploy.
- `/qa-app`: full QA pass before releases or sharing the project.
- `/code-review [path]`: periodic code-quality review.

Reports are saved in `docs/code-review.md` and `docs/qa/`.
