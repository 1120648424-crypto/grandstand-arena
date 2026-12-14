from playwright.sync_api import expect
from test_social import viewer, menu

def wallet(page):
    return page.evaluate('JSON.parse(localStorage.getItem("arena.fan.v1"))')

def seed(page, **fields):
    value=wallet(page)
    value.update(fields)
    page.evaluate("v=>localStorage.setItem('arena.fan.v1',JSON.stringify(v))", value)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#presence')).to_contain_text('/ 6')

def interact(page, action):
    menu(page,'roomSocial')
    page.locator('#spectatorList button').first.click()
    page.locator('#spectatorList').get_by_text(action).click()

def test_partner_hands_and_round(viewer):
    a,b=viewer('HANDS01'),viewer('HANDS01',375)
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    interact(a,'击掌')
    for p in (a,b):
        expect(p.locator('#handView')).to_have_attribute('data-gesture','击掌')
    a.wait_for_timeout(710)
    a.screenshot(path='/tmp/arena-high5.png')
    expect(b.locator('#handView')).to_be_hidden()
    interact(a,'碰杯')
    for p in (a,b):
        expect(p.locator('#handView')).to_have_attribute('data-gesture','碰杯')
    b.wait_for_timeout(526)
    b.screenshot(path='/tmp/arena-clink.png')
    assert wallet(a)['points']==18 and wallet(a)['cups']==1
    assert wallet(b)['points']==20 and not wallet(b).get('cups')
    expect(a.locator('#handView')).to_be_hidden()
    expect(b.locator('#gestureReply')).to_contain_text('回请一轮')
    b.click('#gestureReply')
    expect(a.locator('#handView')).to_have_attribute('data-gesture','碰杯')
    expect(b.locator('#gestureReply')).to_be_hidden()
    expect(b.locator('#sipFeedback')).to_contain_text('余 18 积分')
    assert wallet(a)['points']==18 and wallet(b)['points']==18
    expect(b.locator('#handView')).to_be_hidden()
    interact(b,'拥抱')
    expect(a.locator('#handView')).to_have_attribute('data-gesture','拥抱')
    a.click('#exitArena')
    expect(a.locator('#handView')).to_be_hidden()

def test_self_drink_progress_and_blur(viewer):
    p=viewer('CUPS01')
    seed(p,cups=8,points=2,smokes=4)
    p.click('#extraReactions')
    p.screenshot(path='/tmp/arena-drinkmenu.png')
    p.click('[data-type=drink]')
    expect(p.locator('#handView')).to_have_attribute('data-gesture','喝酒')
    p.keyboard.press('b')
    assert wallet(p)['points']==1 and wallet(p)['cups']==9
    assert not p.locator('body').get_attribute('data-haze')
    p.wait_for_timeout(630)
    p.screenshot(path='/tmp/arena-sip.png')
    expect(p.locator('#handView')).to_be_hidden()
    p.reload(wait_until='domcontentloaded')
    expect(p.locator('#presence')).to_have_text('1 / 6 人')
    p.keyboard.press('b')
    expect(p.locator('body')).to_have_attribute('data-haze','cups')
    expect(p.locator('#stage')).to_have_css('filter','blur(6px)')
    assert wallet(p)['smokes']==4 and wallet(p)['cups']==0 and wallet(p)['points']==0
    p.wait_for_timeout(2460)
    expect(p.locator('#stage')).to_have_css('filter','blur(6px)')
    expect(p.locator('#stage')).to_have_css('filter','none',timeout=1150)
    p.keyboard.press('b')
    expect(p.locator('#sipFeedback')).to_contain_text('积分不足')
    expect(p.locator('#handView')).to_be_hidden()
    assert wallet(p)['cups']==0
    p.click('#smokeAction')
    expect(p.locator('body')).to_have_attribute('data-haze','smokes')
    p.click('#smokeAction')
    assert wallet(p)['smokes']==0
    p.wait_for_timeout(2350)
    expect(p.locator('#stage')).to_have_css('filter','blur(6px)')
    expect(p.locator('#stage')).to_have_css('filter','none',timeout=1200)

