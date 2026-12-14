"""Optional offline browser smoke test. Run with playwright and Chromium installed."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def respond(route):
    url = route.request.url
    if url.startswith("http://127.0.0.1:"):
        route.continue_()
    elif "/route/v1/" in url:
        geometry = {"type": "LineString", "coordinates": [
            [-116.23, 43.6], [-115.7, 43.15], [-114.46, 42.56]
        ]}
        route.fulfill(json={"code": "Ok", "routes": [
            {"geometry": geometry, "distance": 206000},
            {"geometry": geometry, "distance": 216000},
        ]})
    else:
        route.fulfill(status=503, body="Test provider outage")


def smoke(browser, width):
    errors = []
    context = browser.new_context(viewport={"width": width, "height": 844})
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", respond)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.wait_for_function("document.querySelector('.leaflet-atlas-pane canvas')")
    page.evaluate("navigator.serviceWorker.ready.then(r=>r.active.state)")
    page.click("#theme-toggle")
    page.fill("#map-place-query", "I-84")
    page.click("#map-search-go")
    page.wait_for_selector("#map-place-result")
    assert "I-84" in page.inner_text("#map-place-result")
    page.click("#clear-place")
    page.click("#plan")
    page.fill("#origin-input", "Boise, ID")
    page.fill("#destination-input", "Twin Falls, ID")
    page.click(".route-form [type=submit]")
    page.wait_for_function("document.querySelector('#trip-status').textContent.includes('UNAVAILABLE')")
    assert "128 mi" == page.inner_text("#route-distance")
    assert "NO DATA" in page.inner_text("#trip-status")
    page.click(".fuel-box summary")
    page.fill("#mpg", "6.5")
    page.fill("#diesel", "4")
    assert "gal" in page.inner_text("#fuel-estimate")
    page.click("#save-route")
    page.click("#close-map-sheet")
    page.click("#route-alts")
    page.click('[data-decision-route="1"]')
    page.click("#focus-compare")
    page.wait_for_function("document.querySelector('#route-distance').textContent==='134 mi'")
    page.click("#clear-route")
    assert not page.evaluate("state.layer||state.route")
    page.click("#close-map-sheet")
    context.set_offline(True)
    page.reload()
    page.wait_for_function("document.querySelector('.leaflet-atlas-pane canvas')")
    page.click("#saved")
    page.click('[data-trip="0"]')
    assert "CACHED" in page.inner_text("#focus-tag")
    page.click("#saved-checkpoints summary")
    assert "Unavailable" in page.inner_text("#saved-checkpoints")
    page.click("#focus-close")
    page.fill("#map-place-query", "Jerome, ID")
    page.click("#map-search-go")
    page.click("#map-route-here")
    assert "Jerome" in page.input_value("#destination-input")
    assert not errors, errors
    context.close()
    print(f"Passed at {width}px")


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for width in [320, 390, 1440]:
            smoke(browser, width)
        browser.close()
        server.shutdown()
