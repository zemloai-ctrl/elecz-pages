# Core #43 contract projection fixtures

Pinned source: `zemloai-ctrl/elecz-core` PR #43, commit
`ee6f4c737927a898ad37ecf07db93392664a87e8`.
Projection module: `se_contract_response.py`, SHA256
`44541e3826f89c538fe411acca6ad07bb1528737383e433d31149b35add23eef`.
Private Core implementation is not copied into this public repository.

Run `python scripts/benchmarks/build-contract-fixtures.py /path/to/pinned-core/se_contract_response.py` to reproduce the
12 JSON files. The builder executes only the pinned projection functions,
with synthetic supplier/product names and numeric inputs, a frozen response
clock, and the two public adapter additions. No Core app import, EI requests,
live Core calls, database access or production fixture claims.

The upstream precomputed adapter selects ranked offers before this projection.
The fixture exercises that public shape, not the private Contracts `groups`.
Core returns at most three offers per fixed term and three monthly offers;
"full result" means the complete public Core response, not the whole EI market.

Actual Core #43 has no source-check timestamp, fresh-until field or positive
Cache-Control on this route. Its response timestamp is a frozen *response*
time. Source dates are not check times. These fields are not added to these
fixtures. Optional expiry/check metadata and public max-age in specific tests
are explicitly simulated future responses, not claims about Core #43.

Link tests simulate future verified link metadata. Current Core #43 sets
direct_url/go_url/action_link to null and has no commercial disclosure or
direct-link verification. Campaign tests exercise the projection's existing
discount_price_ore field; the precomputed adapter currently excludes campaigns.

