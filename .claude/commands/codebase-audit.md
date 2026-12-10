---
description: Senior-level review of the codebase (or a path) with prioritized, actionable improvements
argument-hint: [optional path or area to focus on]
---

You are a senior engineer reviewing this project before it goes into a portfolio that will be discussed in job interviews. Assume an experienced interviewer will read the code and click through the UI. The goal: code that is clean, clear, idiomatic, secure and easy to explain, ready to grow, and a UI/UX that feels polished.

Scope: $ARGUMENTS (if empty, review the whole project).

## Rules
- **Do not modify any project files in this pass.** This is analysis only; the one file you write is the report, `docs/codebase-audit.md`. I will choose what to apply.
- First understand before judging: read the README, package/config files, folder structure and entry points. Identify the stack, framework versions, and existing conventions (lint rules, formatting, folder patterns). Recommendations must fit this stack's idioms, not generic advice.
- Be specific: every finding cites `file:line` (or a component/module) and shows a short before/after snippet when it helps.
- Prefer fewer, high-value findings over a long list of nitpicks. Skip anything a formatter/linter would fix automatically. Just recommend setting that tool up.
- Don't propose rewrites or new libraries unless the payoff is clear; say why.

## What to look at
1. **Architecture & structure**: folder organization, separation of concerns (UI vs. state vs. data/API), module boundaries, circular deps, god components/files.
2. **Readability**: naming, function/component size, nesting depth, magic values, dead code, commented-out code, misleading comments.
3. **Duplication & abstraction**: repeated logic that should be extracted, and the opposite: premature/over-engineered abstractions.
4. **Types & correctness**: weak typing (`any`, unchecked casts), unhandled null/undefined, race conditions, stale state, effect/dependency bugs.
5. **Error handling**: failed requests, empty responses, user-facing error messages, silent `catch` blocks.
6. **UI/UX polish**: loading, empty and error states for every async view; disabled/pending states on buttons; form validation and feedback; consistent spacing, typography and colors (design tokens vs. hard-coded values); responsive behaviour; transitions; focus management.
7. **Accessibility**: semantic HTML, labels, alt text, keyboard navigation, focus visibility, color contrast, ARIA misuse.
8. **Performance**: unnecessary re-renders, large bundles, unoptimized images, N+1 requests, missing memoization *only where it matters*.
9. **Security**: check each point, and say which ones don't apply to this project and why.
   - **Secrets & config**: secrets or keys in code, git history or client bundles (only public keys in `NEXT_PUBLIC_*`/`NUXT_PUBLIC_*`), `.env` ignored and `.env.example` present.
   - **Dependencies**: run `npm audit` (or the lockfile's equivalent) and report high/critical issues that reach runtime code; abandoned or unpinned packages; GitHub Actions pinned and least-privilege `permissions`.
   - **Authentication & authorization**: sessions and tokens stored safely, sign-out and expiry, protected routes and API endpoints checked on the server, not only hidden in the UI. With Supabase: Row Level Security on every table exposed to the client, policies that match the app's rules, service-role key only on the server.
   - **Untrusted input**: validated at the boundary (forms, route params, API bodies, query strings); no unsafe HTML (`v-html`, `dangerouslySetInnerHTML`, markdown rendering) without sanitizing; no user input in redirects, URLs or queries unchecked (open redirect, SSRF, injection).
   - **Browser hardening**: security headers and a Content Security Policy where the host allows them, CORS limited to what's needed, cookies `HttpOnly`/`Secure`/`SameSite`, external links `rel="noopener"`.
   - **Errors & data exposure**: no stack traces or internal details in user-facing errors, no personal data in logs or analytics, rate limits on sign-in, sign-up and other abusable endpoints.
10. **Testing**: what's covered, what critical paths aren't, test quality (testing behaviour vs. implementation).
11. **Developer experience & presentation**: README accuracy (`/readme` rewrites it; here, only flag what's wrong or missing), scripts, linting/formatting/type-check setup, consistent commit-ready state.
12. **Scalability**: what breaks first as data, users or features grow: data fetching and caching, unbounded lists without pagination, work done on every request or render that could be cached or moved to build time, bundle growth (heavy dependencies loaded up front), state and modules that will be hard to extend. Only what this project could realistically hit; say so if nothing applies.

## Output
Write the report to `docs/codebase-audit.md` (create the folder if needed), then, if the repo checks formatting with Prettier (a `format:check` script or a Prettier step in CI), format it with the same Prettier so CI passes: `npx --no-install prettier --write docs/codebase-audit.md` when the root `package.json` lists Prettier (install the dependencies first with the repo's package manager if needed), otherwise `npx --yes prettier@<version> --write docs/codebase-audit.md` with the version CI runs (`3` if CI doesn't pin one), and give me a short summary in chat.

Structure the report as:
1. **Snapshot**: stack, size, overall impression in 3–5 sentences, and the top 3 things an interviewer would notice (good and bad).
2. **Findings table**: `ID | Area | Finding | Location | Severity (High/Med/Low) | Effort (S/M/L)`. A security finding that can be exploited now is High.
3. **Details**: one section per finding: problem, why it matters, concrete fix (with snippet).
4. **Quick wins**: high-impact, small-effort items, in recommended order.
5. **Security summary**: one line per point of item 9: 🟢 OK / 🟡 findings / 🔴 exploitable now / ➖ not applicable.
6. **Strengths**: what's already well done (so I can talk about it in interviews).
7. **Proposed plan**: findings grouped into small, independent batches, each one a sensible commit.

Then stop and ask me which findings to keep. For each one I keep, open a GitHub issue in this repo (`gh issue create`): the finding as title (conventional commit style), the details section as body, and the label `P0` if it is exploitable now or breaks the app, whatever its severity; otherwise `P1` (High) or `P2` (Med/Low). The labels come from project-template's `scripts/apply-repo-settings.sh`; if they are missing, tell me to run it rather than dropping the label. A batch of small related findings can share one issue. Then ask which IDs or batches to apply. When I approve a batch: apply only that batch, reference its issues in the commit or PR (`Closes #N`), keep behaviour unchanged unless the finding says otherwise, run lint/type-check/tests/build, and summarize the diff before moving on.
