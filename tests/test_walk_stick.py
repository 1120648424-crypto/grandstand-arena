import os
import re

import pytest
from playwright.sync_api import expect, sync_playwright

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')


@pytest.fixture
def phone():
    with sync_playwright() as api:
        browser=api.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None)
        p=browser.new_page(viewport={'width':390,'height':814},has_touch=True,is_mobile=True)
        errors=[]
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.route(re.compile('^https://'),lambda route:route.fulfill(body=''))
        p.goto(URL+'#mode=guest&room=JOYTOUCH',wait_until='domcontentloaded')
        expect(p.locator('#presence')).to_have_text('1 / 6 人')
        expect(p.locator('#walkStick')).to_be_visible()
        session=p.context.new_cdp_session(p)
        box=p.locator('#walkStick').bounding_box()
        def touch(event,*points,first_id=1):
            session.send('Input.dispatchTouchEvent',dict(type='touch'+event,touchPoints=[
                dict(id=i+first_id,x=box['x']+box['width']/2+x,y=box['y']+box['height']/2+y)
                for i,(x,y) in enumerate(points)]))
        yield p,touch
        browser.close()
        assert not errors,errors


def position(p):
    return tuple(map(float,p.locator('#seatStatus').get_attribute('data-player-position').split(',')))


def check_stop(p):
    expect(p.locator('#walkStick[data-held]')).to_have_count(0)
    p.wait_for_timeout(160)
    end=position(p)
    p.wait_for_timeout(300)
    assert position(p)==end


def test_thumb_range_diagonals_release_and_rotation(phone):
    p,touch=phone
    start=position(p)
    touch('Start',(0,0))
    touch('Move',(2,-2))
    p.wait_for_timeout(220)
    assert position(p)==start
    touch('Move',(0,-14))
    p.wait_for_timeout(510)
    slow=position(p)
    assert .08<start[1]-slow[1]<1.1
    touch('Move',(94,-94))
    p.wait_for_timeout(520)
    touch('End')
    check_stop(p)
    x,z=position(p)
    assert x>slow[0]+.4 and z<slow[1]-.4
    touch('Start',(-27,27))
    p.wait_for_timeout(450)
    touch('Cancel')
    check_stop(p)
    assert position(p)[0]<x and position(p)[1]>z
    touch('Start',(0,-26))
    p.set_viewport_size({'width':814,'height':390})
    expect(p.locator('#walkStick')).to_be_hidden()
    expect(p.locator('#walkTools [data-step]:visible')).to_have_count(4)
    check_stop(p)
    touch('End')


def test_turn_and_walk_with_two_fingers(phone):
    p,touch=phone
    initial=position(p)
    touch('Start',(0,-36))
    touch('Start',(0,-36),(218,-314))
    touch('Move',(0,-36),(122,-320))
    touch('Move',(0,-36),(95,-330))
    p.wait_for_timeout(530)
    touch('End')
    check_stop(p)
    x,z=position(p)
    assert z<initial[1]-.45 and x<initial[0]-.15
    assert not p.locator('#stage').evaluate("s=>s.classList.contains('is-looking')")
    p.tap('#chatToggle')
    expect(p.locator('#msg')).to_be_focused()


def test_switch_view_while_walking_and_seated(phone):
    p,touch=phone
    p.tap('#viewToggle')
    expect(p.locator('#stage')).to_have_attribute('data-perspective','third')
    for control in ['#viewPerson','#quickView','#viewToggle']:
        expect(p.locator(control)).to_have_text('第一人称')
    start=position(p)
    touch('Start',(0,-35))
    p.wait_for_timeout(430)
    touch('End')
    check_stop(p)
    assert position(p)[1]<start[1]-.25
    p.tap('#autoSeat')
    expect(p.locator('#seatStatus')).to_contain_text('已入座',timeout=16000)
    expect(p.locator('body')).to_have_class(re.compile('seat-cinema'))
    expect(p.locator('#walkStick')).to_be_hidden()
    seat=p.locator('#seatStatus').inner_text()
    for expected in ('third','first','third'):
        p.tap('#viewToggle')
        expect(p.locator('#stage')).to_have_attribute('data-perspective',expected)
        expect(p.locator('#viewToggle')).to_be_enabled()
        if expected=='third':
            expect(p.locator('body')).not_to_have_class(re.compile('seat-cinema'))
        else:
            expect(p.locator('body')).to_have_class(re.compile('seat-cinema'))
        expect(p.locator('#seatStatus')).to_have_text(seat)
        expect(p.locator('#walkStick')).to_be_hidden()
    p.tap('#walkToggle')
    expect(p.locator('#walkStick')).to_be_visible()
    p.tap('#viewToggle')
    expect(p.locator('#stage')).to_have_attribute('data-perspective','first')


def test_tap_scene_while_steering(phone):
    p,touch=phone
    p.tap('#extraReactions')
    p.tap('#throwTray [data-prop=egg]')
    expect(p.locator('#tossReady')).to_be_visible()
    touch('Start',(0,-35))
    p.wait_for_timeout(310)
    start=position(p)
    expect(p.locator('#walkStick[data-held]')).to_have_count(1)
    expect(p.locator('#tossReady')).to_be_visible()
    touch('Start',(0,-35),(132,-118))
    expect(p.locator('#tossReady')).to_be_hidden()
    touch('End',(132,-118),first_id=2)
    p.wait_for_timeout(420)
    expect(p.locator('#walkStick[data-held]')).to_have_count(1)
    assert position(p)[1]<start[1]-.38
    touch('End')
    check_stop(p)
    expect(p.locator('#throwFeed')).to_contain_text('落空')
