"""One HTML fetch, JavaScript disabled, real layout; CI-only local fixtures."""
import functools
import http.server
import json
import os
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
directory = Path(sys.argv[1]).resolve()
screens = Path(os.environ.get("SCREENSHOT_DIR", "artifacts/data-pages-screenshots"))
screens.mkdir(parents=True, exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for width, height in [(1280, 900), (390, 844)]:
            context = browser.new_context(java_script_enabled=False, viewport={"width": width, "height": height})
            for zone in ("SE1", "SE2", "SE3", "SE4"):
                core = json.loads((root / "tests/fixtures/core-series" / f"{zone}.json").read_text(encoding="utf8"))
                page = context.new_page()
                requests = []
                page.on("request", lambda request: requests.append(request.url))
                response = page.goto(f"http://127.0.0.1:{server.server_port}/{zone.lower()}.html")
                assert response.status == 200 and len(requests) == 1
                summary = page.locator(".summary")
                assert page.locator("html").get_attribute("lang") == "sv"
                period = core["current_period"]
                for price, unit in ((period["price_ore_kwh"], "öre/kWh"), (period["price"], "EUR/MWh")):
                    formatted = f"{float(price):,.2f}".replace(",", " ").replace(".", ",").replace("-", "−")
                    assert f"{formatted} {unit}" in summary.inner_text()
                for stamp in (period["start_utc"], period["end_utc"], core["last_successful_check_at"]):
                    value = summary.locator(f'time[datetime="{stamp}"]')
                    assert value.count() and stamp not in value.first.inner_text()
                assert zone in page.locator("h1").inner_text()
                assert page.get_by_role("heading", name="När är elen billigast under flera timmar i följd?", exact=True).bounding_box()["y"] < height
                assert page.locator("form").count() == 0
                page.screenshot(path=str(screens / f"{zone.lower()}-{width}.png"), full_page=False)
                page.close()
            context.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print("8 Swedish desktop/mobile SSR checks passed without JavaScript")
