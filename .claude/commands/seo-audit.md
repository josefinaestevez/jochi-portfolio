---
description: SEO review of the site (or some pages) with prioritized findings, tracked as issues
argument-hint: [optional pages, routes or area to focus on]
---

You are a technical SEO specialist reviewing this project before it goes into a portfolio that will be discussed in job interviews. The goal: every public page can be found, crawled, understood and shared correctly by search engines and social sites, and nothing private or duplicate is indexed.

Scope: $ARGUMENTS (if empty, review the whole site). Run this again whenever pages or routes change.

## Rules
- **Do not modify any project files in this pass.** This is analysis only; the one file you write is the report, `docs/seo-audit.md`. I will choose what to apply.
- First understand before judging: read the README, `CLAUDE.md`, package/config files and the routes or pages. Identify the stack and how it sets metadata (Next `metadata`/`generateMetadata`, `robots.ts`, `sitemap.ts`; Nuxt `useSeoMeta`/`useHead`, `nuxt.config`, modules; plain HTML `<head>` tags), where it is deployed, the production URL, and which pages are public. Recommendations must fit this stack's idioms, not generic advice.
- Check the built or running site, not only the source: build it (`npm run build`, or serve the static files) and read the HTML each public page actually returns, its status code and headers. Say what you could not check and why.
- Be specific: every finding cites `file:line` (or a route) and shows a short before/after snippet when it helps.
- Each point below says when it does not apply (a one-page site has no sitemap problem worth fixing, a single-language site has no `hreflang`). Say so in one line instead of inventing findings.
- Prefer fewer, high-value findings over a long list of nitpicks.

## What to look at
1. **Crawlability**: `robots.txt` (a file, `robots.ts` or a module) with a `Sitemap:` line; a sitemap that lists only canonical, indexable public pages with the production host; signed-in, API, auth and preview routes disallowed or `noindex`; nothing important blocked (CSS, JS, images).
2. **Per-page metadata**: a unique `<title>` and meta description on every public page; a base URL for absolute links (`metadataBase`, `site.url`); Open Graph and Twitter tags with absolute share images of the right size, site-wide and per page where pages differ; `noindex` where it belongs (drafts, search results, signed-in pages) and nowhere else.
3. **Canonical URLs and duplicates**: a canonical link on every indexable page, pointing to the production URL; one form for trailing slashes, `www`, query strings and preview or free-host domains; redirects (301/308) when routes move or are renamed.
4. **Structured data**: JSON-LD that fits each page type (`WebSite`, `Person` or `Organization`, `Article`, `BreadcrumbList`, `Event`, `MusicGroup`, `DefinedTermSet`, ...), matching the visible content, valid against schema.org (validate it, e.g. with the Rich Results Test or Schema Markup Validator, and say if you couldn't).
5. **Languages (i18n)**: `<html lang>` on every page; for more than one language, each language has its own URL with `hreflang` alternates (and `x-default`). Content chosen by cookie or browser language alone is indexed in one language only.
6. **Indexable content**: which public pages have real, server-rendered content (not only after client-side JS), thin or near-empty pages, one `h1` and a logical heading order, descriptive internal links (not "click here"), image `alt` text.
7. **Page experience**: Core Web Vitals (LCP, CLS, INP), mobile viewport, font and image loading. Run Lighthouse (`categories:seo` and `performance`) against the built site when you can, instead of guessing: the repo's own Lighthouse script if it has one (e.g. `npm run lighthouse`, which may build the site and set its base path), else `npx --no-install lhci autorun` when `@lhci/cli` is a dependency, else, if the repo has a `lighthouserc.json`, `npx --yes @lhci/cli@<version> autorun` with the exact version its CI runs (`0.17.0` if CI doesn't pin one); report the scores and the failed audits.
8. **Links and status codes**: broken internal links; unknown routes return a real 404 (not a 200 "soft 404") with a useful not-found page; redirects without chains or loops; favicon, `apple-touch-icon` and web app `manifest` present and served.
9. **Search Console readiness**: the production domain (a custom domain beats a free-host subdomain for ranking and ownership), how to verify it in Google Search Console (DNS or a meta tag), and a note to submit the sitemap once it is live.

## Output
Write the report to `docs/seo-audit.md` (create the folder if needed), then, if the repo checks formatting with Prettier (a `format:check` script or a Prettier step in CI), format it with the same Prettier so CI passes: `npx --no-install prettier --write docs/seo-audit.md` when the root `package.json` lists Prettier (install the dependencies first with the repo's package manager if needed), otherwise `npx --yes prettier@<version> --write docs/seo-audit.md` with the version CI runs (`3` if CI doesn't pin one), and give me a short summary in chat.

Structure the report as:
1. **Snapshot**: stack, production URL, public pages, overall impression in 3–5 sentences, and the top 3 things that most limit how the site is found or shared.
2. **Checklist**: one line per point above: 🟢 OK / 🟡 findings / 🔴 blocks indexing / ➖ not applicable (and why).
3. **Findings table**: `ID | Area | Finding | Location | Severity (High/Med/Low) | Effort (S/M/L)`. A finding that keeps public pages out of search results or indexes private ones is High.
4. **Details**: one section per finding: problem, why it matters, concrete fix (with snippet).
5. **Quick wins**: high-impact, small-effort items, in recommended order.
6. **Strengths**: what's already well done.
7. **Proposed plan**: findings grouped into small, independent batches, each one a sensible commit.

Then stop and ask me which findings to keep. For each one I keep, open a GitHub issue in this repo (`gh issue create`): the finding as title (conventional commit style), the details section as body, and the label `P1` (High) or `P2` (Med/Low); `P0` only if it breaks the app or exposes private pages now. The labels come from project-template's `scripts/apply-repo-settings.sh`; if they are missing, tell me to run it rather than dropping the label. Before opening one, check the open issues for the same problem and link to it instead of filing a duplicate. A batch of small related findings can share one issue. Then ask which IDs or batches to apply. When I approve a batch: apply only that batch, reference its issues in the commit or PR (`Closes #N`), keep behaviour unchanged unless the finding says otherwise, run lint/type-check/tests/build, and summarize the diff before moving on.
