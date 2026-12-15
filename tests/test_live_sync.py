import os
import re
from playwright.sync_api import sync_playwright,expect
from test_social import URL, viewer


def test_scores_refresh_preview_finish_and_recover():
    with sync_playwright() as api:
        browser=api.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None)
        p=browser.new_page(viewport={'width':390,'height':800})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route(re.compile('^https://'),lambda route:route.fulfill(body=''))
        p.route('**/arena-broadcasts',lambda route:route.fulfill(json={'games':[]}))
        game=dict(id='football-22',sport='football',league='英超',source='ESPN',phase='live',
            start='2026-12-15T10:00:00Z',a=1,b=0,left='红队',right='蓝队',clock='45′',seconds=2700,updated=1797300000000)
        online=True
        def board(route):
            if online:route.fulfill(json={'games':[game],'unavailable':[]})
            else:route.fulfill(status=503)
        p.route('**/arena-schedule',board)
        p.add_init_script("""const nativeInterval=window.setInterval;
          window.setInterval=(fn,ms,...args)=>{
            if(ms===20000&&fn.name==='syncVisible')window.syncTick=fn;
            return nativeInterval(fn,ms,...args);
          }""")
        p.goto(URL,wait_until='domcontentloaded')
        expect(p.locator('#homeSchedule')).to_contain_text('1 ∶ 0')
        p.click('#homeStatsBtn')
        p.click('#stats button:text("足球")')
        expect(p.locator('.sport-card')).to_contain_text('1 ∶ 0')
        p.click('.sport-card button:text("预览与预测")')
        p.fill('#predictionA','4')
        game.update(a=2,clock='57′',seconds=3420)
        p.evaluate('syncTick()')
        for selector in ('#homeSchedule','.sport-card','#fixtureVS'):
            expect(p.locator(selector)).to_contain_text('2 ∶ 0')
        expect(p.locator('#predictionA')).to_have_value('4')
        online=False
        p.evaluate("window.dispatchEvent(new Event('online'))")
        expect(p.locator('#fixtureMeta')).to_contain_text('缓存')
        expect(p.locator('.sport-card')).to_contain_text('2 ∶ 0')
        online=True
        game.update(phase='end',a=3,clock='已结束')
        p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(p.locator('#fixtureVS')).to_have_text('3 ∶ 0')
        expect(p.locator('#fixtureForm')).to_be_hidden()
        expect(p.locator('#fixtureMeta')).not_to_contain_text('缓存')
        browser.close()
        assert not errors,errors


def test_four_people_can_chat_across_watch_and_hall(viewer):
    a,b,c,d=[viewer('SYNCCHAT',width) for width in (1120,320,780,920)]
    for p in (a,b,c,d):
        expect(p.locator('#presence')).to_have_text('4 / 6 人')
        expect(p.locator('#stage')).to_have_attribute('data-visible-players','3')
    for p in (a,b):
        p.click('#watchNow')
    b.click('#watchChat')
    b.fill('#msg','看到了吗')
    b.press('#msg','Enter')
    for p in (a,b,c,d):
        expect(p.locator('#messages li')).to_have_text('你 · 看到了吗' if p==b else re.compile('看到了吗'))
        expect(p.locator('#danmuLayer .danmu')).to_be_visible()
    b.click('#chatDanmu')
    c.click('#chatToggle')
    c.fill('#msg','四人同步')
    c.press('#msg','Enter')
    expect(a.locator('#danmuLayer')).to_contain_text('四人同步')
    expect(b.locator('#messages')).to_contain_text('四人同步')
    expect(b.locator('#danmuLayer .danmu')).to_have_count(0)
    expect(d.locator('#messages li')).to_have_count(2)
    c.route('**/arena-room/action?*action=chat*',lambda r:r.fulfill(status=503))
    c.fill('#msg','网络异常')
    c.press('#msg','Enter')
    expect(c.locator('#chatStatus')).to_contain_text('未送达')
    expect(c.locator('#msg')).to_have_value('网络异常')
    expect(c.locator('#messages li')).to_have_count(2)


def test_basketball_scores_follow_into_companion(viewer):
    page=viewer('SYNCNBA',1150)
    game=dict(sport='basketball',left='东队',right='西队',a=84,b=75,phase='live',
           start='2026-12-15T10:00:00Z',updated=1797300000000,clock='第3节',seconds=2100,
           source='ESPN',id='basketball-2',league='NBA')
    page.route('**/arena-schedule',lambda r:r.fulfill(json={'games':[game],'unavailable':[]}))
    page.click('#statsToggle')
    page.click('#stats button:text("篮球")')
    page.click('.sport-card button:text("阿橙分析")')
    expect(page.locator('#acA')).to_have_value('84')
    game.update(a=87)
    page.evaluate("window.dispatchEvent(new Event('online'))")
    expect(page.locator('#acA')).to_have_value('87')



def test_other_fixtures_share_scores_and_mark_stale_data(viewer):
    page=viewer('SYNCSPORT',1100)
    match=dict(strHomeTeam='主队',strAwayTeam='客队',strSport='Tennis',intHomeScore=1,intAwayScore=0)
    page.route('**/www.thesportsdb.com/**',lambda r:r.fulfill(json={'events':[match]}))
    page.route('**/arena-broadcasts',lambda r:r.fulfill(json={'games':[]}))
    page.route('**/arena-schedule',lambda r:r.fulfill(json={'games':[]}))
    page.click('#statsToggle')
    page.click('#stats button:text("体育")')
    expect(page.locator('#stats .sched-score')).to_have_text('1 ∶ 0')
    match.update(intAwayScore=1)
    page.evaluate("window.dispatchEvent(new Event('online'))")
    for selector in ('#stats .sched-score','#homeSchedule'):
        expect(page.locator(selector)).to_contain_text('1 ∶ 1')
    page.route('**/www.thesportsdb.com/**',lambda r:r.fulfill(status=503))
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(page.locator('#stats')).to_contain_text('显示上次数据')
    expect(page.locator('#stats .sched-score')).to_have_text('1 ∶ 1')
