from playwright.sync_api import expect
from test_social import viewer


def arm(p,prop='egg'):
    p.click('#extraReactions')
    p.click('#throwTray [data-prop='+prop+']')
    expect(p.locator('#tossReady')).to_be_visible()


def throw(p,x=450,y=500):
    expect(p.locator('#tossHint')).to_contain_text('点人物或空地投掷')
    expect(p.locator('#throwPower')).to_have_count(0)
    p.mouse.click(x,y)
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
    a.click('#cancelToss')
    expect(a.locator('#tossReady')).to_be_hidden()
    expect(a.locator('#throwFeed')).to_be_empty()
    a.click('#extraReactions')
    a.screenshot(path='/tmp/arena-prop-tray.png')
    a.click('#throwTray [data-prop=duck]')
    a.click('[data-item=prop-duck] button')
    expect(a.locator('#storePoints')).to_contain_text('16 积分')
    a.reload(wait_until='domcontentloaded')
    expect(a.locator('#presence')).to_contain_text('/ 6')
    arm(a,'duck')
    a.mouse.click(185,525)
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
    b.click('#plazaThrow')
    b.click('#plazaTray [data-prop=leaf]')
    canvas=b.locator('#fMap canvas')
    bounds=canvas.bounding_box()
    canvas.click(position={'x':bounds['width']*.468,'y':bounds['height']*.49})
    for player in [a,b]:
        expect(player.locator('#throwFeed')).to_contain_text('观众 2 → 观众 1 · 菜叶')
    expect(c.locator('#throwFeed')).to_be_empty()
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


def test_movement_and_menu_do_not_consume_throw(viewer):
    p=viewer('CLICKMOVE')
    arm(p)
    p.click('#extraReactions')
    expect(p.locator('#tossReady')).to_be_visible()
    p.click('#extraReactions')
    p.keyboard.down('w')
    try:
        p.wait_for_timeout(280)
        def z():
            return float(p.locator('#seatStatus').get_attribute('data-player-position').split(',')[1])
        before=z()
        throw(p,510,510)
        p.wait_for_timeout(450)
        assert z()<before-.4
    finally:
        p.keyboard.up('w')
    expect(p.locator('#throwFeed')).to_contain_text('鸡蛋 落空')


def test_click_seated_peer(viewer):
    a,b=viewer('TAPSEAT'),viewer('TAPSEAT')
    b.click('#autoSeat')
    expect(b.locator('#seatStatus')).to_contain_text('已入座',timeout=18000)
    seat=b.locator('#seatStatus').inner_text()
    a.wait_for_timeout(400)
    arm(a)
    throw(a,359 if '04' in seat else 541,458)
    for p in [a,b]:
        expect(p.locator('#throwFeed')).to_contain_text('观众 1 → 观众 2 · 鸡蛋')
    expect(b.locator('#seatStatus')).to_have_text(seat)


def test_choose_and_throw_while_walking_in_plaza(viewer):
    p=viewer('MAPMOVE')
    plaza(p)
    p.click('#fDestinations button:text("球迷酒吧")')
    canvas=p.locator('#fMap canvas')
    canvas.focus()
    def x():
        return float(p.locator('#fMap').get_attribute('data-position').split(',')[0])
    p.keyboard.down('d')
    try:
        p.click('#plazaThrow')
        p.click('#plazaTray [data-prop=egg]')
        expect(canvas).to_be_focused()
        before=x()
        canvas.click(position={'x':45,'y':125})
        expect(p.locator('#tossReady')).to_be_hidden()
        p.wait_for_timeout(280)
        assert x()>before+.25
    finally:
        p.keyboard.up('d')
    expect(p.locator('#throwFeed')).to_contain_text('鸡蛋 落空')


def test_throw_at_nearby_peer_at_entrance(viewer):
    a,b=viewer('TAPDOOR'),viewer('TAPDOOR')
    expect(a.locator('#stage')).to_have_attribute('data-visible-players','1')
    a.mouse.click(715,487)
    expect(a.locator('#spectatorName')).to_have_text('观众 2')
    a.click('#spectatorList [data-prop=egg]')
    throw(a,715,487)
    for p in [a,b]:
        expect(p.locator('#throwFeed')).to_contain_text('观众 1 → 观众 2 · 鸡蛋')
