import os
import pytest
from playwright.sync_api import sync_playwright,expect

URL=os.getenv("VENUE_TEST_URL","http://127.0.0.1:4173")

@pytest.fixture
def page():
    with sync_playwright() as api:
        browser=api.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None)
        p=browser.new_page(viewport={'width':785,'height':750},reduced_motion="reduce")
        p.set_default_timeout(6000)
        errors=[]
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.route('**/liquipedia.net/**',lambda r:r.abort())
        p.route('**/arena-live',lambda r:r.fulfill(json={'games':[],'unavailable':[]}))
        yield p
        browser.close()
        assert not errors,errors

def enter(page):
    page.goto(URL+'#mode=guest&room=PLAZACHECK',wait_until='domcontentloaded')
    expect(page.locator('#presence')).to_contain_text(' / 6 人')

def test_walk_all_interiors(page):
    enter(page)
    page.click('#fanToggle')
    page.click('[data-tab-f=explore]')
    choices=page.locator('#fDestinations button')
    expect(choices).to_have_count(9)
    for i,name in enumerate(choices.all_text_contents()):
        choices.nth(i).click()
        place=page.locator('#fMap')
        expect(place).to_have_attribute('data-place',name)
        expect(place).to_have_attribute('data-position','0.00,2.31')
        page.locator('#fMap canvas').focus()
        page.keyboard.down('w')
        page.wait_for_function("Number(document.querySelector('#fMap').dataset.position.split(',')[1])<1.94")
        page.keyboard.up('w')
        expect(page.locator('#fStation button')).to_be_visible()
        page.screenshot(path=f'/tmp/arena-interior-{i}.png')
        page.click('#fBack')
        expect(choices.first).to_be_visible()
    page.locator('#fMap canvas').click(position={'x':page.locator('#fMap canvas').bounding_box()['width']*.5,'y':35})
    expect(page.locator('#fBack')).to_be_visible()

def test_shop_and_private_gaze(page):
    enter(page)
    stage=page.locator('#stage')
    expect(stage).to_have_attribute('data-cat-facing','screen')
    page.click('#fanToggle')
    page.click('[data-tab-f=me]')
    expect(page.locator('#fShop .gear')).to_have_count(33)
    duck=page.locator('[data-item=duck]')
    duck.get_by_role('button',name='试穿头顶小黄鸭').click()
    expect(page.locator('#tryOn')).to_be_visible()
    expect(page.locator('#fPoints')).to_contain_text('20 积分')
    page.screenshot(path='/tmp/arena-shop.png')
    duck.get_by_text('8 积分兑换').click()
    expect(page.locator('#fPoints')).to_contain_text('12 积分')
    page.wait_for_function("JSON.parse(localStorage.getItem('arena.appearance')).charm==='duck'")
    page.reload(wait_until='domcontentloaded')
    page.click('#fanToggle')
    page.click('[data-tab-f=me]')
    duck.get_by_text('卸下').click()
    duck.get_by_text('装备').click()
    expect(page.locator('#fPoints')).to_contain_text('12 积分')
    page.click('#fanToAc')
    expect(stage).to_have_attribute('data-cat-facing','screen')
    page.fill('#acInput','我喜欢哪个球员')
    page.press('#acInput','Enter')
    expect(stage).to_have_attribute('data-cat-facing','viewer')
    expect(stage).to_have_attribute('data-cat-facing','screen',timeout=5000)

def test_preview_and_prediction(page):
    page.set_viewport_size({'width':360,'height':720})
    page.route('**/arena-schedule',lambda r:r.fulfill(json={'games':[],'unavailable':[]}))
    page.route('**/arena-broadcasts',lambda r:r.fulfill(json={'games':[]}))
    page.route('**/www.thesportsdb.com/**',lambda r:r.fulfill(json={'events':[
        dict(strSport='Basketball',strLeague='东区联赛',strHomeTeam='星河队',strAwayTeam='野狼队'),
        dict(strSport='Soccer',strLeague='杯赛',strHomeTeam='甲',strAwayTeam='乙',strStatus='FT',intHomeScore='3',intAwayScore='1')]}))
    page.goto(URL,wait_until='domcontentloaded')
    cards=page.locator('#homeSchedule button')
    expect(page.locator('#homeSchedule')).to_contain_text('星河队')
    expect(cards).to_have_count(5)
    for card in cards.all():
        card.click()
        expect(page.locator('#fixturePreview')).to_be_visible()
        for name in card.locator('b').all_text_contents():
            expect(page.locator('.fixture-duel')).to_contain_text(name)
        assert page.locator('#fixturePreview').evaluate('e=>e.scrollWidth<=e.clientWidth')
        if '杯赛' in card.inner_text():
            expect(page.locator('#fixtureScore')).to_contain_text('3 ∶ 1')
            expect(page.locator('#fixtureForm')).to_be_hidden()
        else:
            expect(page.locator('#fixtureLabel')).to_contain_text('比分预测')
        page.keyboard.press('Escape')
    basket=cards.filter(has_text='星河队')
    basket.click()
    page.fill('#predictionA','123')
    page.fill('#predictionB','120')
    page.click('#fixtureForm button')
    page.screenshot(path='/tmp/arena-fixture.png')
    page.reload(wait_until='domcontentloaded')
    basket.click()
    expect(page.locator('#fixtureNote')).to_contain_text('123 ∶ 120')
    page.click('#fixtureDelete')
    expect(page.locator('#fixtureDelete')).to_be_hidden()
    page.click('#fixtureEnter')
    expect(page.locator('#publicRoomId')).to_be_focused()

