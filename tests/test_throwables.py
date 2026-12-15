from playwright.sync_api import expect
from test_social import viewer


def arm(p,prop='egg'):
    p.click('#extraReactions')
    p.click('#throwTray [data-prop='+prop+']')
    expect(p.locator('#tossReady')).to_be_visible()


def throw(p,x=450,y=383):
    p.mouse.move(p.viewport_size["width"]//2,408)
    p.mouse.down()
    p.mouse.move(x,y,steps=4)
    p.wait_for_timeout(455)
    assert p.locator('#throwPower').evaluate('m=>m.value')>0
    p.mouse.up()
    expect(p.locator('#tossReady')).to_be_hidden()


def test_free_flight_and_dodge(viewer):
    a,b=viewer('FREETHROW'),viewer('FREETHROW')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    b.keyboard.down('w')
    b.wait_for_timeout(810)
    b.keyboard.up('w')
    expect(a.locator('#stage')).to_have_attribute('data-walking-players','0')
    a.screenshot(path='/tmp/arena-before-throw.png')
    arm(a)
    throw(a)
    expect(b.locator('#throwHits [data-hit=egg]')).to_be_visible()
    expect(a.locator('#throwFeed')).to_contain_text('观众 2')
    b.click('#gestureReply')
    expect(b.locator('#tossReady')).to_be_visible()
    b.keyboard.press('Escape')
    a.wait_for_timeout(1050)
    arm(a,'tomato')
    throw(a)
    b.keyboard.down('d')
    try:
        expect(a.locator('#throwFeed')).to_contain_text('落空')
        expect(b.locator('#throwHits')).to_be_empty()
    finally:
        b.keyboard.up('d')


def test_props_unlock_and_cancel(viewer):
    a=viewer('PROPS01',375)
    arm(a,'leaf')
    a.keyboard.press('Escape')
    expect(a.locator('#tossReady')).to_be_hidden()
    a.click('#extraReactions')
    a.screenshot(path='/tmp/arena-prop-tray.png')
    a.click('#throwTray [data-prop=duck]')
    a.click('[data-item=prop-duck] button')
    expect(a.locator('#storePoints')).to_contain_text('16 积分')
    a.reload(wait_until='domcontentloaded')
    expect(a.locator('#presence')).to_contain_text('/ 6')
    arm(a,'duck')
    a.mouse.click(185,410)
    expect(a.locator('#throwFeed')).to_contain_text('尖叫鸭 落空')
    assert a.evaluate("JSON.parse(localStorage.getItem('arena.fan.v1')).points")==16


def plaza(p):
    p.click('#fanToggle')
    p.click('[data-tab-f=explore]')


def test_plaza_peers_and_interiors(viewer):
    a,b,c=viewer('MAP01'),viewer('MAP01'),viewer('MAP02')
    plaza(a)
    plaza(b)
    plaza(c)
    expect(a.locator('#nearFans')).to_contain_text('2 人')
    expect(c.locator('#nearFans')).to_contain_text('1 人')
    a.click('#plazaWave')
    b.screenshot(path='/tmp/arena-peers.png')
    a.click('#fDestinations button:text("球迷酒吧")')
    expect(b.locator('#nearFans')).to_contain_text('1 人')
    b.click('#fDestinations button:text("球迷酒吧")')
    expect(a.locator('#nearFans')).to_contain_text('2 人')
    a.click('#plazaThrow')
    a.click('#plazaTray [data-prop=egg]')
    a.locator('#fMap canvas').click(position={'x':45,'y':125})
    expect(a.locator('#throwFeed')).to_contain_text('落空')
    b.click('#fBack')
    expect(a.locator('#nearFans')).to_contain_text('1 人')
    expect(b.locator('#nearFans')).to_contain_text('1 人')


def test_click_standing_cat(viewer):
    page=viewer('CATCLICK')
    page.mouse.click(653,475)
    expect(page.locator('#companionPanel')).to_be_visible()
    expect(page.locator('#acInput')).to_be_focused()


def test_seated_free_aim_without_choosing_a_peer(viewer):
    p=viewer('FREESEAT',375)
    p.click('#autoSeat')
    expect(p.locator('#seatStatus')).to_contain_text('已入座',timeout=18000)
    p.wait_for_function("document.body.classList.contains('seat-cinema') && !document.body.dataset.seatTransition")
    arm(p,'bottle')
    expect(p.locator('#stage')).to_have_attribute('data-perspective','third')
    expect(p.locator('#spectatorPanel')).to_be_hidden()
    p.wait_for_timeout(600)
    throw(p,180,350)
    expect(p.locator('#throwFeed')).to_contain_text('水瓶 落空')
    expect(p.locator('#seatStatus')).to_contain_text('已入座')
