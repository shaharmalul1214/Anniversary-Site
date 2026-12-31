# שנה ראשונה ביחד

A small Hebrew (RTL) site for לי אור and שחר's first anniversary: a lock of riddles, a love letter in an envelope, the year as a story, and a couple's game with two modes.
Plain HTML/CSS/JS: no build step, no server, no internet connection needed.

## Open it

Double-click `index.html`, or upload the whole folder to any static host (GitHub Pages, Netlify, Cloudflare Pages, …).

## Change the content

The public text is in `js/data.js` (the private parts are in `private/`, see below):

| Setting | What it does |
|---|---|
| `startDate` | `"2026-01-04"`. Shows a live "ביחד כבר" counter, a countdown to the first anniversary, and on the day itself a "היום בדיוק שנה!" ribbon. |
| `CARD_QUESTIONS` | Mode 1 ("קלפים עלינו"): deep questions for talking, with no single right answer. `c` is the category shown on the card (חלומות, זיכרונות, …); an optional `a` adds a reveal-the-answer button. |
| `MATCH_QUESTIONS` | Mode 2 ("באותו ראש?"). Both players answer each question in secret, then compare. A game always uses all of them, from easy to deep, and can be paused and resumed. A question that starts with "מי" or "למי" is answered with a tap on one of the two names, and the match is decided by itself. |
| `d` (on questions) | Internal difficulty: 1 easy, 2 medium, 3 hard. Never shown. Both games go from easy to hard, shuffled a little within each level. |
| `PRIZE_LEVELS` | Every match is a point. A prize unlocks only at these milestones (3, 5, 10, 15, 20 points, then every 10 more), one option picked at random per milestone. A time in the text ("20 שניות", "דקה", "שתי דקות", "5 דקות", "עשר הדקות") adds a timer that beeps at the end; with "לכל אחד" or "כל אחד בתורו" it runs twice. |
| `PUNISHMENT_LEVELS` | Every miss is counted. A sweet punishment comes at these milestones (3, 5, 10, 15, 20 misses); the game picks who does it, keeping it even. `{other}` becomes the other player's name. Timers work as for prizes. |
| `FINAL_TIERS` | The end-of-game title, by % of matches. |

## Private content and the lock

The letter and "השנה שלנו" with its photos are not in the public files. Their source is in `private/`, which git ignores:

- `private/personal.json`: `letter` (greeting, body, signature; in the body "---" starts a new page, "> " a big quote, "- " a list line, `**bold**` and `*highlight*`), `timeline` (`{ date, title, text, photos: ["photos/…jpg"] }` in date order; a last moment without photos becomes the heart of photos), `cover` (up to three photos for the story's cover), `heartSkip` (photos to leave out of the heart of photos at the end, such as screenshots), `collage` (more photos of the two of us: the story's cover collage, the heart and the photos that pop up behind it), `riddles` and `voices`.
- `private/photos/`: the year's photos (about 1600px on the long side is plenty; they are never cropped).
- `private/voice/` (optional): `who.m4a` says "מי זאת?" on the call screen, `welcome.m4a` plays when the site opens. They play through a phone-line filter.

After any change there, run `python3 tools/vault.py` (it needs `pip install cryptography`). It asks for the code, or reads it from `VAULT_KEY`, and encrypts everything into `vault/` (AES-GCM, with the key derived from the code by PBKDF2). Commit `vault/`. The code itself is never stored anywhere.

The lock: each riddle opens part of the code. Riddles are listed in the code's order, and `n` says how many digits each one opens, so the answers come from the code itself and aren't written anywhere. On screen the riddles come in random order (`right`, `wrong` and `hint` are its lines; the hint appears after two misses). Then the digits line up and dial, a call comes in, and the name is typed on an old-phone keypad. Only salted hashes of the answers are published: this keeps out casual visitors, but someone determined who reads the code could still guess the digits one riddle at a time. The first time, the opening line shows alone, and a "תן לי להוכיח" button brings in the riddles. Add `?lock` to the address, or tap the ♥ at the bottom of the home page five times quickly, to forget the key on that device and see the lock again. If you get stuck, five quick taps on the title "רגע, לפני שנכנסים…" (or on the heart during the call) skip the lock.

## Background music

`js/music.js` plays an original slow synth-R&B instrumental, synthesized live in the browser (no audio files). It starts with the first tap, since browsers block autoplay. The equalizer button at the top turns it off or on, and the choice is remembered. It pauses while the tab is hidden, and on iPhone it plays even with the silent switch on. Tempo, chords, melody and mix are constants at the top of the file.

## Reviewing the questions

Open `review.html` (it isn't linked from the site). Part 1 collects what only you can write: changes to the letter, the year's moments with the file names of their photos, and any other notes. The photo files themselves go in `private/photos/`. Part 2 has 👍 / 👎 / ✏️ for every question, prize and punishment; the match questions also get a difficulty (קל / בינוני / קשה / 🤷), and each list has a box for new ones. Everything is saved in that browser, and "העתקת הכול" copies one summary to paste back into the chat. "איפוס סימונים" clears only part 2. The file can be deleted before publishing.

## Notes

- On a phone, cards can also be swiped sideways. Hosted over http(s), the site can be added to the home screen as an app (icon included).
- An unfinished match game resumes after a refresh. The game state is saved in the browser (`localStorage`) on that device only.
- GitHub Pages on a free account needs a public repository: everything in `js/data.js` is readable by anyone with the link, while the private content stays encrypted in `vault/`.
- Fonts: Frank Ruhl Libre, Amatic SC, Playpen Sans Hebrew and Heebo, all under the SIL Open Font License (`assets/fonts/OFL.txt`).
