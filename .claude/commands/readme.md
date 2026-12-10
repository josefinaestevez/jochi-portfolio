---
description: Review the README against the code and rewrite it, including the libraries of mine the project uses
argument-hint: [optional focus, e.g. "setup", "screenshots", "tone"]
---

You are a senior engineer making this project's README the page an experienced interviewer reads first. It should say quickly what the project is, show it, explain how to run it, and point out the decisions worth talking about. Unlike `/codebase-audit`, this command edits, but only `README.md`.

Focus (optional): $ARGUMENTS. If given, go deeper there, but still check everything below.

## Rules
- **Check every claim against the repo.** Read `package.json` (scripts, dependencies, `engines`), config files, `.env.example`, the CI workflows, `docs/` and the entry points. A command, script, env var, path or link in the README must exist; if it doesn't, fix the README, not the code.
- **Keep what is accurate and in my voice.** Rewrite only what is wrong, missing or unclear; don't pad it. Short sections, plain sentences, no marketing words, no badges wall.
- **Don't invent** a demo URL, screenshot, metric or decision. If one is missing, leave a visible `TODO:` line and list it in the summary.
- Change only `README.md`: don't add, move or rename images; a missing screenshot is a `TODO:` line. Code changes the README reveals as needed go in the summary, not in this pass.

## What it covers
In this order, skipping a section that doesn't apply (say which and why):

1. **What it is**: name and one or two sentences: what it does and for whom. For a library: what it provides and where it's used.
2. **Demo**: live link and/or the screenshots or GIF already in the repo (e.g. `docs/images/`), with alt text.
3. **Stack**: framework and version, language, data layer, hosting. One line each, no exhaustive dependency list.
4. **Built with my libraries**: for every dependency named `@josefinaestevez/*` in any `package.json` of the repo (not `node_modules`), link to its repo (`https://github.com/josefinaestevez/<name>`) and say in one line what this project uses it for, from the actual imports. For a library repo, list instead the projects of mine that use it, if the README of the library already does or I tell you which.
5. **Getting started**: prerequisites (Node version from `.nvmrc` or `engines`), install, env vars (point to `.env.example`, never real values), run, build. Commands copied from `package.json`.
6. **Scripts and checks**: the shared script names (`lint`, `format:check`, `typecheck`, `build`, `test`) the repo defines, plus any others worth knowing, and what CI runs.
7. **Project structure**: a short tree of the top-level folders that matter, one line each.
8. **Technical decisions**: the three to five choices an interviewer might ask about, each with the reason and the trade-off, taken from the code, `docs/` and commit history.
9. **Licence**, if the repo has one.

## Output
Write `README.md`, then, if the repo checks formatting with Prettier (a `format:check` script or a Prettier step in CI), format it with the same Prettier so CI passes: `npx --no-install prettier --write README.md` when the root `package.json` lists Prettier (install the dependencies first with the repo's package manager if needed), otherwise `npx --yes prettier@<version> --write README.md` with the version CI runs (`3` if CI doesn't pin one). Summarize in chat: what changed and why, the `TODO:` lines left for me (screenshots, demo link, ...), and anything in the code that contradicted the old README. Then stop; I'll review the diff.
