import os
from playwright.sync_api import sync_playwright,expect

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')
VIEW="document.querySelector('#screen').parentElement.style.transform"


def start(p):
    browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
    page=browser.new_page(viewport={'width':1120,'height':780})
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(URL+'#mode=guest&room=DRAGVIEW')
    expect(page.locator('#presence')).to_have_text('1 / 6 人')
    page.wait_for_function(VIEW)
    return browser,page,errors


def test_drag_outside_stage_keeps_turning_until_release_and_frees_buttons():
    with sync_playwright() as p:
        browser,page,errors=start(p)
        initial=page.evaluate(VIEW)
        page.mouse.move(500,300)
        page.mouse.move(590,330,steps=5)
        page.wait_for_timeout(80)
        assert page.evaluate(VIEW)==initial
        page.mouse.down()
        page.mouse.move(1110,20,steps=8)
        first=page.evaluate(VIEW)
        page.wait_for_function(f'original=>{VIEW}!==original',arg=first)
        assert page.locator('#stage').evaluate('(s)=>s.hasPointerCapture(1)')
        page.mouse.up()
        page.wait_for_timeout(80)
        fixed=page.evaluate(VIEW)
        page.mouse.move(180,70,steps=8)
        page.wait_for_timeout(100)
        assert page.evaluate(VIEW)==fixed
        assert page.evaluate('document.pointerLockElement===null')
        page.locator('#chatToggle').click()
        expect(page.locator('#chatPanel')).to_be_visible()
        page.locator('#msg').fill('可以正常点击和输入')
        assert not errors,errors
        browser.close()


def test_drag_lock_and_window_blur_release_camera_capture():
    with sync_playwright() as p:
        browser,page,errors=start(p)
        toggle=page.locator('#mouseLookToggle')
        toggle.click()
        expect(toggle).to_have_attribute('aria-pressed','false')
        initial=page.evaluate(VIEW)
        page.mouse.move(500,300);page.mouse.down();page.mouse.move(570,350,steps=5);page.mouse.up()
        page.wait_for_timeout(80)
        assert page.evaluate(VIEW)==initial
        page.reload()
        expect(toggle).to_have_attribute('aria-pressed','false')
        toggle.click()
        page.mouse.move(500,300);page.mouse.down();page.mouse.move(570,350,steps=5)
        page.evaluate("window.dispatchEvent(new Event('blur'))")
        assert not page.locator('#stage').evaluate('(s)=>s.hasPointerCapture(1)')
        page.mouse.up()
        assert not errors,errors
        browser.close()
