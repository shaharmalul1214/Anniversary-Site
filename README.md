# שנה ראשונה ביחד

A small Hebrew (RTL) site for לי אור and שחר's first anniversary: a love letter in an envelope and a couple's game with two modes.
Plain HTML/CSS/JS: no build step, no server, no internet connection needed.

## Open it

Double-click `index.html`, or upload the whole folder to any static host (GitHub Pages, Netlify, Cloudflare Pages, …).

## Change the content

All the text is in `js/data.js`:

| Setting | What it does |
|---|---|
| `startDate` | `"2026-01-04"`. Shows a live "ביחד כבר" counter, a countdown to the first anniversary, and on the day itself a "היום בדיוק שנה!" ribbon. |
| `letter` | The letter inside the envelope. `letter: null` hides the envelope. |
| `CARD_QUESTIONS` | Mode 1 ("קלפים עלינו"): deep questions for talking, with no single right answer. `c` is the category shown on the card (חלומות, זיכרונות, …); an optional `a` adds a reveal-the-answer button. |
| `MATCH_QUESTIONS` | Mode 2 ("באותו ראש?"). Both players answer each question in secret, then compare. A game always uses all of them, from easy to deep, and can be paused and resumed. |
| `d` (on questions) | Internal difficulty: 1 easy, 2 medium, 3 hard. Never shown. Cards go from easy to hard; a match game picks about 40% easy, 35% medium, 25% hard and asks them in that order. |
| `PRIZE_LEVELS` | Every match is a point. A prize unlocks only at these milestones (3, 5, 10, 15, 20 points, then every 10 more), one option picked at random per milestone. |
| `PUNISHMENT_LEVELS` | Every miss is counted. A sweet punishment comes at these milestones (3, 5, 10, 15, 20 misses); the game picks who does it, keeping it even. `{other}` becomes the other player's name. |
| `FINAL_TIERS` | The end-of-game title, by % of matches. |
| `REASONS` | "סיבות לאהוב אותך": one reason per note in the jar. |
| `TIMELINE` | "השנה שלנו", shown as a story (one moment per screen; tap or swipe to move on, tap a photo to see it whole): `{ date, title, text, photos: ["photos/…jpg"] }` in date order; `YEAR_COVER` picks the (up to three) photos on its cover. `text` can be a list of paragraphs, and `*words*` show in bold. Photos go in `photos/` (about 1600px on the long side is plenty); photos are never cropped: each keeps its own shape, very tall ones get a narrower frame, and tapping opens the whole photo. |

## Background music

`js/music.js` plays an original slow synth-R&B instrumental, synthesized live in the browser (no audio files). It starts with the first tap, since browsers block autoplay. The equalizer button at the top turns it off or on, and the choice is remembered. It pauses while the tab is hidden, and on iPhone it plays even with the silent switch on. Tempo, chords, melody and mix are constants at the top of the file.

## Reviewing the questions

Open `review.html` (it isn't linked from the site). Part 1 collects what only you can write: changes to the letter (it can load the letter that's on the site; in data.js, "---" starts a new page of the letter, "> " a big quote, "- " a list line, `**bold**` and `*highlight*`), the reasons, the year's moments with the file names of their photos, the scratch-card gift, and any other notes. The photo files themselves go in `photos/`. Part 2 has 👍 / 👎 / ✏️ for every question, prize and punishment; the match questions also get a difficulty (קל / בינוני / קשה / 🤷), and each list has a box for new ones. Everything is saved in that browser, and "העתקת הכול" copies one summary to paste back into the chat. "איפוס סימונים" clears only part 2. The file can be deleted before publishing.

## Notes

- On a phone, cards can also be swiped sideways. Hosted over http(s), the site can be added to the home screen as an app (icon included).
- An unfinished match game resumes after a refresh. The game state is saved in the browser (`localStorage`) on that device only.
- GitHub Pages on a free account needs a public repository, so anyone with the link could read the letter.
- Fonts: Frank Ruhl Libre, Amatic SC, Playpen Sans Hebrew and Heebo, all under the SIL Open Font License (`assets/fonts/OFL.txt`).
