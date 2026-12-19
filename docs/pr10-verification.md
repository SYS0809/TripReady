# PR follow-up verification

## Free-tier preflight

Confirm that the actual accounts behind the test credentials are on the free plan and have enough remaining quota. The Vercel Hobby label does not establish the providers' billing tiers. Never paste credentials into chat, issues, or commands saved in history.

- [Groq published limits](https://console.groq.com/docs/rate-limits): use the account dashboard for the actual GPT-OSS 20B limits. A 7,000-token completion cap excludes input and can still hit a total-token rate limit.
- [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/): Workers Free has 10,000 daily neurons. The script estimates neurons from tokens at the published GPT-OSS 20B rates; verify actual usage in the dashboard. These estimates do not establish the account tier or billed usage.

Start from a local checkout of the PR head with preview/test-only credentials from an approved secure local environment. Set numeric `SMOKE_GROQ_REQUESTS_LEFT`, `SMOKE_GROQ_TOKENS_LEFT`, and `SMOKE_CF_NEURONS_LEFT` from current dashboard quota, then run:

```shell
node --import tsx tools/free-tier-smoke.mjs --run --both-accounts-free
```

The test fails closed if preflight fields are missing. It covers 1, 3, 5, 7, and 10 day itineraries, five stylist requests, Cloudflare itinerary and stylist fallback, and a bounded retry-path rehearsal. There is at most one real call per scenario, at least 65 seconds between scenarios, and a failed scenario stops the run. The Groq failures and initial retry-path Cloudflare failure are injected only inside this local script; Cloudflare recoveries are live if permitted and successful. No deployment injection, environment changes, or production requests are needed. Do not rerun to exhaust quotas.

This is a library-level live check, not a deployed HTTP or UI check. For deployed verification, use the exact Vercel preview commit and a normal fictional 10-day Kuala Lumpur and Genting Highlands trip. Check HTTP 200, consecutive dates, three stops per day, location evidence and photo credits, then five normal stylist requests and applying suggestions. For real fallback in the preview, match the failed Groq and successful Cloudflare attempts in one invocation; do not provoke a production failure. Log only sanitized attempt, status, finish reason and usage fields. Never claim an untested live scenario passed.

## Images and geography

MediaWiki provides exact article titles and redirects. Wikidata supplies coordinates and country claims, and Commons supplies licensed media and required credits. No paid key is needed. City context is enforced by an administrative match or, in the same country, a 20 km radius from the requested city reference. Proximity is not proof of municipal boundaries. Ambiguous or unmatched locations stay unverified; new AI-generated stops use independently sourced coordinates for selected map pins, otherwise offer a place-name search. Wikimedia's coverage varies, and this is not a replacement for a verified venue directory. The client loads near the viewport, deduplicates requests and uses placeholders on errors. The server bounds requests, backs off when asked and caches safely. [Wikimedia API policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines).

## Maps authorization

No production keys, billing, or Google Cloud restrictions were changed. Preview currently has Maps key metadata; it may still reject a preview referrer. Check the exact code in the browser console with credential values omitted. For `RefererNotAllowedMapError`, authorize only the **stable HTTPS preview host** on a separate Preview-only browser key and restrict it to the Maps JavaScript API. Do not wildcard `*.vercel.app`; do not enable billing if disabled. If policy or quota prevents embedding, use the existing outbound Google Maps URL based on the venue name rather than coordinates. See [Google Maps errors](https://developers.google.com/maps/documentation/javascript/error-messages).
