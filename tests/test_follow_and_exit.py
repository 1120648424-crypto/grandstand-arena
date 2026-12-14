import math
import os
from urllib.parse import parse_qs,urlsplit
import pytest
from playwright.sync_api import sync_playwright,expect

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')


def launch(p):
    return p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)


@pytest.mark.parametrize('key,axis,sign,target',[('w',1,-1,0),('s',1,1,math.pi),('a',0,-1,math.pi/2),('d',0,1,-math.pi/2)])
def test_auto_camera_follows_motion_without_curving_the_walk(key,axis,sign,target):
    with sync_playwright() as p:
        browser=launch(p)
        page=browser.new_page(viewport={'width':1120,'height':780})
        moves=[];errors=[]
        def track(request):
            params=parse_qs(urlsplit(request.url).query)
            if params.get('action')==['move']:moves.append(float(params['yaw'][0]))
        page.on('request',track)
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(URL+'#mode=guest&room=FOLLOWCAM')
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        page.locator('#mouseLookToggle').click()
        expect(page.locator('#mouseLookToggle')).to_contain_text('移动跟随')
        initial=list(map(float,page.locator('#seatStatus').get_attribute('data-player-position').split(',')))
        page.keyboard.down(key)
        page.wait_for_timeout(500)
        page.keyboard.up(key)
        page.wait_for_timeout(800)
        final=list(map(float,page.locator('#seatStatus').get_attribute('data-player-position').split(',')))
        assert (final[axis]-initial[axis])*sign>.3
        assert abs(final[1-axis]-initial[1-axis])<.12
        assert moves
        assert abs(math.atan2(math.sin(moves[-1]-target),math.cos(moves[-1]-target)))<.08
        assert not errors,errors
        browser.close()


def test_return_home_releases_seat_stops_media_and_can_join_again():
    with sync_playwright() as p:
        browser=launch(p)
        first=browser.new_page(viewport={'width':1120,'height':780})
        observer=browser.new_page(viewport={'width':1120,'height':780})
        first.goto(URL+'#mode=guest&room=EXITTEST')
        expect(first.locator('#presence')).to_have_text('1 / 6 人')
        observer.goto(URL+'#mode=guest&room=EXITTEST')
        expect(observer.locator('#presence')).to_have_text('2 / 6 人')
        first.locator('#openSeatMap').click()
        first.locator('[data-seat="B04"]').click()
        expect(first.locator('#seatStatus')).to_have_text('B04 · 已入座',timeout=15000)
        observer.locator('#openSeatMap').click()
        expect(observer.locator('[data-seat="B04"]')).to_have_attribute('data-state','occupied')
        first.locator('#exitArena').click()
        expect(first.locator('#home')).to_be_visible()
        assert '#' not in first.url
        assert first.evaluate('window.ARENA_ENTRY===undefined')
        expect(first.locator('#screen iframe,#screen video')).to_have_count(0)
        expect(observer.locator('#presence')).to_have_text('1 / 6 人')
        expect(observer.locator('[data-seat="B04"]')).to_have_attribute('data-state','available')
        first.locator('[data-tab="guest"]').click()
        first.locator('#inviteCode').fill('EXITTEST')
        first.locator('#guestJoin').click()
        expect(first.locator('#presence')).to_have_text('2 / 6 人')
        expect(first.locator('#home')).to_be_hidden()
        browser.close()


def test_return_home_cancels_a_join_before_server_detection_finishes():
    with sync_playwright() as p:
        browser=launch(p)
        page=browser.new_page()
        delayed=[];connections=[]
        page.route('**/arena-mode',lambda route:delayed.append(route))
        page.on('request',lambda request:connections.append(request.url) if '/arena-room/events?' in request.url else None)
        page.goto(URL+'#mode=guest&room=EXITFAST')
        expect(page.locator('#home')).to_be_hidden()
        page.locator('#exitArena').click()
        expect(page.locator('#home')).to_be_visible()
        delayed[0].continue_()
        page.wait_for_timeout(300)
        assert not connections
        expect(page.locator('#presence')).to_have_text('请选择观赛厅')
        browser.close()


def test_host_game_and_late_cast_are_cleared_on_exit():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True)
        page = browser.new_page(viewport={"width":390,"height":844})
        page.add_init_script("""navigator.mediaDevices.getDisplayMedia=()=>new Promise((resolve,reject)=>{
          window.rejectCast=()=>reject(new DOMException('Canceled','NotAllowedError'));
        });""")
        page.route("https://liveshare.huya.com/**", lambda route: route.fulfill(body="<p>Player</p>", content_type='text/html'))
        page.goto(URL+'#mode=host&room=CASTROOM&platform=huya&roomId=111&theme=basketball&capacity=6')
        expect(page.locator('#roomCodeBar')).to_be_visible()
        page.locator('#fanToggle').click()
        page.locator('[data-tab-f=explore]').click()
        page.locator('#fDestinations button').nth(5).click()
        page.locator('#fStation button').click()
        expect(page.locator('#stage')).to_have_attribute('data-activity','basketball')
        expect(page.locator('#roomCodeBar')).to_be_hidden()
        page.locator('#gameReturn').click()
        page.locator('#fanPanel .dismiss').click()
        expect(page.locator('#roomCodeBar')).to_be_visible()
        page.locator('#castNow').click()
        page.wait_for_function('typeof rejectCast==="function"')
        page.locator('#exitArena').click()
        page.evaluate('rejectCast()')
        expect(page.locator('#home')).to_be_visible()
        expect(page.locator('#castFeedback')).to_have_count(0)
        expect(page.locator('#roomCodeBar')).to_have_count(0)
        browser.close()
