"""The foreground gesture, avatar preview and remote supporter share a single action."""
import os
import re
from urllib.parse import parse_qs, urlsplit

import pytest
from playwright.sync_api import expect, sync_playwright

URL = os.getenv("VENUE_TEST_URL", "http://127.0.0.1:4176")


@pytest.fixture
def page():
    with sync_playwright() as api:
        browser = api.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None)
        p = browser.new_page(viewport={"width": 1080, "height": 750})
        p.context.route(re.compile("^https://"), lambda route: route.abort())
        p.set_default_timeout(8000)
        errors = []
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.goto(URL + "/#mode=guest&room=GESTURE1", wait_until="domcontentloaded")
        expect(p.locator("#presence")).to_have_text("1 / 6 人")
        yield p
        browser.close()
        assert not errors, errors


def test_smoke_button_is_first_and_single_shot(page):
    button, view = page.locator("#smokeAction"), page.locator("#smokeView")
    for width in (1080, 785, 375, 320):
        page.set_viewport_size({"width": width, "height": 750})
        expect(page.locator(".actions [data-type]").first).to_have_id("smokeAction")
        expect(button).to_be_in_viewport()
        expect(page.locator('[data-type="smoke"]')).to_have_count(1)
    sent = []
    page.on("request", lambda req: sent.append(req.url)
            if parse_qs(urlsplit(req.url).query).get("type") == ["smoke"] else None)
    button.click()
    expect(view).to_be_visible()
    expect(button).to_have_attribute("aria-busy", "true")
    expect(page.locator('[data-reaction-effect="smoke"]')).to_have_count(1)
    for _ in range(3):
        page.wait_for_timeout(400)
        button.click()
    expect(view).to_have_count(1)
    expect(view).to_be_hidden(timeout=2100)
    expect(button).not_to_have_attribute("aria-busy", "true")
    expect(page.locator('[data-reaction-effect="smoke"]')).to_have_count(0)
    assert len(sent) == 1
    page.keyboard.press("1")
    expect(view).to_be_visible()
    page.wait_for_timeout(400)
    page.keyboard.press("4")
    expect(view).to_be_hidden()
    expect(page.locator('[data-reaction-effect="clap"]')).to_be_visible()
    assert len(sent) == 2


def test_seated_smoke_and_preview_cleanup(page):
    page.click("#autoSeat")
    expect(page.locator("#seatStatus")).to_contain_text("已入座", timeout=15000)
    page.click("#smokeAction")
    view = page.locator("#smokeView")
    expect(view).to_be_visible()
    assert view.evaluate("c => c.getBoundingClientRect().bottom <= document.querySelector('.arena-footer').getBoundingClientRect().top+1")
    page.click("#teamToggle")
    expect(view).to_be_hidden()
    preview = page.locator("[data-preview-action]").first
    expect(preview).to_have_attribute("data-preview-action", "smoke")
    canvas = page.locator("#jerseyPreview canvas")
    page.mouse.move(2, 2)
    page.wait_for_timeout(450)
    idle = canvas.screenshot()
    preview.click()
    page.wait_for_timeout(550)
    assert canvas.screenshot() != idle
    page.click("#teamPanel .dismiss")
    page.wait_for_timeout(160)
    page.click("#teamToggle")
    page.wait_for_timeout(180)
    assert canvas.screenshot() == idle
    page.click("#teamPanel .dismiss")
    page.click("#smokeAction")
    expect(view).to_be_visible()
    page.click("#walkToggle")
    expect(view).to_be_hidden(timeout=900)
    expect(page.locator("#seatStatus")).to_have_text("在过道")
    page.click("#smokeAction")
    expect(view).to_be_visible()
    page.click("#exitArena")
    expect(view).to_be_hidden(timeout=900)
    expect(page.locator("#home")).to_be_visible()


def test_remote_prop_and_exhale_lifecycle(page):
    result = page.evaluate("""async () => {
      const {supporter, setSupporterAction} = await import('/supporter.js');
      const {smokeDuration, smokeCue} = await import('/avatar-options.mjs');
      const person = supporter(0), data=person.userData;
      const count = (visible=true) => {
        let n=0;
        person[visible?'traverseVisible':'traverse'](obj=>{if(obj.name==='cigarette')n++});
        return n;
      };
      return ['fan','bear','milk-dragon'].map(style=>{
        data.setAppearance({style});
        let exhales=0;
        const play=()=>setSupporterAction(person,'smoke',()=>exhales++);
        play();
        const start=data.actionStart;
        data.animate(start+650);
        const held=count();
        play();
        const sameStart=data.actionStart===start;
        data.animate(start+smokeCue*1000+50);
        data.animate(start+smokeCue*1000+120);
        data.animate(start+smokeDuration+1);
        const finished=[count(),data.action,!data.onExhale];
        play();
        data.animate(data.actionStart+450);
        setSupporterAction(person,'clap');
        data.animate(data.actionStart+1500);
        return [held,sameStart,exhales,finished,count(),count(false)];
      });
    }""")
    assert result == [[1, True, 1, [0, "idle", True], 0, 1]] * 3
