# PR 9: Swedish electricity data pages

Base: elecz-pages `16acbd0a505cf0107c5e33c8f035a52fdd8f3e6e`.
Core contract: PR #44 `c2b68bc69a095ca518db560bd33436859bb5a490`.
The [approved plan](https://claude.ai/artifact/Qyd35JrCud2aRDM1Zq6YZ2) was read
in full. Sakke's 7 December 15:15 instructions supersede its former dual-source
spot/cheapest-hours design, daily-series selection, and long cache intervals.

## Routes and data ownership

- HTML: `/data/`, `/data/se/`, `/data/se/se1/` through `se4/`.
- JSON: `/data/index.json`, `/data/se/se1.json` through `se4.json`.
- One published-market registry and one native-period template. Only Sweden is
  listed; unpublished country/zone paths return 404 rather than empty placeholders.
- Each region's HTML, JSON and ordinary public `/signal/series?zone=SEn` proxy
  share the **same cached raw Core response**, including additive JSON fields,
  whitespace, status and reason. Region identity is encoded in the cache path;
  caller query strings do not create extra cache keys or extra origin parameters.
- The only price-data source is `/signal/series`. No spot/cheapest-hours fallback,
  source collection, FX lookup, interpolation, sorting, window construction or
  öre conversion occurs in the Worker. It renders Core values verbatim.
- Safety guards hide expired current periods and already-started future periods
  or windows in HTML; they do not trim, replace, rank or synthesize anything.
  The JSON remains the unmodified Core evidence.

The global template accepts native 5/15/30/60-minute rows, explicit UTC boundaries,
IANA local time, negative values and missing tomorrow. Dates are formatted using
reused immutable Intl formatters, not a formatter allocation per cell.

The first HTML contains area, öre/kWh and EUR/MWh current price, interval, cheap
future periods and `last_successful_check_at`, before the day tables or footer.
No JavaScript execution, form or subsequent browser request is needed. The only
script is non-executable JSON-LD. Stale/unavailable pages show the Core reason
and no price tables, current prices or recommendations. Missing FX preserves EUR
and states that öre conversion is unavailable. No tax/margin is invented.

## Cache correctness

The new `/signal/series` branch precedes the legacy generic 300-second branch.
All other signal handlers and legacy cache/query semantics remain unchanged.
No changes to routing configuration, bindings, rate limits or production settings.

A snapshot is stored only for a public HTTP 200 `ok` response with exactly one
valid positive `Cache-Control: max-age`, valid nonnegative Age, no Set-Cookie,
no private/no-cache/no-store directive and no unexpected Vary representation.
Core's remaining lifetime is `max-age - Age`; subrequest latency and an older
HTTP Date are conservatively charged too. Missing/invalid cache instructions
mean no storage. There is no default 300s or one-hour series TTL.

An absolute internal deadline is checked after cache lookup/body read, even if
the underlying cache returns an expired object. Entries are never reinserted on
hits. Cache put failures are awaited through `ctx.waitUntil` and do not break
the page. Returned max-age is the floored remaining lifetime. No stale-while-
revalidate or stale-on-error extends it. Rendered HTML/JSON outer CDN caching is
disabled; the existing Cache API holds only the shared source snapshot.

Credentialed, Origin/CORS, conditional or non-GET series proxy requests bypass
this public cache and retain their original upstream headers/method/query. Other
markets are forwarded without the old forced TTL. The public data page fetch
forwards no visitor headers or credentials. Response reads have a 1 MiB cap and
a 10-second source timeout. Failures produce an explicit unavailable response,
never a stale successful fallback. Cache API is per datacenter, not global:
[Cloudflare Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/).

## Discovery

Dataset and DataCatalog JSON-LD link to the JSON resources and source. No license
field, CC license or redistribution right is asserted. `robots.txt` explicitly
allows `/data/` and retains `/signal/` exclusion. Sitemap and llms list the HTML
and JSON routes. Existing `/sv/` and `/cheapest-hours/` pages link to all four
regions; CheapestHours.com is untouched.

## Offline fixtures and verification

`tests/fixtures/core-series` contains complete HTTP payload fixtures produced
by Core's pure Python implementation using its saved 6–7 December native price
fixtures. Virtual check times, original-count proof and FX value are explicitly
simulated, not new source observations. The manifest identifies the Core commit.
The development-only generator requires the adjacent pinned Core checkout and
never runs in the Worker or CI. Tests do not parse or normalize native packages
as a substitute for the HTTP contract.

Node tests cover all four one-fetch SSR pages, exact shared JSON, TTL/Age/latency,
hard expiry, no-store, status/reason, FX null, negative prices, native resolutions,
DST 92/100-quarter days, missing tomorrow, old windows, malformed responses,
discovery and unsupported routes. Existing offline regressions remain enabled.
Two existing cross-repository/live-Core scripts remain excluded exactly as in
the baseline CI; this draft does not contact production for them.

CI also runs the existing Italian/Australian browser regressions. Eight new
desktop/mobile browser checks disable JavaScript, make one HTML request, verify
the key facts and first-screen cheap-period heading, and save screenshots.
Local Windows blocked the existing redirect regression's loopback connection
with EACCES; the same unmodified test runs in Linux CI. This is not a test failure
in the new cache/renderer and no local controls were bypassed.

## Measurements and daily origin-call model

Reproduce: `node scripts/benchmarks/data-pages.cjs docs/data-pages-measurements.json`.
Exact byte/latency results are in that JSON, also regenerated as a CI artifact.
Both days (192 quarters) are present. Typical local fixture results:

| Resource | Uncompressed bytes | gzip bytes | Brotli bytes |
| --- | ---: | ---: | ---: |
| Region HTML | 93,916–95,461 | 9,016–10,717 | 4,952–5,836 |
| Region JSON | 55,841–57,386 | 3,504–4,578 | 2,389–3,009 |

The benchmark uses Node 24, an in-memory Cache API and a **simulated 20ms Core
latency**. It is not a Cloudflare latency, CPU quota or network SLA measurement.
It records cold and warm timings separately and a 208-request mixed HTML/JSON
sample: four origin calls, 204 hits (98.08%). Cold timings have only four samples;
warm timings have 200. Actual edge CPU/traffic should be checked after a separately
authorized release; the renderer has no third-party assets or executable JS.

The 24h simulation polls one area every 30 seconds in one datacenter, with Core
Age=1, native 15-minute boundaries and the specified Core maximum:

| Core max-age | Requests/day | Core calls/area/day/datacenter |
| --- | ---: | ---: |
| 300s | 2,880 | 288 |
| 60s | 2,880 | 1,440 |
| 15s | 2,880 | 2,880 |

At a 300s policy the four-area estimate is 1,152 calls/day per continuously active
datacenter; multiply by active datacenters. This is a workload model, not an upper
bound: concurrent cold misses, cache eviction, short/no-store responses and
near-deadline traffic can produce more calls. With sparse traffic calls cannot
exceed requests. No scheduler or background prefetch is introduced.

The older plan's "few calls per day" is not achievable while honoring Core's
short-lived current/future recommendations. The Worker does not extend lifetime
to obtain that estimate. Cache API hits still execute the Worker and count toward
the existing plan's request allowance. No paid resources or recurring service
costs are added; production quota/traffic and licensing remain release checks.

## Release boundary

Draft only: no merge/deploy, Core change, production request/setting change or
new paid service. Core PR #44 must be separately reviewed and released before
these pages can show live data. Until that endpoint exists and is enabled, this
renderer safely reports unavailable. Stop for Claude's independent review.
