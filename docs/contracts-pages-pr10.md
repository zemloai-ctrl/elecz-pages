# PR 10 — Swedish contract comparison pages

Draft only. No Core/Contracts changes, source requests, merge, deploy,
production changes, new services or subscriptions.

## Pinned baseline and actual upstream response

Pages baseline is PR #45 **as merged**, main
`2f910de365bea349255e569bdc317349bd0076bd` (PR head
`a6cb6b8037869e6e9a105d240cdc21543dfade7e`). PR #45 is no longer draft;
this new PR targets main without merging anything.

Core #43 remains draft at `ee6f4c737927a898ad37ecf07db93392664a87e8`.
Read `se_precomputed_contracts.py`, `se_contract_response.py`, the Swedish
adapter and actual REST route in `app.py` before implementing this consumer.

The public response is **not** the private Contracts groups package. It has:
`contract_comparison`, `best_fixed`, ordered `top_fixed_offers` (1-year then
3-year; up to three each), `monthly_offers` (up to three), empty spot offers,
`assumptions`, `reason`, `timestamp`, `spot_price`, disclaimer/action fields.
Provider and product name are projected unchanged. Core computes annual
estimates at the source profile; this Worker does no annual-cost, campaign,
price, FX or ranking computation.

| Requirement | Actual Core #43 evidence / implementation |
| --- | --- |
| Annual estimate | `annual_cost_estimate`, SEK/year, kept verbatim |
| Supplier / product | `provider` / `product_name` |
| Type / term | `contract_type`, `contract_duration_months` 12/36/null |
| Comparison price | `price_ore_per_kwh`; never labelled as a margin or fixed energy component |
| Source / example consumption | `assumptions.source`, `source_level_kwh`, `annual_consumption_kwh`; exact requested profiles only |
| VAT | `price_includes_tax=true`; **VAT rate missing**, not assumed |
| Monthly fee | **Missing**; the legacy EUR fee field is null and is not converted into SEK |
| Margin / fixed energy breakdown | **Missing**; null legacy cent fields are not converted |
| Spot-contract benchmark and basis | **Missing**. `spot_price` is a current spot reading, not the comparison benchmark; not reused |
| Campaign | `discount_price_ore` exists but is null in precomputed offers. Duration, normal-price basis and campaign annual estimate **missing** |
| Restrictions / complete contract text | **Missing** apart from term; no EI raw descriptions fetched or published |
| Calculation formula | **Not explicitly provided**; no formula or campaign maths invented |
| Source check / expiry | **Missing** `last_successful_check_at` / `fresh_until`; null in page JSON, omitted from HTML when absent |
| Response time | `timestamp` labelled response-generated, never source-checked |
| Order link / disclosure | Core currently null links; no verified-direct marker or commercial disclosure. Page order links null. Tests simulate future supplied metadata |
| Positive cache TTL | **Missing** on the Swedish Core #43 route; no positive caching without it |

**Release limitations:** the conspicuous real source-check time cannot be
delivered by this PR from Core #43 as it stands. Positive shared caching also
requires a Core-supplied policy; no fixed TTL is substituted. Any upstream
schema/cache change is a separate Core decision, not part of this PR.

Core #43 validates profile and terms expiry (168h upstream contract) before
returning `available`. This consumer trusts that authoritative availability
on a fresh origin response; it does not invent a 168h clock from source_date
or response timestamp. With actual Core #43 every successful page request
therefore fetches three origin responses. A stale/not-available response,
malformed required offer, wrong profile or network failure suppresses the
**entire affected profile**, never selected bad offers or reordered results.
Other successful profiles remain explicitly partial, not a complete page.

## Routes and representation

Four `/data/se/seN/contracts/` HTML pages and corresponding `contracts.json`.
One HTML fetch contains all three profile answers before the detailed basis,
without executable JavaScript. First source-ordered offer per contract type
is shown in the summary; the full arrays are retained in Core order below.

JSON is an explicit page envelope with area, overall status and three profile
entries. Each ok entry contains its **unchanged full public Core comparison**,
source/response times, and parallel order-link arrays (null where absent).
Inactive profiles contain no comparison/offers and retain source reason and
page status. No raw EI lists or original descriptions are added.

