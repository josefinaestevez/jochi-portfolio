# SEO audit: JOCHI portfolio (2026-12-10)

Scope: the whole site, at `57e31eb`. Analysis only; no project file was changed.

Checked: `index.html`, `404.html`, the JS that renders content (`assets/js/main.js`, `assets/js/events-view.js`),
`deploy.yml` and `lighthouserc.json`; the published files served by `tests/e2e/server.mjs` (which mimics GitHub Pages:
same subpath, same 404 behaviour) for status codes and redirects; Lighthouse 12 via `@lhci/cli@0.16.1` (3 runs, mobile
preset) against that server.

Not checked: the live site at `josefinaestevez.github.io` (this audit's network blocks that host), so real response
headers, compression and the host-root `robots.txt` are unverified; the proposed JSON-LD was not run through the Rich
Results Test or the Schema Markup Validator (no access from here); Google Search Console (no access).

## 1. Snapshot

- **Stack:** one static HTML page, plain CSS and ES modules, no build. Metadata is hand-written in the `<head>` of
  `index.html`.
- **Production URL:** `https://josefinaestevez.github.io/jochi-portfolio/` (GitHub Pages project site, free-host
  subpath).
- **Public pages:** `/jochi-portfolio/` only. `404.html` is served with status 404 for any other path and is `noindex`.

The basics are in good shape: Lighthouse SEO scores 100, the page has a unique title and description, an absolute
canonical, complete Open Graph and Twitter tags with a correctly sized share image, a real 404 and a single `h1`. What
limits discovery is not technical errors but missing signals: search engines get no structured description of who JOCHI
is or where she plays, the site lives on a free-host subpath it can't fully own, and the mixes and gigs only appear
after JavaScript runs.

Top 3 limits:

1. No structured data, so nothing ties the page to JOCHI's Instagram, SoundCloud and Resident Advisor profiles (S1).
2. A `github.io` subpath instead of a custom domain: weaker brand search, no DNS verification, no host-level
   `robots.txt` (S2).
3. The title doesn't say what or where (no "Barcelona", no genre), for a name ("JOCHI") that is not unique (S3).

## 2. Checklist

| #   | Area                     | Status | Note                                                                                                                                                                                                                                                       |
| --- | ------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Crawlability             | ➖     | One public page. Crawlers only read `robots.txt` at the host root (`josefinaestevez.github.io/robots.txt`), which this repo can't publish, and a sitemap for one URL adds nothing the canonical doesn't. Nothing is blocked. Revisit with a custom domain. |
| 2   | Per-page metadata        | 🟡     | Complete and absolute; title could carry location and genre (S3); `og:site_name`/`og:locale` missing (S3).                                                                                                                                                 |
| 3   | Canonical and duplicates | 🟢     | Canonical on `index.html`; `/jochi-portfolio` 301s to the slash form; `/index.html` and query strings resolve to the same canonical.                                                                                                                       |
| 4   | Structured data          | 🟡     | None (S1, S4).                                                                                                                                                                                                                                             |
| 5   | Languages                | ➖     | English only, `<html lang="en">` on both pages; no `hreflang` needed.                                                                                                                                                                                      |
| 6   | Indexable content        | 🟡     | Bio, headings and photo `alt` text are in the HTML; mixes and events are rendered only by JS (S4).                                                                                                                                                         |
| 7   | Page experience          | 🟡     | Lighthouse performance 85–87, LCP 4.1–4.4 s (simulated mobile, uncompressed local server), CLS 0.004, TBT 0–10 ms. See "Page experience" under Details.                                                                                                    |
| 8   | Links and status codes   | 🟢     | Real 404 at any depth with a useful page and `noindex`; one redirect, no chains; favicon (SVG + ICO) and `apple-touch-icon` present; no web app manifest (S5).                                                                                             |
| 9   | Search Console readiness | 🟡     | Not verifiable by DNS on `github.io`; needs a meta tag or a custom domain (S2).                                                                                                                                                                            |

## 3. Findings

| ID  | Area              | Finding                                                       | Location                                                      | Severity | Effort |
| --- | ----------------- | ------------------------------------------------------------- | ------------------------------------------------------------- | -------- | ------ |
| S1  | Structured data   | No JSON-LD describing JOCHI and her profiles                  | `index.html:3-36`                                             | Med      | S      |
| S2  | Search Console    | Free-host subpath and no Search Console verification          | `index.html:14-30`, `404.html:14`                             | Med      | M      |
| S3  | Metadata          | Title lacks location and genre; no `og:site_name`/`og:locale` | `index.html:16-31`                                            | Low      | S      |
| S4  | Indexable content | Mixes and events exist only after JavaScript runs             | `assets/js/main.js:33-65`, `assets/js/events-view.js:125-139` | Low      | M      |
| S5  | Links and icons   | No web app manifest                                           | `index.html:32-34`                                            | Low      | S      |

No finding keeps the page out of search results or indexes a private page, so none is High.

## 4. Details

### S1. No JSON-LD describing JOCHI and her profiles

**Problem.** The page has no structured data. Search engines have to guess from prose that "JOCHI" is a Barcelona DJ
and that the Instagram, SoundCloud and Resident Advisor accounts linked in the contact section belong to the same
artist.

**Why it matters.** `sameAs` links are how Google connects an entity across sites; with a short, non-unique name they
are the main way to get the site, the RA page and SoundCloud grouped in one brand search and, over time, a knowledge
panel.

**Fix.** Add one `application/ld+json` block in the `<head>`. Data blocks are not executed, so the CSP (no `script-src`
exception) does not block it. Match the visible content and keep `sameAs` in sync with the social links in
`#contact`. Validate with the Rich Results Test and the Schema Markup Validator after deploying.

```html
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": "https://josefinaestevez.github.io/jochi-portfolio/#website",
        "url": "https://josefinaestevez.github.io/jochi-portfolio/",
        "name": "JOCHI",
        "inLanguage": "en"
      },
      {
        "@type": "MusicGroup",
        "@id": "https://josefinaestevez.github.io/jochi-portfolio/#artist",
        "name": "JOCHI",
        "url": "https://josefinaestevez.github.io/jochi-portfolio/",
        "description": "Argentinian DJ and emerging producer based in Barcelona.",
        "genre": ["Minimal deep tech", "Tech house"],
        "image": "https://josefinaestevez.github.io/jochi-portfolio/assets/images/1-full.webp",
        "logo": "https://josefinaestevez.github.io/jochi-portfolio/assets/images/og-image.png",
        "location": { "@type": "Place", "name": "Barcelona, Spain" },
        "sameAs": [
          "https://www.instagram.com/jochimusica/",
          "https://soundcloud.com/jochimusica",
          "https://ra.co/dj/jochi"
        ]
      }
    ]
  }
</script>
```

`image` is a photo of the artist and `logo` the lettering card used for sharing; `location` is where the act is
based (`foundingLocation` would claim it was founded there, which the bio doesn't say). `MusicGroup` is schema.org's type for music acts, solo artists included; `Person` (with `jobTitle: "DJ"`) is the
alternative if the page should describe Josefina herself. The absolute URLs join the list of URLs to change on a move
(see S2); note it in the `index.html:19` comment and in `CLAUDE.md`.

### S2. Free-host subpath and no Search Console verification

**Problem.** The site lives at `josefinaestevez.github.io/jochi-portfolio/`. The host belongs to GitHub, so a DNS
TXT record can't be added for it, a host-root `robots.txt` needs a separate user-site repo
(`josefinaestevez.github.io`), and nothing in `index.html` verifies the site in Google Search
Console.

**Why it matters.** Without Search Console there is no view of whether the page is indexed, for which queries it
shows, or of crawl errors. A custom domain (for example `jochimusica.com`) is easier to remember and to print on
flyers, is fully owned (it survives a GitHub username or repo rename), and allows DNS verification, a root
`robots.txt` and a sitemap.

**Fix.** Two independent steps:

1. Now, without a domain: add a URL-prefix property for `https://josefinaestevez.github.io/jochi-portfolio/` in Search
   Console and verify it with the HTML tag method. The token is not a secret.

   ```html
   <meta name="google-site-verification" content="TOKEN_FROM_SEARCH_CONSOLE" />
   ```

   Then use URL Inspection > Request indexing for the home page.

2. Later, if a domain is bought: set it in Settings > Pages (GitHub adds a `CNAME`), update the absolute URLs in
   `index.html:14-30` and the JSON-LD, change `<base href>` in `404.html:14` to `/`, verify a Domain property by DNS,
   and add `robots.txt` (with a `Sitemap:` line) and a one-URL `sitemap.xml` to the published files in `deploy.yml`.
   The tests and CI assume the subpath too: update `BASE` in `tests/e2e/server.mjs`, `baseURL`/`url` in
   `tests/e2e/playwright.config.mjs`, the 404 assertions in `tests/e2e/smoke.spec.mjs`, the lychee `--root-dir` step
   for `404.html` in `ci.yml`, and the notes in `CLAUDE.md` and `README.md` that name `/jochi-portfolio/`. GitHub
   redirects the old `github.io` URL to the custom domain, so links already shared keep working.

### S3. Title lacks location and genre; no `og:site_name`/`og:locale`

**Problem.** `index.html:31` is `<title>JOCHI — DJ &amp; Producer</title>`. People who don't know the exact spelling
search for "JOCHI DJ Barcelona" or a genre, and "Jochi" is also a common nickname, a surname and a historical name.

**Fix.** Keep it under ~60 characters and keep `og:title`/`twitter:title` aligned:

```html
<!-- before -->
<title>JOCHI — DJ &amp; Producer</title>
<!-- after -->
<title>JOCHI — DJ &amp; Producer in Barcelona · Minimal Deep Tech</title>
```

Add the two missing Open Graph tags next to `og:type` (`index.html:16`):

```html
<meta property="og:site_name" content="JOCHI" />
<meta property="og:locale" content="en_US" />
```

### S4. Mixes and events exist only after JavaScript runs

**Problem.** The mix titles and venues (`MIXES` in `assets/js/main.js:33-65`) and the event list
(`initEvents()` in `assets/js/events-view.js:125-139`, from `assets/data/events.json`) are built in the browser. The
HTML holds only "Loading events…" and an empty `#mixes-list`.

**Why it matters.** Google renders JavaScript, usually with a delay, so it will likely see them; Bing, social previews
and AI crawlers often don't. Bridge 48, Macarena, City Hall and Rouge Cocktail Club are already in the static
`#about` bio, but the venues only the JS adds (Studio Stereo, Choko, Nobu Hotel, Born2B) and the mix titles are local
signals those crawlers miss.

**Fix.** Two options, smallest first:

- Mention the residency and recent mixes in the static bio (already partly done in `#about`) so the key names are in
  the HTML no matter what.
- Emit `MusicEvent` JSON-LD for upcoming events from `events-view.js`, built with DOM APIs (`textContent` on a
  `<script type="application/ld+json">`, never `innerHTML`), with `performer` pointing to the `#artist` node from S1.
  Google reads JSON-LD inserted by JS. Each event needs `name`, `startDate`, `location` (`Place` with `name` and
  `address`) and `url` (the RA link). `events.json` has no street address, so the address is a `PostalAddress`
  with only `addressLocality` (city) and `addressCountry`; a full address would need more fields from the RA script.

Pre-rendering the lists into `index.html` from the Events workflow would also work, but adds a build-like step the
project deliberately avoids; not recommended.

### S5. No web app manifest

**Problem.** There is no `manifest.webmanifest`. Icons are covered (`favicon.svg`, `favicon.ico`,
`apple-touch-icon.png`), so the only loss is a proper name and icon when Android users add the site to their home
screen.

**Fix.** Low priority. If added, publish `assets/site.webmanifest` with `name`, `short_name`, `icons` (192 and 512 px
PNGs), `theme_color: "#070707"`, `background_color`, `start_url: "../"`, `scope: "../"` and `display: "standalone"`, and link it with
`<link rel="manifest" href="assets/site.webmanifest" />`. CSP `default-src 'self'` already allows it
(`manifest-src` falls back to it). `start_url`, `scope` and icon `src` paths resolve against the manifest's URL,
not the page's, hence `../` from `assets/`.

### Page experience (no finding)

Lighthouse, mobile preset, three runs against the local Pages-like server:

| Run | Performance | Accessibility | Best practices | SEO | LCP   | CLS   | TBT   |
| --- | ----------- | ------------- | -------------- | --- | ----- | ----- | ----- |
| 1   | 85          | 100           | 100            | 100 | 4.4 s | 0.004 | 0 ms  |
| 2   | 87          | 100           | 100            | 100 | 4.1 s | 0.004 | 10 ms |
| 3   | 87          | 100           | 100            | 100 | 4.1 s | 0.004 | 0 ms  |

Failed audits: largest contentful paint (the hero logo, `index.html:82-89`), render-blocking `style.css` (est. 70
ms), no text compression on the document (the test server doesn't gzip; GitHub Pages does), unused/unminified CSS and
JS (expected without a build step), gallery image delivery (est. 159 KiB), and back/forward cache (the test server
sends `no-store`; Pages doesn't). Most of the remaining gap comes from the local server rather than the site, and
`lighthouse.yml` already guards these scores, so this is not filed as a finding. Performance sits at the CI floor (85),
so a heavier hero or a new early request will fail CI; the trade-offs are documented in `CLAUDE.md` under JS
conventions.

## 5. Quick wins

1. S1: add the `MusicGroup` JSON-LD (one block, no JS).
2. S3: richer title and the two Open Graph tags.
3. S2 step 1: verify the site in Search Console with the meta tag and request indexing.

## 6. Strengths

- Absolute canonical, `og:url`, `og:image` and `twitter:image`, with a 1200×630 PNG share image, its type, size and
  `alt`, and a comment saying to update them on a move.
- A real 404 status at any depth with a styled, `noindex` page and a link home, and a single 301 for the
  no-slash URL.
- One `h1` (the logo, with `alt="JOCHI"`), then `h2` per section in order; descriptive link text ("Full profile on
  Resident Advisor"); a specific `alt` on every photo except the decorative hero.
- Lighthouse SEO 100 and accessibility 100, CLS near zero, and a CI gate that keeps SEO at 95 or more.
- Self-hosted fonts, WebP with `srcset`, `width`/`height` on every image, and `fetchpriority` on the LCP image.

## 7. Proposed plan

Each batch is one small PR.

1. **Metadata and structured data** (S1, S3): JSON-LD block, title, `og:site_name`, `og:locale`; update the
   "absolute URLs" lists in `CLAUDE.md` and `README.md`.
2. **Search Console** (S2 step 1): the verification meta tag once Josefina has the token. Domain purchase (S2 step 2) is
   a separate decision.
3. **Event structured data** (S4): `MusicEvent` JSON-LD from `events-view.js`, with unit tests for the JSON built from
   `events.js` and an e2e check that the block appears.
4. **Manifest** (S5): optional.