def test_try_on_from_display_and_walk_collision(page):
    enter(page)
    page.click('#fanToggle')
    page.click('[data-tab-f=explore]')
    page.get_by_role('button',name='球迷商店',exact=True).click()
    place=page.locator('#fMap')
    expect(place).to_have_attribute('data-position','0.00,2.31')
    canvas=place.locator('canvas')
    rect=canvas.bounding_box()
    page.screenshot(path='/tmp/arena-store-display.png')
    canvas.click(position={'x':rect['width']*.1,'y':rect['height']*.48})
    expect(page.locator('#tryName')).to_have_text('头顶小黄鸭')
    page.click('#tryBuy')
    expect(page.locator('#storePoints')).to_have_text('12 积分')
    for choice in page.locator('#fShop .try-gear').all():
        choice.click()
        expect(page.locator('#tryOn')).to_be_visible()
        page.get_by_role('button',name='结束试穿').click()
    expect(page.locator('#storePoints')).to_have_text('12 积分')
    page.click('[data-tab-f=explore]')
    canvas.focus()
    page.keyboard.down('w')
    page.wait_for_timeout(1550)
    page.keyboard.up('w')
    assert -1.44 < float(place.get_attribute('data-position').split(',')[1]) < -.5


def test_tapped_pad_moves_over_frames_and_stops(page):
    enter(page)
    page.click('#mouseLookToggle')
    before,immediate=page.evaluate("""()=>{
        const z=()=>Number(document.querySelector('#seatStatus').dataset.playerPosition.split(',')[1]);
        const before=z();
        document.querySelector('[data-step=forward]').click();
        return [before,z()];
    }""")
    assert immediate==before
    page.wait_for_function("start=>+document.querySelector('#seatStatus').dataset.playerPosition.split(',')[1]<start-.1",arg=before)
    page.wait_for_timeout(420)
    stop=page.locator('#seatStatus').get_attribute('data-player-position')
    assert .1<before-float(stop.split(',')[1])<.7
    page.wait_for_timeout(200)
    assert page.locator('#seatStatus').get_attribute('data-player-position')==stop

def explore(p,index):
    p.click('#plazaShortcut')
    p.locator('#fDestinations button').nth(index).click()
    expect(p.locator('#fMap')).to_have_attribute('data-position','0.00,2.31')

def tap_object(p,x,y):
    canvas=p.locator('#fMap canvas')
    rect=canvas.bounding_box()
    canvas.click(position={'x':rect['width']*x,'y':rect['height']*y})

def test_stool_touch_keyboard_exit_and_cancel(page):
    enter(page)
    explore(page,1)
    place=page.locator('#fMap')
    tap_object(page,.363,.425)
    expect(place).to_have_attribute('data-motion','seated')
    expect(place).to_have_attribute('data-seat','2')
    page.keyboard.press('e')
    expect(place).to_have_attribute('data-position','-1.36,0.22')
    tap_object(page,.83,.425)
    page.keyboard.press('w')
    expect(place).to_have_attribute('data-motion','free')
    expect(place).to_have_attribute('data-seat','')

def test_glass_sip_refill_and_leave_during_animation(page):
    enter(page)
    explore(page,1)
    place=page.locator('#fMap')
    tap_object(page,.5,.325)
    for left in [2,1,0]:
        expect(place).to_have_attribute('data-motion','sip')
        expect(place).to_have_attribute('data-sips',str(left))
        if left: page.keyboard.press('r')
    page.get_by_role('button',name='续杯').click()
    expect(place).to_have_attribute('data-sips','3')
    page.keyboard.press('r')
    expect(place).to_have_attribute('data-motion','sip')
    page.click('#fBack')
    expect(place).to_have_attribute('data-motion','free')
    page.locator('#fDestinations button').nth(1).click()
    page.keyboard.press('e')
    expect(place).to_have_attribute('data-sips','3')

