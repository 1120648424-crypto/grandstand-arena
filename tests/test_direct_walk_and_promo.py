import os
from playwright.sync_api import sync_playwright, expect

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')


def test_entry_and_theme_switch_allow_immediate_keyboard_walking():
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=browser.new_page(viewport={'width':1120,'height':780})
        page.goto(URL)
        page.locator('[data-tab="guest"]').click()
        page.locator('#inviteCode').fill('WALKREADY')
        page.locator('#guestJoin').click()
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        expect(page.locator('#walkToggle')).to_be_hidden()
        expect(page.locator('#walkTools')).to_be_visible()
        assert page.evaluate('document.activeElement.tagName')=='CANVAS'
        for theme in ['esports','football','basketball']:
            page.locator('#venueTheme').select_option(theme)
            expect(page.locator('#presence')).to_have_text('1 / 6 人')
            initial=float(page.locator('#seatStatus').get_attribute('data-player-position').split(',')[1])
            page.keyboard.down('w')
            try:
                page.wait_for_function("initial=>Number(document.querySelector('#seatStatus').dataset.playerPosition.split(',')[1])<initial-.3",arg=initial)
            finally:page.keyboard.up('w')
        browser.close()


def test_sports_promo_switches_pauses_and_stops_on_entry():
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=browser.new_page(viewport={'width':1280,'height':900})
        page.goto(URL)
        video=page.locator('#homePromo video')
        page.wait_for_function("document.querySelector('#homePromo video').currentTime>.1",timeout=15000)
        assert video.evaluate('(v)=>v.muted && !v.paused')
        page.locator('#promoToggle').click()
        assert video.evaluate('(v)=>v.paused')
        expect(page.locator('#promoToggle')).to_have_text('播放短片')
        page.locator('[data-promo="1"]').click()
        expect(page.locator('#promoSport')).to_contain_text('足球')
        expect(video).to_have_attribute('src','https://assets.mixkit.co/videos/43499/43499-720.mp4')
        page.locator('#promoToggle').click()
        page.wait_for_function("document.querySelector('#homePromo video').currentTime>.1",timeout=15000)
        page.locator('#homeRoleBtn').click()
        expect(video).to_have_js_property('paused',True)
        page.locator('#teamPanel .dismiss').click()
        page.wait_for_function("!document.querySelector('#homePromo video').paused")
        page.locator('[data-tab="guest"]').click()
        page.locator('#inviteCode').fill('PROMOPAUSE')
        page.locator('#guestJoin').click()
        expect(page.locator('#home')).to_be_hidden()
        expect(video).to_have_js_property('paused',True)
        browser.close()


def test_reduced_motion_starts_with_manual_promo_playback():
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
        page.goto(URL)
        expect(page.locator('#promoToggle')).to_have_text('播放短片')
        expect(page.locator('#homePromo video')).to_have_js_property('paused',True)
        page.locator('#homePromo').scroll_into_view_if_needed()
        for selector in ['#promoToggle','[data-promo="0"]','[data-promo="1"]']:
            bounds=page.locator(selector).bounding_box()
            assert bounds['x']>=0 and bounds['x']+bounds['width']<=390
        browser.close()
