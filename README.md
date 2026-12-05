# JOCHI — DJ & Producer

Portfolio and booking site for JOCHI, a DJ and producer based in Barcelona.

**Live:** https://jochimusica.netlify.app/

## Stack

- Plain HTML, CSS and JavaScript — no framework, no build step
- Self-hosted WOFF2 fonts (Instrument Serif, Manrope, Space Mono)
- SoundCloud embeds for mixes
- One [Netlify Function](https://docs.netlify.com/functions/overview/) for event listings
- A scheduled GitHub Actions workflow for the Instagram feed
- Hosted on Netlify

## Architecture

The site is static. The dynamic parts are the events list, which comes
from Resident Advisor (RA), and the Instagram grid (see
[Instagram feed](#instagram-feed)).

RA has no public API, so `netlify/functions/ra-events.js` queries the same
GraphQL endpoint the ra.co website uses. It runs a fixed query for the
artist's upcoming and past events and returns `{ upcoming, past }`. The
function takes no input (requests with a query string get a 400), so it
can't be used as a general proxy to RA. Complete responses are cached at
Netlify's CDN for an hour; partial ones (RA returned errors) are not cached.

This endpoint is **undocumented and unofficial**: it can change or break
without notice. If it fails or returns no events, the page shows a message
pointing to the RA profile link right below the list. The message sits in a
`role="status"` live region, so screen readers announce it.

## Instagram feed

The Instagram grid is built from a static file, `assets/data/instagram.json`.
No token is ever sent to the browser.

`.github/workflows/instagram.yml` runs once a day (and on demand from the
Actions tab). It calls the
[Instagram API with Instagram Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login)
with the token stored in the `INSTAGRAM_TOKEN` repository secret, keeps only
the fields the grid needs (post id, image URL, permalink, whether it is a
video) and only `https:` URLs, and commits the file when it changed.
Instagram image URLs expire after a while, so expect a commit most days.
The workflow pushes straight to `main` with the default `GITHUB_TOKEN`; if
branch protection is ever turned on for `main`, allow GitHub Actions to push
or the feed stops updating.

If the secret is not set, the workflow skips the update and leaves the file
as it is. If the file has no posts (as committed), the page shows only the
"Follow on Instagram" link.

### Setup

The account must be an Instagram **professional** account (Business or
Creator); personal accounts are not supported by the API.

1. In the [Meta App Dashboard](https://developers.facebook.com/apps/), create
   an app with the Instagram use case ("Instagram API with Instagram login").
2. Under **Instagram > API setup with Instagram business login**, add the
   account (it must be public, and added as an Instagram tester under
   **App roles** if asked), then click **Generate token** next to it and log in.
   This gives a long-lived token (valid for 60 days) with the
   `instagram_business_basic` permission.
3. In GitHub, go to **Settings > Secrets and variables > Actions** and add a
   repository secret named `INSTAGRAM_TOKEN` with that token.
4. Run the workflow once from **Actions > Instagram feed > Run workflow** and
   check the run summary.

### Token renewal

Long-lived tokens expire 60 days after they are created or last refreshed.
Each run calls Instagram's `refresh_access_token` endpoint (it only works
once the token is at least 24 hours old):

- If Instagram extends the same token, it keeps working for as long as the
  workflow runs at least once every 60 days. The run summary shows the new
  expiry date.
- If Instagram returns a different token, the workflow can't save it (a
  workflow can't update its own secrets), so the run shows a warning.
  Generate a new token before the stored one is 60 days old.

When the token is expired or invalid, the run **fails** with a message, and
GitHub emails a failure notice. To renew: repeat step 2 to generate a new
token, replace the `INSTAGRAM_TOKEN` secret (step 3) and run the workflow
again. Until then, the site keeps the last posts; any whose images no longer
load are hidden.

## Running locally

Requires Node.js 18 or later.

```sh
npx netlify-cli dev
```

This serves the site and the function together at http://localhost:8888.
Any static file server works too (e.g. `python3 -m http.server`), but the
events list will show its fallback because the function won't be available.

## Checks

CI (`.github/workflows/ci.yml`) runs on every pull request and on pushes to
`main`. It validates `index.html` with [html-validate](https://html-validate.org/)
(rules in `.htmlvalidate.json`) and checks internal links, `#anchors` and asset
paths offline with [lychee](https://lychee.cli.rs/). External links are not
checked. To run the same checks locally:

```sh
npx html-validate@11.25.0 index.html
lychee --offline --include-fragments index.html assets/css/style.css
scripts/check-assets.sh
```

## Lighthouse CI

`.github/workflows/lighthouse.yml` runs [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci)
on every pull request and push to `main`. It serves the repo as static files
(not the Netlify deploy) and fails if the median of three runs scores below:

| Category       | Minimum |
| -------------- | ------- |
| Performance    | 85      |
| Accessibility  | 95      |
| Best practices | 95      |
| SEO            | 95      |

Thresholds live in `lighthouserc.json`. The RA function isn't served in CI,
so the events fallback is what gets audited (its 404 shows up as a console
error under Best practices). The HTML reports are uploaded as the
`lighthouse-reports` artifact of the run.

To run it locally (needs Chrome):

```sh
npx @lhci/cli@0.16.1 autorun
```

Reports are written to `.lighthouseci/` (git-ignored).

## Accessibility notes

- Gallery photos open a modal lightbox with Enter or Space. Inside it,
  the arrow keys change photo, Escape closes it, Tab stays within its
  buttons, and focus returns to the photo that opened it.
- Muted text (`--text-muted`) meets WCAG AA contrast (4.5:1) on the page
  backgrounds. Keep it that way when changing colours.

## Project structure

```
index.html                      Single page
assets/css/style.css            Styles
assets/js/main.js               Navigation, gallery lightbox, mixes, events, Instagram
assets/data/instagram.json      Instagram posts (written by the workflow)
assets/images/                  Photos, logo, mix covers
assets/fonts/                   Self-hosted fonts (WOFF2)
assets/press/                   Downloadable press photos
netlify/functions/ra-events.js  Resident Advisor events proxy
.github/workflows/instagram.yml Daily Instagram feed update
.github/scripts/instagram-feed.mjs  Fetches and sanitizes the Instagram posts
scripts/check-assets.sh         CI check that assets/ paths exist
lighthouserc.json               Lighthouse CI settings and minimum scores
.github/workflows/lighthouse.yml  Lighthouse CI workflow
```

## Credits

Photos by [@i_ulius](https://www.instagram.com/i_ulius/).

Built with AI assistance (Claude Code).

## License

The source code is released under the [MIT License](LICENSE).

Photos, music, logos and other branding are **not** covered by the license.
They are © JOCHI / their respective owners, all rights reserved.
