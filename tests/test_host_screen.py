import os
import re
import time
import pytest
from playwright.sync_api import sync_playwright,expect
from test_social import menu

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')


@pytest.fixture
def visit():
    with sync_playwright() as api:
        browser=api.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None)
        errors=[]
        def open_page(fragment='',games=None):
            p=browser.new_page(viewport={'width':960,'height':740})
            p.set_default_timeout(8000)
            p.on('pageerror',lambda error:errors.append(str(error)))
            p.route(re.compile('^https://'),lambda route:route.fulfill(content_type='text/html',body='official player'))
            p.route('**/arena-broadcasts',lambda route:route.fulfill(json={'games':games or []}))
            p.goto(URL+'/#'+fragment,wait_until='domcontentloaded')
            if fragment:
                expect(p.locator('#presence')).to_contain_text(' / ')
            return p
        yield open_page
        browser.close()
        assert not errors,errors


def player(page,room):
    expect(page.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/'+room)


def test_invite_follows_host_and_cannot_take_over(visit):
    host=visit('mode=host&room=SYNC01&platform=huya&roomId=111&theme=basketball&capacity=16')
    b=visit()
    b.click('[data-tab=guest]')
    b.fill('#inviteCode','SYNC01')
    b.click('#guestJoin')
    expect(b.locator('#presence')).to_have_text('2 / 16 人')
    player(b,'111')
    assert not host.locator('#screen').evaluate('s=>s.inert')
    assert b.locator('#screen').evaluate('s=>s.inert')
    b.click('#watchNow')
    b.mouse.click(470,320)
    assert b.evaluate("!document.activeElement.closest('#screen')")
    assert b.locator('#screen iframe').evaluate("f=>getComputedStyle(f).pointerEvents")== 'none'
    b.click('#watchBack')
    expect(b.locator('#stage')).to_have_attribute('data-venue-theme','basketball')
    expect(b.locator('#castNow')).to_be_hidden()
    menu(b,'roomShare')
    expect(b.locator('#linkForm')).to_be_hidden()
    expect(b.locator('#connectSource')).to_be_hidden()
    menu(host,'settings')
    host.fill('#streamId','222')
    host.click('#connectSource')
    for p in [host,b]:
        player(p,'222')
    c=visit('mode=host&room=SYNC01&platform=huya&roomId=333')
    expect(c.locator('#castNow')).to_be_hidden()
    player(c,'222')
    menu(host,'roomShare')
    host.fill('#sharedUrl','https://www.huya.com/444')
    host.click('#linkForm button')
    for p in [host,b,c]:
        player(p,'444')
    host.reload(wait_until='domcontentloaded')
    expect(host.locator('#presence')).to_have_text('3 / 16 人')
    expect(host.locator('#castNow')).to_be_visible()
    player(b,'111')
    menu(host,'settings')
    host.fill('#streamId','555')
    host.click('#connectSource')
    player(b,'555')
    host.click('#exitArena')
    for p in [b,c]:
        expect(p.locator('#screen')).to_contain_text('房主已离开')
        expect(p.locator('#screen iframe')).to_have_count(0)


def test_real_video_tracks_deliver_host_pixels_to_late_viewer(visit):
    host=visit('mode=host&room=SYNC02&platform=huya&roomId=111')
    b=visit('mode=guest&room=SYNC02')
    host.evaluate("""()=>{
      const canvas=document.createElement('canvas');
      canvas.width=320;canvas.height=180;
      const ctx=canvas.getContext('2d');
      window.color='#ee1010';
      const tick=()=>{ctx.fillStyle=color;ctx.fillRect(0,0,320,180);};
      tick();window.paint=setInterval(tick,50);
      navigator.mediaDevices.getDisplayMedia=async()=>{
        const stream=canvas.captureStream(20);
        const track=stream.getVideoTracks()[0];
        track.getSettings=()=>({displaySurface:'browser'});
        window.captured=track;
        const audio=new AudioContext(),dest=audio.createMediaStreamDestination();
        const osc=audio.createOscillator();osc.connect(dest);osc.start();
        stream.addTrack(dest.stream.getAudioTracks()[0]);
        return stream;
      };
    }""")
    host.click('#castNow')
    def pixels(p,component):
        p.wait_for_function("""i=>{
          const v=document.querySelector('#screen video');
          if(!v?.videoWidth||!v.srcObject?.getAudioTracks().length)return false;
          const ctx=document.createElement('canvas').getContext('2d');
          ctx.drawImage(v,0,0,2,2);
          return ctx.getImageData(0,0,1,1).data[i]>180;
        }""",arg=component,timeout=16000)
    pixels(b,0)
    c=visit('mode=guest&room=SYNC02')
    pixels(c,0)
    d=visit('mode=guest&room=SYNC02')
    pixels(d,0)
    for p in [b,c,d]:
        assert p.locator('#screen video').evaluate("v=>!v.controls && v.closest('#screen').inert")
    host.evaluate("window.color='#10ee10'")
    for p in [b,c,d]:
        pixels(p,1)
    menu(host,'settings')
    host.click('#endMirror')
    for p in [b,c,d]:
        player(p,'111')
    assert host.evaluate('captured.readyState')=='ended'


def test_programmes_have_specific_official_watch_actions(visit):
    now=int(time.time()*1000)
    base=dict(ts=now+300000,end=now+500000,source='测试节目单')
    p=visit(games=[
        dict(**base,cat='英雄联盟',cls='lol',event='解说主持杯',left='WEG',right='OIG',platform='虎牙',broadcast={'roomId':'660000'}),
        dict(**base,cat='篮球',cls='sports',event='联赛',left='北京',right='福建',platform='CCTV-5',broadcast={'channel':'cctv5'})])
    p.set_viewport_size({'width':375,'height':720})
    p.locator('#homeSchedule button').filter(has_text='北京').click()
    expect(p.locator('#fixtureOfficial')).to_have_attribute('href','https://tv.cctv.com/live/cctv5/')
    expect(p.locator('#fixtureWatch')).to_be_hidden()
    p.click('#fixtureClose')
    p.locator('#homeSchedule button').filter(has_text='WEG').click()
    expect(p.locator('#fixtureOfficial')).to_have_attribute('href','https://www.huya.com/660000')
    expect(p.locator('#fixtureGuide')).to_contain_text('尚未到播出时间')
    p.click('#fixtureWatch')
    player(p,'660000')
    expect(p.locator('#watchBar')).to_be_visible()


def test_tv_fixture_opens_a_hosted_hall_ready_to_cast(visit):
    now=int(time.time()*1000)
    p=visit(games=[dict(ts=now,end=now+500000,cat='篮球',cls='sports',event='联赛',
                       left='北京',right='福建',platform='CCTV-5',broadcast={'channel':'cctv5'})])
    p.locator('#homeSchedule button').filter(has_text='北京').click()
    p.click('#fixtureHost')
    expect(p.locator('#screen a')).to_have_attribute('href','https://tv.cctv.com/live/cctv5/')
    code=p.locator('#roomCodeBar b').inner_text()
    expect(p.locator('#castNow')).to_have_attribute('aria-label','投屏给好友')
    b=visit('mode=guest&room='+code)
    expect(b.locator('#presence')).to_have_text('2 / 6 人')
    expect(b.locator('#stage')).to_have_attribute('data-venue-theme','basketball')
    expect(b.locator('#screen')).to_contain_text('等待房主投屏')
    expect(b.locator('#castNow')).to_be_hidden()
