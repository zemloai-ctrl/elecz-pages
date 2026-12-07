"""Development-only: run against an adjacent, pinned Core checkout; no network."""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

core = Path(__file__).resolve().parents[3] / "core-series"
sys.path.insert(0, str(core))
import price_series as series
import price_series_config as config
import native_price_shadow as native

config.enabled = lambda: True
now = datetime(2026, 12, 6, 13, tzinfo=timezone.utc)
out = Path(__file__).resolve().parents[2] / "tests/fixtures/core-series"
out.mkdir(parents=True, exist_ok=True)


class Cache:
    def __init__(self):
        self.data = {"elecz:fx:SEK": "11.4"}

    def mget(self, keys):
        return [self.data.get(k) for k in keys]

    def eval(self, script, count, key, expected, value, expires):
        self.data[key] = value
        return 1


for zone in ("SE1", "SE2", "SE3", "SE4"):
    cache = Cache()
    for day in ("2026-12-06", "2026-12-07"):
        package = json.loads((core / "tests/fixtures/series_se_2026_12" / f"{zone}-{day}.json").read_text())
        # Simulated validated observation, not a claim about missing historical
        # raw XML counts. Source prices remain the saved public price fixture.
        package.update(original_series_count=1, original_series_counts=[1], fetched_at=native._stamp(now))
        package["source_refs"][0][0]["document"]["type"] = "A44"
        series.write_packages(cache, [(native.PREFIX + zone + ":" + day, native._json(package).encode(),
                                      int(now.timestamp()) + 1000000)], started_at=now)
    body, _ = series.response(cache, zone, now=now)
    assert body["status"] == "ok" and body["tomorrow_available"]
    (out / f"{zone}.json").write_text(json.dumps(body, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
(out / "README.json").write_text(json.dumps({
    "core_commit": "c2b68bc69a095ca518db560bd33436859bb5a490",
    "source": "elecz-core tests/fixtures/series_se_2026_12/",
    "virtual_now": now.isoformat(), "fx_rate": "11.4 (test-only existing cache value)",
    "note": "Core-produced response fixtures with saved native prices and simulated validated check/count evidence. No live requests. Worker performs no price/window calculation."
}, indent=2) + "\n", encoding="utf8")