def test_vip_sofa_drink_and_table_collision(page):
    enter(page)
    explore(page,4)
    place=page.locator('#fMap')
    page.keyboard.down('w')
    page.wait_for_function("Number(document.querySelector('#fMap').dataset.position.split(',')[1])<1.18")
    page.keyboard.up('w')
    assert float(place.get_attribute('data-position').split(',')[1])>=.95
    page.keyboard.press('e')
    expect(place).to_have_attribute('data-motion','seated')
    pos=place.get_attribute('data-position')
    page.keyboard.press('r')
    expect(place).to_have_attribute('data-sips','2')
    expect(place).to_have_attribute('data-position',pos)
    page.keyboard.press('s')
    expect(place).to_have_attribute('data-motion','free')

def test_esports_chair_and_training_return(page):
    enter(page)
    explore(page,7)
    place=page.locator('#fMap')
    page.keyboard.press('e')
    expect(place).to_have_attribute('data-motion','seated')
    page.click('#fStation button')
    expect(page.locator('#gameHudTitle')).to_contain_text('100 HP')
    expect(page.locator('#stage')).to_have_attribute('data-activity','esports')
    page.click('#gameReturn')
    expect(place).to_be_visible()
    expect(place).to_have_attribute('data-motion','seated')
    page.click('#fInteract button:first-of-type')
    expect(place).to_have_attribute('data-motion','free')

@pytest.mark.parametrize('i,x,y,kind,key',[(5,.714,.56,'basketball','g'),(6,.405,.55,'football','f')])
def test_play_from_actual_ball_without_theme_change(page,i,x,y,kind,key):
    enter(page)
    explore(page,i)
    before=page.url
    tap_object(page,x,y)
    expect(page.locator('#stage')).to_have_attribute('data-activity',kind)
    expect(page.locator('#playBall')).to_be_visible()
    page.keyboard.down(key)
    page.wait_for_timeout(320)
    page.keyboard.up(key)
    expect(page.locator('#playBall')).to_be_disabled()
    page.keyboard.press('Escape')
    expect(page.locator('#fMap')).to_be_visible()
    expect(page.locator('#venueTheme')).to_have_value('esports')
    assert page.url==before

def test_all_furniture_approaches_and_blocked_paths(page):
    enter(page)
    explore(page,1)
    results=page.evaluate("""async()=>{
        const {interior}=await import('/plaza-rooms.js');
        const counts=[];
        for(let i=0;i<9;i++){
            const room=interior(i,'test',()=>{});
            if(!room.free(0,2.31))throw Error('blocked spawn '+i);
            counts.push(room.seats.length);
            for(const chair of room.seats){
                if(room.free(chair.x,chair.z))throw Error('walk through chair '+i);
                for(const from of [{x:0,z:2.31},...room.seats.map(s=>s.approach)]){
                    let p=from;
                    const steps=room.route(from,chair.approach);
                    if(!steps)throw Error('unreachable chair '+i+' / '+chair.number);
                    for(const q of steps){
                        for(let j=0;j<=50;j++){
                            const t=j/50;
                            if(!room.free(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t))throw Error('corner cut '+i);
                        }
                        p=q;
                    }
                }
            }
            if([0,1,2,3,4,5,6,8].includes(i)&&room.clear({x:0,z:2.31},{x:0,z:-3.34}))
                throw Error('passed through obstacle '+i);
        }
        return counts;
    }""")
    assert results==[0,5,0,0,6,0,0,4,0]

def test_seated_stream_stays_mounted_on_court_trip(page):
    page.context.route('https://liveshare.huya.com/**',lambda r:r.fulfill(content_type='text/html',body='test stream'))
    page.goto(URL+'#mode=public&platform=huya&roomId=111407',wait_until='domcontentloaded')
    expect(page.locator('#presence')).to_have_text('1 / 6 人')
    page.evaluate("window.beforeCourt=document.querySelector('#screen iframe')")
    page.click('#autoSeat')
    expect(page.locator('#seatStatus')).to_contain_text('已入座',timeout=14000)
    seat=page.locator('#seatStatus').inner_text()
    page.click('#fanToggle')
    page.click('[data-tab-f=explore]')
    page.locator('#fDestinations button').nth(5).click()
    page.click('#fStation button')
    expect(page.locator('#playBall')).to_be_visible()
    page.click('#gameReturn')
    expect(page.locator('#fMap')).to_be_visible()
    expect(page.locator('#seatStatus')).to_have_text(seat)
    assert page.evaluate("beforeCourt===document.querySelector('#screen iframe')&&document.body.classList.contains('seat-cinema')")
