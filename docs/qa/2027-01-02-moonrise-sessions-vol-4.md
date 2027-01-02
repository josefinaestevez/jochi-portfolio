# QA: Moonrise Sessions Vol. 4 mix card

**Verdict:** ✅ Ready to deploy. Every automated check passes; real playback is a quick manual check.

## Change

- New first card in `#mixes-list` (track `2468673249`, "Jan '27 · 1h03") with its cover, `moonrise-4.webp`.
- The grid fits five mixes: one row of 5 above 1100px, 3 + 2 from 601px to 1100px, 1 column on phones.
- Browser tests updated for the new count and order.
- Affected: the mixes section and the player. No JavaScript changed.

## Automated checks

| Check                     | Result |
| ------------------------- | ------ |
| Prettier, html-validate   | pass   |
| `scripts/check-assets.sh` | pass   |
| Unit tests (46)           | pass   |
| Browser tests, axe (29)   | pass   |

No type-check or build: the site is served as written. `lychee` and Lighthouse run in CI.

## Test cases

| ID  | Scenario                                                    | Priority  | Type   | Status  |
| --- | ----------------------------------------------------------- | --------- | ------ | ------- |
| T1  | The card opens the player with its title, details and track | must-pass | auto   | pass    |
| T2  | Title, length and track id match the public SoundCloud page | must-pass | auto   | pass    |
| T3  | The track is public and can be embedded                     | must-pass | auto   | pass    |
| T4  | Cards are in the HTML, disabled, without JavaScript         | should    | auto   | pass    |
| T5  | Layout at 375, 768, 1101 and 1280px, no sideways scroll     | should    | auto   | pass    |
| T6  | Switching mixes adds no history                             | should    | auto   | pass    |
| T7  | The real widget plays Vol. 4                                | must-pass | manual | not run |

Skipped: forms, API errors, logged-in states and light mode (none of them apply).

## Bugs found

None.

## Manual checklist

1. Click the Vol. 4 card: the player opens and the mix plays.
