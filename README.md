# JOCHI — DJ & Producer

Portfolio and booking site for JOCHI, a DJ and producer based in Barcelona.

**Live:** https://josefinaestevez.github.io/jochi-portfolio/

## Stack

- Plain HTML, CSS and JavaScript — no framework, no build step
- Self-hosted WOFF2 fonts (Instrument Serif, Manrope, Space Mono)
- SoundCloud embeds for mixes
- Scheduled GitHub Actions workflows that refresh the events list and the
  Instagram feed as static JSON files
- Hosted on [GitHub Pages](https://pages.github.com/), deployed by a GitHub
  Actions workflow

## Architecture

The site is fully static: no server code, no serverless functions. The two
parts that change over time, the events list (from Resident Advisor) and the
Instagram grid, are JSON files in `assets/data/` that scheduled GitHub
Actions workflows refresh and commit. The browser only ever reads those
files, through relative paths, so the site works the same at a domain root
or under a subpath like `/jochi-portfolio/`.

| File                         | Written by                        | Schedule (UTC)      |
| ---------------------------- | --------------------------------- | ------------------- |
| `assets/data/events.json`    | `.github/workflows/events.yml`    | daily at 04:41      |
| `assets/data/instagram.json` | `.github/workflows/instagram.yml` | daily at 06:17      |

Both workflows can also be run by hand (see [Manual updates](#manual-updates)).
Each runs one at a time (its own concurrency group), and both push straight
to `main` with the default `GITHUB_TOKEN`, without rebasing or forcing. If
`main` moved between checkout and push (a merged PR, or the other data
workflow pushing first), the push is rejected; the workflow then commits the
new file again on top of the new head of `main` and retries, up to three
times. If branch protection is ever turned
on for `main`, allow GitHub Actions to push or the data stops updating.

## Events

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
day old. While the file loads, and if it is empty or can't be loaded, a
message in the `#events-status` live region (announced by screen readers)
points to the RA profile link right below the list.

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

## Deploy

`.github/workflows/deploy.yml` publishes the site to GitHub Pages with the
official actions (`configure-pages`, `upload-pages-artifact`,
`deploy-pages`). It copies only the site files (`index.html` and `assets/`)
into the artifact, so the workflows, docs, scripts and config in the repo are
not published.

It runs:

- on every push to `main` (merging a PR deploys it);
- when the Events or Instagram workflow committed new data. Commits pushed
  with `GITHUB_TOKEN` do not trigger other workflows, so a push event never
  fires for them; instead each data workflow calls `deploy.yml` as a
  reusable workflow after it commits;
- by hand from **Actions > Deploy to GitHub Pages > Run workflow**.

Before the first deploy, **Settings > Pages > Build and deployment > Source**
must be set to **GitHub Actions** (a one-time step; until then deploys fail
in `configure-pages`).

It always publishes the head of `main`, and only deploys from `main`. On pull
requests it only builds the artifact, as a check. Deploys run one at a time
(checkout, build and deploy are a single job in the `pages` concurrency
group), so an older version can't be published over a newer one.

If a deploy called by a data workflow fails, the next data runs won't retry
it, because the data is already committed and doesn't change again. Run
**Deploy to GitHub Pages** by hand after fixing the cause.

GitHub Pages serves every file with `Cache-Control: max-age=600`, so a
change can take up to 10 minutes to show for returning visitors. There are
no custom headers or redirects (Pages doesn't support them). No `.nojekyll`
file is needed: Jekyll only runs when Pages builds from a branch, not when a
workflow uploads the files.

The Open Graph image (`og:image` in `index.html`) has to be an absolute URL;
change it if the site moves to a custom domain. Everything else uses
relative paths.

## Manual updates

To refresh the data now instead of waiting for the schedule, open
**Actions**, pick **Events** or **Instagram feed**, and click
**Run workflow** with the branch set to `main` (runs started from other
branches do nothing). The site is redeployed if the data changed.
To redeploy without new data, run **Deploy to GitHub Pages** the same way.

In a public repository, GitHub **disables scheduled workflows after 60 days
without activity** in the repo, and emails a warning first. The data commits
the workflows make usually count as activity, but don't rely on it: if a
workflow shows as disabled in the Actions tab, open it and click
**Enable workflow**. Remember that the Instagram token also needs a run at
least every 60 days (see [Token renewal](#token-renewal)).

## Running locally

Any static file server works, for example:

```sh
python3 -m http.server
```

then open http://localhost:8000. The events and Instagram posts come from
the committed JSON files. To refresh `assets/data/events.json` locally, run
`node .github/scripts/ra-events.mjs` (Node.js 18 or later).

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
(not the deployed site) and fails if the median of five runs scores below:

| Category       | Minimum |
| -------------- | ------- |
| Performance    | 85      |
| Accessibility  | 95      |
| Best practices | 95      |
| SEO            | 95      |

Thresholds live in `lighthouserc.json`. Events and Instagram posts come from
the committed files in `assets/data/`. The HTML reports are uploaded as the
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
assets/data/events.json         RA events (written by the Events workflow)
assets/data/instagram.json      Instagram posts (written by the workflow)
assets/images/                  Photos, logo, mix covers
assets/fonts/                   Self-hosted fonts (WOFF2)
assets/press/                   Downloadable press photos
.github/workflows/deploy.yml    GitHub Pages deploy (also called by the data workflows)
.github/workflows/events.yml    Daily events update
.github/scripts/ra-events.mjs   Fetches and sanitizes the RA events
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
