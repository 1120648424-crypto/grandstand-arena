import os
from playwright.sync_api import sync_playwright, expect

URL = os.getenv("VENUE_TEST_URL", "http://127.0.0.1:4173")


def test_highlights_picker_playback_resize_and_teardown():
    with sync_playwright() as w:
        browser = w.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None)
        page = browser.new_page(viewport={"width": 320, "height": 740}, reduced_motion="reduce")
        # Test embed selection independently of streaming availability.
        page.route("https://player.bilibili.com/**", lambda r: r.fulfill(body="<p>Player</p>", content_type="text/html"))
        page.route("https://*.hdslb.com/**", lambda r: r.abort())
        page.goto(URL, wait_until="domcontentloaded")
        page.click(".promo-controls .show-highlights")
        choices = page.locator("#highlightList button")
        ids = choices.evaluate_all("items => items.map(item=>item.dataset.bvid)")
        assert len(set(ids)) == len(ids) == 18
        for category, count in [("NBA", 6), ("电竞", 3), ("综合", 3), ("世界杯", 6)]:
            page.get_by_role("button", name=category, exact=True).click()
            expect(choices).to_have_count(count)
        first, second = [choices.nth(i).get_attribute("data-bvid") for i in (0, 1)]
        choices.first.click()
        frame = page.locator("#highlightPlayer iframe")
        expect(frame).to_have_attribute("data-bvid", first)
        expect(page.locator(".highlight-bar")).to_have_count(0)
        showing = page.locator("#highlightPlayer iframe.showing")
        expect(showing).to_have_attribute("data-bvid",first,timeout=6500)
        assert "muted=1" in showing.get_attribute("src")
        for width in (320, 375, 760, 785, 1360):
            page.set_viewport_size({"width": width, "height": 740})
            expect(page.locator("#homePromo h1")).to_be_visible()
            expect(page.locator("#promoToggle")).to_be_visible()
            assert page.locator("#highlightPlayer").evaluate("el=>el.clientWidth===el.parentElement.clientWidth")
        expect(showing).to_have_attribute("data-bvid",second,timeout=6500)
        page.click("#promoToggle")
        expect(frame).to_have_count(0)
        page.click(".promo-controls .show-highlights")
        choices.first.click()
        expect(frame).to_have_count(1)
        page.click('[data-tab="guest"]')
        page.fill("#inviteCode","REPLAYROOM")
        page.click("#guestJoin")
        expect(page.locator("#home")).to_be_hidden()
        expect(frame).to_have_count(0)
        browser.close()
