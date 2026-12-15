from playwright.sync_api import expect
from test_social import viewer,menu


def tune(page,channel):
    menu(page,'settings')
    page.select_option('#streamPlatform','huya')
    page.fill('#streamId',channel)
    page.click('#connectSource')
    expect(page.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/'+channel)


def share(page):
    menu(page,'roomShare')
    page.fill('#sharedUrl','https://www.huya.com/660000')
    page.click('#linkForm button')
    expect(page.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/660000')


def follow(page):
    menu(page,'roomShare')
    expect(page.locator('#followLink')).to_have_text('加入观看',timeout=2000)
    page.click('#followLink')
    expect(page.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/660000')


def test_personal_channel_can_rejoin_in_one_click(viewer):
    a,b=viewer('123882',public=True),viewer('123882',public=True)
    share(a)
    follow(b)
    tune(b,'123456')
    follow(b)


def test_end_of_shared_view_restores_personal_channel(viewer):
    a,b=viewer('123883',public=True),viewer('123883',public=True)
    tune(b,'123456')
    share(a)
    follow(b)
    a.click('#exitArena')
    expect(b.locator('#presence')).to_have_text('1 / 6 人')
    expect(b.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/123456',timeout=1800)


def test_watch_focus_suppresses_incoming_hands(viewer):
    a,b=viewer('QUIET01'),viewer('QUIET01')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    b.click('#watchNow')
    a.click('#presence')
    a.locator('#spectatorList button').first.click()
    a.locator('#spectatorList').get_by_text('击掌').click()
    expect(a.locator('#handView')).to_be_visible()
    b.wait_for_timeout(330)
    assert not b.locator('#handView').is_visible()
    b.click('#watchBack')
    expect(b.locator('#gestureReply')).to_be_hidden()
    expect(b.locator('#fanToast')).to_be_hidden()


def test_switch_to_focus_cancels_armed_throw(viewer):
    a,b=viewer('QUIET02'),viewer('QUIET02')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    a.click('#extraReactions')
    a.click('#throwTray [data-prop=leaf]')
    expect(a.locator('#tossReady')).to_be_visible()
    a.click('#watchNow')
    a.click('#watchBack')
    assert not a.locator('#tossReady').is_visible()
