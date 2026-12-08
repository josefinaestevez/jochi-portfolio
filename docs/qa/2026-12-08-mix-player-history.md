# QA: mix player and browser history (PR #77)

**Verdict:** ⚠️ Deploy with known issues. Back works and the change passes every check; Safari is untested.

## Change

- The player frame is navigated with `location.replace()`, so mixes add no history.
- The frame is blanked on page load, so a restored mix does not stay in the closed player.
- `allow` names the SoundCloud origin, because the frame has no `src` attribute.
- Affected: opening, switching and closing mixes; Back, forward and reload. Other changes are tests and docs.

## Automated checks

| Check                           | Result |
| ------------------------------- | ------ |
| Prettier, html-validate, lychee | pass   |
| `scripts/check-assets.sh`       | pass   |
| Unit tests (41)                 | pass   |
| Browser tests and axe (22)      | pass   |

No type-check or build: the site is served as written.

## Test cases

Stubbed widget unless noted. C = Chromium, F = Firefox (headless, macOS).

| ID  | Scenario                                         | Priority  | Type   | Status          |
| --- | ------------------------------------------------ | --------- | ------ | --------------- |
| T1  | Switching mixes and closing adds no history      | must-pass | auto   | pass C, F       |
| T2  | Back leaves the page; forward returns blank      | must-pass | auto   | pass C, F       |
| T3  | Returning with the player open leaves it blank   | must-pass | auto   | pass C, F       |
| T4  | Reload with the player open leaves it blank      | should    | auto   | pass C, F       |
| T5  | Reopening within the 350 ms close delay          | should    | auto   | pass C, F       |
| T6  | Keyboard open and close returns focus to the mix | should    | auto   | pass C, F       |
| T7  | No overflow with the player open (375/768/1280)  | should    | auto   | pass C, F       |
| T8  | No console errors                                | should    | auto   | pass C, F       |
| T9  | Real SoundCloud widget starts playing on click   | must-pass | auto   | pass C          |
| T10 | Real widget in Firefox                           | should    | manual | not run (below) |
| T11 | Safari on macOS and iPhone                       | must-pass | manual | not run         |

T10: headless Firefox loads the widget but requests no audio, on this branch and on `main` alike.

Skipped: forms, API errors, logged-in states and light mode (none of them apply).

## Bugs found

**Minor: the restored mix is still requested before it is blanked.** Play a mix, go to another page, press Back. The
browser restores the frame and requests the widget with `auto_play=true`; `main.js` blanks it when it runs
(`assets/js/main.js`, `loadPlayer("about:blank")`). With `main.js` delayed 2 s: one widget request, then blank.
Whether audio is heard in that gap is not verified. If `main.js` fails to load, the mix stays loaded. Same before this
change, where it was never blanked. Possible fix: create the iframe on first play.

## Manual checklist

1. Safari, Mac and iPhone: play a mix. It should start, or start with one tap on the widget's play button.
2. Play two more mixes, close the player, press Back: you leave the site in one step.
3. Play a mix, open an external link in the same tab, press Back: no audio.

## Unrelated

WebKit could not be run: Playwright's build for this macOS version is frozen and hung.
