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

## Needs review

- A priest or the chancery should check every entry in `corrections.json`.
- February 28, 2027 is not corrected. The ordo prints Hebrews 4:4-14; 5:1-6, and the site has Hebrews 4:14-16; 5:1-6. The ordo's looks like a misprint.
- Get the site owner's permission for the calendar. Until then `public/_headers` asks search engines not to index the app.
- The fasting level comes from the site. The eparchy's three tiers are still needed.
