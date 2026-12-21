"""One HTML fetch contains all three profile answers; JavaScript disabled."""
import functools
import http.server
import os
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

directory = Path(sys.argv[1]).resolve()
screens = Path(os.environ.get('SCREENSHOT_DIR', 'artifacts/contracts-pages-screenshots'))
screens.mkdir(parents=True, exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for width, height in [(1280, 900), (390, 844)]:
            context = browser.new_context(java_script_enabled=False, viewport={'width': width, 'height': height})
            for zone in ('se1', 'se2', 'se3', 'se4'):
                page = context.new_page()
                requests = []
                page.on('request', lambda request: requests.append(request.url))
                r = page.goto(f'http://127.0.0.1:{server.server_port}/{zone}-contracts.html')
                assert r.status == 200 and len(requests) == 1
                assert zone.upper() in page.locator('h1').inner_text()
                assert page.locator("html").get_attribute("lang") == "sv"
                summaries = page.locator('.summary')
                assert summaries.count() == 3
                for i, level in enumerate(('2\u00a0000', '6\u00a0000', '20\u00a0000')):
                    text = summaries.nth(i).inner_text()
                    for expected in (level + ' kWh/år', 'Fast pris 1 år', 'Fast pris 3 år', 'Månadspris',
                                     'kr/år (uppskattat)', 'öre/kWh', 'Prisdatum: 7 dec.'):
                        assert expected in text, expected
                    assert 'not provided' not in text.lower()
                    assert 'Senaste kontroll av källan:' not in text
                assert summaries.first.bounding_box()['y'] < height
                assert summaries.last.bounding_box()['y'] < page.get_by_role('heading', name='Så fungerar jämförelsen och alla resultat').bounding_box()['y']
                assert page.locator('form').count() == 0
                assert page.locator('script:not([type="application/ld+json"])').count() == 0
                page.screenshot(path=str(screens / f'{zone}-{width}.png'), full_page=True)
                page.close()
            context.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print('8 Swedish contract-page SSR checks passed without JavaScript')