def test_cinema_game_and_plaza(viewer):
    p=viewer('CUPS02',390)
    p.click('#watchNow')
    p.click('#watchBar [data-drink]')
    expect(p.locator('#handView')).to_be_visible()
    assert wallet(p)['points']==19
    p.click('#watchBack')
    p.click('#fanToggle')
    p.click('[data-tab-f=explore]')
    p.locator('#fDestinations button').nth(5).click()
    p.click('#fStation button')
    expect(p.locator('#handView')).to_be_hidden()
    p.click('#matchOverlay [data-drink]')
    expect(p.locator('#handView')).to_be_visible()
    assert wallet(p)['points']==18
    p.click('#gameReturn')
    p.click('#fBack')
    p.locator('#fDestinations button').nth(1).click()
    expect(p.locator('#handView')).to_be_hidden()
    p.keyboard.press('r')
    expect(p.locator('#fMap')).to_have_attribute('data-motion','sip')
    assert wallet(p)['points']==17 and wallet(p)['cups']==3

def test_complete_cycles_and_room_isolation(viewer):
    a,b=viewer('CUPS03'),viewer('CUPS03')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    for n in range(1,11):
        a.keyboard.press('b')
        expect(a.locator('#handView')).to_have_attribute('data-gesture','喝酒')
        assert wallet(a)['cups']==n%10
        if n<10:
            assert not a.locator('body').get_attribute('data-haze')
        else:
            expect(a.locator('body')).to_have_attribute('data-haze','cups')
        expect(a.locator('#handView')).to_be_hidden()
    assert wallet(a)['points']==10 and wallet(b)['points']==20
    expect(b.locator('#stage')).to_have_css('filter','none')
    expect(a.locator('#stage')).to_have_css('filter','none')
    for n in range(1,6):
        a.click('#smokeAction')
        assert wallet(a)['smokes']==n%5
        if n==5:
            expect(a.locator('body')).to_have_attribute('data-haze','smokes')
            expect(b.locator('#stage')).to_have_css('filter','none')
        else:
            assert not a.locator('body').get_attribute('data-haze')
        expect(a.locator('#smokeView')).to_be_hidden()
    assert not wallet(b).get('smokes')
    expect(a.locator('#stage')).to_have_css('filter','none')


def test_rejected_round_and_insufficient_funds(viewer):
    a,b=viewer('CUPS04'),viewer('CUPS04')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    def reject(route):
        if '"value":"碰杯"' in (route.request.post_data or ''):
            route.fulfill(status=409)
        else:
            route.continue_()
    a.route('**/arena-room/action?*',reject)
    interact(a,'碰杯')
    expect(a.locator('#fanToast')).to_contain_text('重试')
    expect(a.locator('#drinkBalance')).to_have_text('余额 20 积分')
    assert wallet(a)['points']==20 and not wallet(a).get('cups')
    expect(b.locator('#handView')).to_be_hidden()
    seed(a,points=1)
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    interact(a,'碰杯')
    expect(a.locator('#sipFeedback')).to_contain_text('积分不足')
    assert wallet(a)['points']==1

def test_seated_and_third_person_solo(viewer):
    a,b=viewer('CUPS05'),viewer('CUPS05')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    a.click('#autoSeat')
    expect(a.locator('#seatStatus')).to_contain_text('已入座',timeout=15000)
    a.keyboard.press('b')
    expect(a.locator('#handView')).to_be_visible()
    expect(b.locator('#handView')).to_be_hidden()
    assert wallet(a)['points']==19
    menu(b,'viewPerson')
    b.keyboard.press('b')
    expect(b.locator('#sipFeedback')).to_contain_text('已喝 1/10')
    expect(b.locator('#handView')).to_be_hidden()
    assert wallet(b)['points']==19
