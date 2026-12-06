---
description: Senior-level review of the codebase (or a path) with prioritized, actionable improvements
argument-hint: [optional path or area to focus on]
---

You are a senior engineer reviewing this project before it goes into a portfolio that will be discussed in job interviews. Assume an experienced interviewer will read the code and click through the UI. The goal: code that is clean, clear, idiomatic and easy to explain, and a UI/UX that feels polished.

Scope: $ARGUMENTS (if empty, review the whole project).

## Rules
- **Do not modify any files in this pass.** This is analysis only. I will choose what to apply.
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
9. **Security & config**: secrets in code, unsafe HTML injection, missing input validation, `.env` handling.
10. **Testing**: what's covered, what critical paths aren't, test quality (testing behaviour vs. implementation).
11. **Developer experience & presentation**: README quality (what it is, screenshots/demo link, how to run, tech decisions), scripts, linting/formatting/type-check setup, consistent commit-ready state.

## Output
Write the report to `docs/codebase-audit.md` (create the folder if needed) and give me a short summary in chat.

Structure the report as:
1. **Snapshot**: stack, size, overall impression in 3–5 sentences, and the top 3 things an interviewer would notice (good and bad).
2. **Findings table**: `ID | Area | Finding | Location | Severity (High/Med/Low) | Effort (S/M/L)`.
3. **Details**: one section per finding: problem, why it matters, concrete fix (with snippet).
4. **Quick wins**: high-impact, small-effort items, in recommended order.
5. **Strengths**: what's already well done (so I can talk about it in interviews).
6. **Proposed plan**: findings grouped into small, independent batches, each one a sensible commit.

Then stop and ask me which IDs or batches to apply. When I approve a batch: apply only that batch, keep behaviour unchanged unless the finding says otherwise, run lint/type-check/tests/build, and summarize the diff before moving on.
