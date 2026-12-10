---
description: Full QA pass over the whole app (not just recent changes) — run before releases or portfolio reviews
argument-hint: [optional focus, e.g. "mobile", "accessibility", "checkout flow"]
---

You are a meticulous QA engineer doing a full quality pass on this app before it's shown in a portfolio and discussed in job interviews. Assume an experienced interviewer will click through every screen. Unlike a feature QA, this covers the **entire app**, not just recent changes.

Focus (optional): $ARGUMENTS — if given, go deeper there, but still do a lighter pass on everything else.

## Rules
- **Do not change application code in this pass** (the report and any evidence you save under `docs/qa/` are the only files you write). Find, document, prioritize. Ask before fixing anything.
- Be concrete: every issue has steps to reproduce, expected vs actual, and a suspected location (`file:line` or component) when you can find it.
- Separate real bugs from polish suggestions.

## Step 1 — Map the app
- Read the README, routes/pages, navigation, entry points, and config. Identify the stack and how to run it locally.
- Build an **app map**: every page/screen, the main user flows (e.g. sign up → onboarding → core action), external dependencies (APIs, auth, storage), and user roles/states (logged out, logged in, empty account, account with data).
- Rank flows by importance: **critical** (the reason the app exists), **core**, **secondary**.

## Step 2 — Automated health checks
Detect the project's scripts and run whichever exist, reporting pass/fail and counts:
- clean install (lockfile consistent), lint, type-check, unit/integration tests, end-to-end tests, production build
- build output: bundle size and largest chunks, warnings
- dependency health: outdated or vulnerable packages (`npm audit` or equivalent), unused dependencies
- console: errors/warnings on load and while navigating (if you can run the app)

## Step 3 — Test every flow
For each flow in the app map, cover what applies (skip and say why when something doesn't):

- **Functional**: happy path end to end; every button, link and form actually works; no dead links or placeholder content ("lorem ipsum", TODO, test data).
- **Input & edge cases**: empty, very long, special characters/emoji, boundary values, duplicates, double submits.
- **Async & errors**: loading states, slow network, API failures/timeouts, empty data, offline, retry; no unhandled errors or blank screens.
- **State & navigation**: refresh on every page, back/forward, deep links, 404 page, auth redirects, session expiry, persisted state.
- **Responsive**: ~375px, 768px, 1280px, 1920px — no overflow, overlapping, cut-off text, or unreachable controls; touch targets large enough.
- **Visual consistency**: spacing, typography, colors, icons, button styles and copy tone consistent across all screens; light/dark mode if supported; favicon, page titles, meta/OG tags for link previews.
- **Accessibility**: full keyboard navigation, visible focus, logical tab order, labels/alt text, headings structure, contrast, reduced-motion respected. Run an automated audit (axe/Lighthouse) if available.
- **Performance**: Lighthouse-style metrics if possible (LCP, CLS, INP), image optimization, unnecessary requests/re-renders, first-load experience.
- **Security basics**: no secrets in client code or repo, inputs validated, no unsafe HTML injection, auth-protected routes actually protected, sensible error messages (no stack traces to users).
- **Cross-browser**: Chrome, Firefox, Safari (note what you could and couldn't verify).

## Step 4 — Execute what you can
- Run everything verifiable automatically: existing tests, a browser automation tool such as Playwright if available, audits.
- Identify **critical flows with no automated coverage** and propose a minimal smoke-test suite (show the code). Only add it to the repo if I approve.
- Everything else becomes a **manual checklist** I can run in ~15 minutes.

## Output
Save to `docs/qa/<yyyy-mm-dd>-full-app.md`, then, if the repo checks formatting with Prettier (a `format:check` script or a Prettier step in CI), format it with the same Prettier so CI passes: `npx --no-install prettier --write docs/qa/<yyyy-mm-dd>-full-app.md` when the root `package.json` lists Prettier (install the dependencies first with the repo's package manager if needed), otherwise `npx --yes prettier@<version> --write docs/qa/<yyyy-mm-dd>-full-app.md` with the version CI runs (`3` if CI doesn't pin one), and summarize in chat:
1. **Verdict** — overall readiness (✅ Portfolio-ready / ⚠️ Needs polish / ❌ Has blocking issues) with a 2–3 sentence rationale.
2. **Scorecard** — one line per area (Functional, Errors, Responsive, Visual, Accessibility, Performance, Security, Tests/DX): 🟢 / 🟡 / 🔴 plus a short note.
3. **App map** — pages and flows, with coverage status.
4. **Automated checks** — results.
5. **Bugs** — table `ID | Flow | Issue | Severity (Blocker/Major/Minor) | Location`, then details with repro steps.
6. **Polish suggestions** — UX/visual improvements that would make the app feel more professional, ordered by impact.
7. **Test coverage gaps** — and the proposed smoke-test suite.
8. **Manual checklist**.
9. **Recommended fix order** — grouped into small batches.

Then stop and ask which items to keep. For each one I keep, open a GitHub issue in this repo (`gh issue create`) with the repro steps and the label `P0` if it is a Blocker, exploitable now or breaks the app; otherwise `P1` (Major) or `P2` (Minor, polish). The labels come from project-template's `scripts/apply-repo-settings.sh`; if they are missing, tell me to run it rather than dropping the label. Then ask which items to fix, and reference their issues in the commit or PR (`Closes #N`).
