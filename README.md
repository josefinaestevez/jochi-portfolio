# JOCHI — DJ & Producer

Portfolio and booking site for JOCHI, a DJ and producer based in Barcelona.

**Live:** https://jochimusica.netlify.app/

## Stack

- Plain HTML, CSS and JavaScript — no framework, no build step
- Self-hosted fonts (Instrument Serif, Manrope); Space Mono from Google Fonts
- SoundCloud embeds for mixes
- One [Netlify Function](https://docs.netlify.com/functions/overview/) for event listings
- Hosted on Netlify

## Architecture

The site is static. The only dynamic part is the events list, which comes
from Resident Advisor (RA).

RA has no public API, so `netlify/functions/ra-events.js` queries the same
GraphQL endpoint the ra.co website uses. It runs a fixed query for the
artist's upcoming and past events and returns `{ upcoming, past }`. The
function takes no input (requests with a query string get a 400), so it
can't be used as a general proxy to RA. Complete responses are cached at
Netlify's CDN for an hour; partial ones (RA returned errors) are not cached.

This endpoint is **undocumented and unofficial**: it can change or break
without notice. If it fails, the page falls back to a link to the RA profile.

## Running locally

Requires Node.js 18 or later.

```sh
npx netlify-cli dev
```

This serves the site and the function together at http://localhost:8888.
Any static file server works too (e.g. `python3 -m http.server`), but the
events list will show its fallback because the function won't be available.

## Project structure

```
index.html                      Single page
assets/css/style.css            Styles
assets/js/main.js               Navigation, gallery lightbox, mixes, events
assets/images/                  Photos, logo, mix covers
assets/fonts/                   Self-hosted fonts
assets/press/                   Downloadable press photos
netlify/functions/ra-events.js  Resident Advisor events proxy
```

## Credits

Photos by [@i_ulius](https://www.instagram.com/i_ulius/).

Built with AI assistance (Claude Code).

## License

The source code is released under the [MIT License](LICENSE).

Photos, music, logos and other branding are **not** covered by the license.
They are © JOCHI / their respective owners, all rights reserved.
