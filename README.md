# Melkite Companion

An installable, offline-first web app for Melkite Greek Catholic parishioners in the Diocese of Newton.

    npm install
    npm run dev       # develop
    npm test
    npm run build
    npm run preview   # serve the build
    npm run deploy    # test, build and publish to https://melkite.deusexlabs.com

It is hosted as a static-assets Cloudflare Worker, set up in `cloudflare.config.ts`. Sign in once with `npx cf auth login`.

## Calendar data

- `content/calendar.json` is imported from melkitetypikon.org. Don't edit it by hand: an import overwrites it.
- `content/corrections.json` holds corrections, which replace the imported values. Each has the `source`, what the value `was`, and what to `set`.

To add a year: `npm run import-calendar -- 2028`. Then run `npm test`: it fails if an imported value no longer matches a correction's `was`. Update the expected day count in `test/calendar.test.ts` too.

A correction reaches phones after the app is rebuilt and redeployed, the next time they open it online.

## Divine Liturgy

`content/divine-liturgy.json` holds the people's parts, copied word for word from the 2009 Common English Translation, with short cues from the clergy's parts. `when` limits a line to `sunday`, `weekday`, or one weekday (1 = Monday). `unless` hides a line when a feast has its own hymn there, and `form` picks one of the three Trisagion hymns.

`content/propers.json` holds the changeable hymns: `resurrection` (the eight tones), `hymns` (by feast), and `schedule` (which days each is sung). Days are `MM-DD` or a number of days from Pascha. For all but Troparia, the first matching line wins. A line with `name` instead of `hymn` is one the sources schedule but whose words are missing; the app says so.

- The words come from the Melkite hymnal, with syllables rejoined. The entrance hymns, "O Never-Failing" and the dates come from the 2009 book. Its entrance hymns that end in "…" are completed with "save us who sing to You: Alleluia."
- Where the two disagree on dates, the 2009 book is followed (the Presentation's Kontakion ends at the leave-taking, not February 9).
- Misprints corrected: "in the named of", "over it's enemies", "hand my touch", "Ressurrection", "strenthen", "strenghthen", "Hosana", "Conquerer".

## Needs review

- A priest or the chancery should check every entry in `corrections.json`.
- February 28, 2027 is not corrected. The ordo prints Hebrews 4:4-14; 5:1-6, and the site has Hebrews 4:14-16; 5:1-6. The ordo's looks like a misprint.
- Get the site owner's permission for the calendar. Until then `public/_headers` asks search engines not to index the app.
- The fasting level comes from the site. The eparchy's three tiers are still needed.
- Confirm the 2009 Liturgy text is still current: its decree approved it until October 31, 2010.
- The communion prayer "O our God, remit, forgive" ends "For Yours in the kingdom" in the book, probably a misprint for "is". It is kept as printed.
- Hymn choices that a priest or cantor should check:
  - On a Sunday inside a fixed feast's octave, the Sunday entrance and communion hymns are shown first and the feast's second.
  - On Sundays the Resurrectional Troparion is left out only on Palm Sunday, Thomas Sunday, Pentecost and fixed feasts of the Lord.
  - The book's "We your servants" is taken to be the hymnal's "Triumphant Leader".
  - The Paschal Kontakion is used through the Sunday of the Blind Man; the book also lists one for each week.
  - The Exaltation of the Cross is treated as a feast of the Lord in the Thanksgiving.
  - The Divine Body is in the book but not in the calendar, so it is left out.
- The screen is always the Liturgy of St. John Chrysostom, even on days when St. Basil's is served.

## Music in the Liturgy

The Music view shows scores under the sung parts.

- `content/liturgy-music.json` lists the melodies for each part. The first is the default. In `content/divine-liturgy.json`, `"music": "part/line"` ties a line of text to it. `"compare": false` skips the check that the score's words match the text.
- `content/scores.json` and `public/music/` are generated, so don't edit them by hand. Default melodies, and those chosen by the tone of the week, are saved for offline use. The rest, in `public/music/more/`, are saved when first opened.

To take in corrected scores (needs Python and `pip install pymupdf`):

    python scripts/import-music.py <to-serve-as-cantor folder> <hymnal PDF>

The fixed parts come from *To Serve As Cantor*, <https://github.com/benyipkly/to-serve-as-cantor>, and the changing hymns from the Melkite hymnal.

For a cantor to check:

- *To Serve As Cantor* is marked "draft: cantor review pending". Its `music.json` has review notes for each score, a few about uncertain notes.
- The simple Ektene response is the score the book titles "Ecumenic Prayer".
- The Prokimenon and Alleluia follow the tone of the week, except on feasts with their own Entrance Hymn and from the first Sunday of Lent to Pentecost. Then no Prokimenon is shown, and the Alleluia is the simple one. Other special Sundays, such as those before Christmas, are not handled.
- There is no music for the Friday and Saturday communion hymns, because the book sets different words, nor for the Creed, the Our Father, the Saturday Kontakion, or the Entrance Hymns of Lazarus Saturday and Thomas Sunday.
