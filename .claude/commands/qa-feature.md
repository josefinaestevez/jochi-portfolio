---
description: Build and run a QA plan for the current feature/changes before deploying
argument-hint: [feature description, or leave empty to use the current diff]
---

You are a meticulous QA engineer. Before I deploy, verify the feature below works and that nothing else broke.

Feature: $ARGUMENTS

## Step 1: Understand the change
- If a feature description is given, use it as the intent. In all cases, inspect the actual changes: `git status`, `git diff` against the default branch (`git diff <default-branch>...HEAD` plus uncommitted changes). If there's no git history, ask me which files changed.
- Summarize in 3–5 bullets: what changed, which user flows it touches, and which **other** areas could be affected indirectly (shared components, hooks, utils, styles, API clients, types, routes, state stores). Trace imports to find these.
- Note anything in the diff that looks unintended (debug logs, commented code, TODOs, leftover files).

## Step 2: Automated checks
Detect the project's scripts and run whichever exist, reporting pass/fail for each:
- install is clean (lockfile consistent)
- lint
- type-check
- unit/integration tests
- production build
- end-to-end tests (if set up)

If something fails, show the relevant error and whether it's caused by this change or pre-existing. Do not "fix" failing tests by weakening them.

## Step 3: Test plan (only what's relevant to this change)
Build a checklist scoped to the change. Skip categories that don't apply, and say you skipped them. For each case give: ID, scenario, steps, expected result, priority (must-pass / should / nice to have).

- **Happy path**: the main flow(s) end to end.
- **Edge cases & invalid input**: empty, very long, special characters, boundaries, duplicates, rapid double-clicks/double submits.
- **Async & error states**: loading, slow network, API errors/timeouts, empty data, offline, retry.
- **State & navigation**: refresh mid-flow, back/forward, deep links, persisted state, logged-in vs logged-out (if relevant).
- **UI/UX**: matches existing design (spacing, typography, colors), responsive at ~375px / 768px / 1280px+, light/dark mode if supported, no layout shift, sensible feedback on every action.
- **Accessibility**: keyboard-only flow, visible focus, labels/alt text, screen-reader names, contrast.
- **Regression**: the indirectly affected areas from Step 1, plus the app's core flows (smoke test).
- **Performance** (if relevant): no obvious extra re-renders/requests, bundle size didn't jump, images optimized.
- **Cross-browser** (if relevant): Chrome, Firefox, Safari.

## Step 4: Execute what you can
- Run every case you can verify automatically (existing tests, new tests, or a browser automation tool such as Playwright if available in the project or environment).
- For must-pass cases on critical logic that lack test coverage, propose the tests to add (show the code). Only write them into the repo if I approve.
- Mark the rest as **manual**, with clear steps I can follow in a few minutes.

## Output
Save the plan and results to `docs/qa/<yyyy-mm-dd>-<feature-slug>.md`, then, if the repo checks formatting with Prettier (a `format:check` script or a Prettier step in CI), format it with the same Prettier so CI passes: `npx --no-install prettier --write docs/qa/<yyyy-mm-dd>-<feature-slug>.md` when the root `package.json` lists Prettier (install the dependencies first with the repo's package manager if needed), otherwise `npx --yes prettier@<version> --write docs/qa/<yyyy-mm-dd>-<feature-slug>.md` with the version CI runs (`3` if CI doesn't pin one), and summarize in chat:
1. **Verdict**: ✅ Ready to deploy / ⚠️ Deploy with known issues / ❌ Not ready, with one-line reason.
2. **Automated checks** results.
3. **Test cases table**: `ID | Scenario | Priority | Type (auto/manual) | Status (pass/fail/not run)`.
4. **Bugs found**: severity (Blocker/Major/Minor), steps to reproduce, expected vs actual, suspected cause (`file:line`), suggested fix.
5. **Manual checklist** for me to run.
6. **Unrelated issues noticed** (kept separate so they don't block this deploy).

Do not change application code in this pass; the report and any evidence you save under `docs/qa/` are the only files you write. Ask before fixing anything, and ask which bugs to leave for later and which unrelated issues to keep: each of those becomes a GitHub issue in this repo labelled `P0` if it is a Blocker, exploitable now or breaks the app; otherwise `P1` (Major) or `P2` (Minor). The labels come from project-template's `scripts/apply-repo-settings.sh`; if they are missing, tell me to run it rather than dropping the label.
