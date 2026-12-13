import os
import pytest
from playwright.sync_api import sync_playwright, expect

URL = os.getenv('VENUE_TEST_URL', 'http://127.0.0.1:4173')

def test_home_avatar_voice_and_invitation_rooms():
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        pages=[browser.new_page(viewport={'width':1440,'height':1000}) for _ in range(3)]
        errors=[]
        for page in pages:
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(URL)
            page.wait_for_function("document.querySelector('#team').options.length > 1")
        first,second,other=pages
        first.locator('#homeRoleBtn').click()
        first.locator('[data-style="milk-dragon"]').click()
        expect(first.locator('#teamPanel')).to_have_attribute('data-style','milk-dragon')
        first.locator('#teamPanel .dismiss').click()
        for page,code in [(first,'MERGE123'),(second,'MERGE123'),(other,'OTHER123')]:
            page.locator('[data-tab="guest"]').click()
            page.locator('#inviteCode').fill(code)
            page.locator('#guestJoin').click()
            expect(page.locator('#home')).to_be_hidden()
        expect(first.locator('#presence')).to_have_text('2 / 6 人')
        expect(second.locator('#presence')).to_have_text('2 / 6 人')
        expect(other.locator('#presence')).to_have_text('1 / 6 人')
        first.locator('#browsePhrases').click()
        first.locator('#phraseQuery').fill('kskbl')
        first.locator('#phraseResults button').first.click()
        expect(second.locator('#messages')).to_contain_text('kskbl')
        expect(other.locator('#messages')).to_be_empty()
        expect(second.locator('#danmuLayer .danmu')).to_have_count(1)
        for theme in ['football','basketball','esports']:
            first.locator('#venueTheme').select_option(theme)
            expect(first.locator('#stage')).to_have_attribute('data-venue-theme',theme)
        first.locator('#openSeatMap').click()
        first.locator('[data-seat="B04"]').click()
        expect(first.locator('#seatStatus')).to_have_text('B04 · 已入座',timeout=15000)
        expect(second.locator('#stage')).to_have_attribute('data-visible-players','1')
        first.locator('#smokeAction').click()
        expect(first.locator('#smokeView')).to_be_visible()
        expect(second.locator('[data-reaction-effect="smoke"]')).to_be_visible()
        expect(second.locator('#smokeView')).to_have_count(0)
        expect(other.locator('[data-reaction-effect="smoke"]')).to_have_count(0)
        assert not errors, errors
        browser.close()


def test_home_waits_for_entry_and_switches_panels_exclusively():
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=browser.new_page()
        errors=[]; connections=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('request',lambda request:connections.append(request.url) if '/arena-room/events?' in request.url else None)
        # The rotating highlights keep streaming. Wait for the lobby to be interactive.
        page.goto(URL,wait_until='domcontentloaded')
        expect(page.locator('#publicEnter')).to_be_enabled()
        expect(page.locator('#homeRoleBtn')).to_be_visible()
        expect(page.locator('#presence')).to_have_text('请选择观赛厅')
        page.locator('#homeRoleBtn').click()
        expect(page.locator('#teamPanel')).to_be_visible()
        page.locator('[data-style="milk-dragon"]').click()
        page.locator('#homeStatsBtn').click()
        expect(page.locator('#teamPanel')).to_be_hidden()
        expect(page.locator('#statsPanel')).to_be_visible()
        page.locator('#homeRoleBtn').click()
        expect(page.locator('#statsPanel')).to_be_hidden()
        assert not connections
        assert not errors
        browser.close()


def test_invitation_and_hall_survive_reload_and_shared_link():
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=browser.new_page()
        page.goto(URL)
        page.locator('[data-tab="guest"]').click()
        page.locator('#inviteCode').fill('REFRESH123')
        page.locator('#guestJoin').click()
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        page.locator('#venueTheme').select_option('basketball')
        page.locator('#roomCapacity').select_option('16')
        expect(page.locator('#presence')).to_have_text('1 / 16 人')
        shared_url=page.url
        page.reload(wait_until='networkidle')
        expect(page.locator('#home')).to_be_hidden()
        expect(page.locator('#stage')).to_have_attribute('data-venue-theme','basketball')
        expect(page.locator('#roomCapacity')).to_have_value('16')
        expect(page.locator('#presence')).to_have_text('1 / 16 人')
        guest=browser.new_page();guest.goto(shared_url)
        expect(guest.locator('#presence')).to_have_text('2 / 16 人')
        expect(guest.locator('#home')).to_be_hidden()
        browser.close()


def test_full_live_link_joins_same_room_as_id_and_invalid_input_stays_home():
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=browser.new_page()
        # Third-party playback is outside this room-entry regression.
        page.route('https://liveshare.huya.com/**',lambda route:route.fulfill(status=200,body='test player'))
        page.goto(URL)
        dialogs=[]
        page.on('dialog',lambda dialog:(dialogs.append(dialog.message),dialog.dismiss()))
        page.locator('#publicRoomId').fill('not a room')
        page.locator('#publicEnter').click()
        expect(page.locator('#home')).to_be_visible()
        assert not dialogs
        expect(page.locator('#publicRoomIdError')).to_be_visible()
        expect(page.locator('#publicRoomId')).to_be_focused()
        page.locator('#publicRoomId').fill('https://www.huya.com/660000?from=share')
        page.locator('#publicEnter').click()
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        assert 'roomId=660000' in page.url
        expect(page.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/660000')
        guest=browser.new_page()
        guest.route('https://liveshare.huya.com/**',lambda route:route.fulfill(status=200,body='test player'))
        guest.goto(URL+'#mode=public&platform=huya&roomId=660000')
        expect(guest.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/660000')
        expect(guest.locator('#presence')).to_have_text('2 / 6 人')
        browser.close()


@pytest.mark.parametrize('width',[320,768])
def test_home_entry_fits_narrow_screens(width):
    with sync_playwright() as p:
        browser=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True)
        page.goto(URL)
        page.locator('[data-tab="guest"]').click()
        for selector in ['#inviteCode','#guestJoin']:
            bounds=page.locator(selector).bounding_box()
            assert bounds['x']>=0 and bounds['x']+bounds['width']<=width
        page.locator('#inviteCode').fill('MOBILE123')
        page.locator('#guestJoin').click()
        expect(page.locator('#home')).to_be_hidden()
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        browser.close()