Catalog, price-page cross-links, canonical, sitemap and llms entries prepared.
Contract Dataset/DataCatalog omit license. Existing robots already allows
`/data/` and disallows `/signal/`; no change needed. Existing Worker code outside
the previously introduced data helper block remains byte-identical.

## Cache and infrastructure

Per-zone/profile canonical cache keys ignore visitor query parameters. Three
bounded origin GETs run concurrently, no visitor credentials/headers, no
redirect following, 10s timeout and <=1MiB JSON each. HTML and JSON use the
same stored snapshots. Core public max-age minus Age, Date and elapsed fetch
time bound the deadline; no-store/private/cookies/unsafe Vary do not populate
positive cache. Optional upstream fresh_until can only shorten it. The combined
client TTL is the minimum of all three; missing/noncacheable/partial yields
no-store. Expiry is rechecked after all profiles finish, including a slow third
profile. Nothing extends an old successful offer during an outage.

Failures/stale/unavailable are held internally for 60s with no client caching;
responses contain no current offers for that profile. Negative holds expire
and do not silently become successful data. Cache failure falls back to origin.
Worker cache is per datacenter, not a global origin-request budget:
[Cloudflare Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/).

`docs/contracts-pages-measurements.json` has reproducible local mock timings,
sizes, cache counts and a full simulated day. Not production measurements.

- Actual Core #43: **3 origin calls per combined HTML/JSON request**; 8 test
  requests -> 24 calls, 0% cache hits. At 30s polling: 8,640 calls/area/day,
  34,560 for four areas per active datacenter. At 100 page requests/day: 300
  origin calls/day. No background polling is introduced by this Worker.
- Hypothetical Core max-age=300, Age=1, same test polling: 864 calls/area/day;
  max-age=60: 4,320. These are **simulations**, not an enabled policy. Cold
  misses/concurrency/eviction increase traffic; no cross-isolate request lock.
- 204 mixed HTML/JSON requests with simulated max-age=300: 12 origin calls,
  600/612 profile-cache hits (98.04%). Actual upstream has no such TTL.
- Local HTML 12,547 bytes; gzip 1,955–1,957; Brotli 1,457–1,465.
  Before the HTML cleanup: 21,313 bytes; reduction 8,766 bytes (41.13%).
  Missing-value rows are omitted; stale/unavailable notices remain unchanged.
  JSON 21,685 bytes; gzip 1,387–1,388; Brotli 1,013–1,016.
- Local Node 24.14.0/mock20ms: no-cache p50/p95 25.77/68.52ms (4 samples),
  hypothetical cached p50/p95 0.64/1.19ms (200 samples). CI artifacts provide
  independent runner timings. No claim about Cloudflare production latency.

No new recurring subscription, but existing Core work scales with incoming
requests until Core separately provides cacheability. Worker cache hits still
execute the Worker. Shared infrastructure quota must be checked before release.

## Validation and release boundary

Offline fixtures are generated with the pinned actual Core projection and
synthetic inputs. No new EI, live Core or production requests. Specific cache,
expiry and link tests simulate explicitly additive metadata not present in the
actual fixture. Tests cover all four areas, all profiles, exact Core values and
order, missing/stale profiles, expired cache while a slower fetch runs, campaigns,
VAT/missing components, safe and absent links, escaping, routes and discovery.
Price-page tests and legacy Worker byte baseline remain intact.

Local full offline run: Windows denies the existing go-redirect loopback
connection (EACCES); this unchanged test is run normally in Linux CI. Existing
cross-repository/live FI scripts remain excluded by the pre-existing CI policy;
they would access live services and are not source-free regressions.

CI runs the full existing offline suite, IT/AU browser regressions, price SSR
and 8 new JavaScript-disabled contract SSR checks plus measurements.

Release requires independent Claude review, Sweden PR 1–8 and Core #43 in
production, Elpriskollen terms review, resolution/acceptance of the missing
source-check metadata and cache implications, and Sakke's separate approval.
This Draft PR does not authorize or perform any of those steps.

