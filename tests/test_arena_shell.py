"""The bar and its compact menus must expose the same controls after resize."""
import os

from playwright.sync_api import expect, sync_playwright

URL = os.getenv("VENUE_TEST_URL", "http://127.0.0.1:4173")


def test_lobby_and_venue_layout_at_breakpoints():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None)
        page = browser.new_page(reduced_motion="reduce")
        page.goto(URL, wait_until="domcontentloaded")
        widths = (320, 375, 520, 521, 650, 651, 760, 761, 780, 785, 899, 900, 960, 980, 1121, 1360)
        for width in widths:
            page.set_viewport_size({"width": width, "height": 750})
            assert page.locator("#home").evaluate("el => el.scrollWidth <= el.clientWidth"), width
            expect(page.locator("#publicEnter")).to_be_in_viewport()
        page.click('[data-tab="guest"]')
        page.fill("#inviteCode", "SHELLTEST")
        page.click("#guestJoin")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        for width in reversed(widths):
            page.set_viewport_size({"width": width, "height": 750})
            # Allow media query change events and their layout updates to run.
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            expect(page.locator('.actions [data-type=upset]')).to_be_visible()
            if width>=900:
                expect(page.locator('.actions [data-type=flare]')).to_be_visible()
            for selector in (".arena-header", ".arena-footer"):
                failures = page.locator(selector).evaluate("""bar => {
                  const problems = [];
                  const boxes = [];
                  for (const el of bar.querySelectorAll('button,select')) {
                    const box = el.getBoundingClientRect();
                    if (!box.width) continue;
                    const hit = document.elementFromPoint(box.x + box.width/2, box.y + box.height/2);
                    if (box.left < -0.5 || box.right > innerWidth || !el.contains(hit) ||
                        boxes.some(b => box.left < b.right-.5 && b.left < box.right-.5 &&
                                        box.top < b.bottom-.5 && b.top < box.bottom-.5))
                      problems.push(el.id || el.dataset.type);
                    boxes.push(box);
                  }
                  return problems;
                }""")
                assert not failures, (width, selector, failures)
            walk = page.locator("#walking").bounding_box()
            assert walk["x"] + walk["width"] < page.locator("#gameHud").bounding_box()["x"]
            expect(page.locator("#hallLinks #teamToggle")).to_have_count(int(width >= 980))
            expect(page.locator("#playerTools #danmuToggle")).to_have_count(int(width > 650))

        pad = page.locator("#walkTools")
        up, down, left, right = [pad.locator(f'[data-step="{step}"]').bounding_box()
                                 for step in ("forward", "back", "left", "right")]
        assert up["x"] == down["x"] and up["y"] < down["y"]
        assert left["y"] == down["y"] == right["y"]
        page.click("#roomMenu")
        expect(page.locator("#roomTools #presence")).to_be_visible()
        page.click("#controlHelp")
        expect(page.locator("#movementHelp")).to_be_visible()
        expect(page.locator("#roomTools")).to_be_hidden()
        page.keyboard.press("Escape")
        page.click("#roomMenu")
        page.click("#danmuSettings")
        expect(page.locator("#phraseSettings")).to_be_visible()
        expect(page.locator("#roomTools")).to_be_hidden()
        page.keyboard.press("Escape")
        page.click("#roomMenu")
        page.click("#teamToggle")
        expect(page.locator("#teamPanel")).to_be_visible()
        expect(page.locator("#roomTools")).to_be_hidden()
        page.click("#teamPanel .dismiss")
        page.click("#roomMenu")
        page.click("#danmuToggle")
        expect(page.locator("#danmuToggle")).to_have_attribute("aria-pressed", "false")
        page.click("#extraReactions")
        page.click('#reactionMenu [data-type="clap"]')
        expect(page.locator("#reactionMenu")).to_be_hidden()
        expect(page.locator('[data-reaction-effect="clap"]')).to_be_visible()
        for theme in ("football", "basketball"):
            page.select_option("#venueTheme", theme)
            main = page.locator("#hudSports .game-primary:visible")
            expect(main).to_be_in_viewport()
            assert main.bounding_box()["height"] >= 34
        page.set_viewport_size({"width": 1280, "height": 750})
        expect(page.locator("#playerTools #danmuToggle")).to_have_attribute("aria-pressed", "false")
        expect(page.locator('.actions [data-type="clap"]')).to_be_visible()
        browser.close()


def test_seated_toolbar_can_be_recalled_over_embedded_video():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None)
        page = browser.new_page(viewport={"width": 390, "height": 780}, has_touch=True)
        page.goto(URL + "#mode=guest&room=WAKEBAR")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        page.locator("#screen").evaluate("""screen => {
            const iframe = document.createElement('iframe');
            iframe.className = 'media-live';
            iframe.srcdoc = '<p>Video</p>';
            screen.replaceChildren(iframe);
        }""")
        page.tap("#autoSeat")
        expect(page.locator("#seatStatus")).to_contain_text("已入座", timeout=15000)
        expect(page.locator(".arena-footer")).to_have_css("opacity", "0", timeout=7000)
        expect(page.locator(".arena-header")).to_have_css("opacity", "0")
        page.tap("#showTools")
        expect(page.locator(".arena-footer")).to_have_css("opacity", "1")
        page.tap("#chatToggle")
        expect(page.locator("#chatPanel")).to_be_visible()
        page.tap("#chatClose")
        page.tap("#walkToggle")
        expect(page.locator("#seatStatus")).to_have_text("在过道")
        expect(page.locator("#showTools")).to_be_hidden()
        expect(page.locator("#walkTools")).to_be_visible()
        browser.close()
