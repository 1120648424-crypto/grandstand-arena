import time
from playwright.sync_api import expect
from test_host_screen import visit


def lobby(visit):
    now=int(time.time()*1000)
    slot=dict(ts=now+300000,end=now+5400000,source='节目单')
    p=visit(games=[
        dict(**slot,cat='英雄联盟',cls='lol',event='解说主持杯',left='WEG',right='OIG',platform='虎牙',broadcast={'roomId':'660000'}),
        dict(**slot,cat='篮球',cls='sports',event='联赛',left='北京',right='福建',platform='CCTV-5',broadcast={'channel':'cctv5'})])
    p.set_viewport_size({'width':319,'height':750})
    expect(p.locator('.sched-play')).to_have_count(2)
    return p


def test_inline_route_change_fullscreen_and_room_cleanup(visit):
    p=lobby(visit)
    p.locator('.sched-play').first.click()
    frame=p.locator('#schedulePlayer iframe')
    expect(frame).to_have_attribute('src','https://www.bilibili.com/blackboard/live/live-activity-player.html?cid=7734200&autoplay=1')
    expect(p.locator('#schedulePlayer small')).to_contain_text('当前为频道节目')
    assert p.locator('#schedulePlayer').evaluate('e=>e.scrollWidth<=e.clientWidth')
    expect(p.locator('#fixturePreview')).to_be_hidden()
    p.select_option('#schedulePlayer select','虎牙')
    expect(frame).to_have_attribute('src','https://liveshare.huya.com/iframe/660000')
    expect(p.locator('#schedulePlayer a')).to_have_attribute('href','https://www.huya.com/660000')
    p.click('[data-mini=full]')
    p.wait_for_function('document.fullscreenElement?.classList.contains("mini-screen")')
    p.evaluate('document.exitFullscreen()')
    p.locator('.sched-card').filter(has_text='WEG').click()
    p.click('#fixtureWatch')
    expect(frame).to_have_count(0)
    expect(p.locator('#screen iframe')).to_have_count(1)


def test_tv_rights_message_and_release_on_switch(visit):
    p=lobby(visit)
    p.route('https://js.player.cntv.cn/creator/liveplayer.js',lambda route:route.fulfill(
        content_type='application/javascript',body="function createLivePlayer(o){document.querySelector('#player').textContent=o.t+' 版权限制'}"))
    p.locator('.sched-play').last.click()
    expect(p.locator('#schedulePlayer small')).to_contain_text('版权限制')
    expect(p.locator('#schedulePlayer a')).to_have_attribute('href','https://tv.cctv.com/live/cctv5/')
    expect(p.locator('#schedulePlayer iframe')).to_have_attribute('sandbox','allow-scripts')
    p.evaluate("""()=>{
      navigator.mediaDevices.getDisplayMedia=async()=>{
        const canvas=document.createElement('canvas');
        const stream=canvas.captureStream(20);
        window.track=stream.getVideoTracks()[0];
        track.getSettings=()=>({displaySurface:'browser'});
        return stream;
      };
    }""")
    p.click('[data-mini=tab]')
    expect(p.locator('#schedulePlayer video')).to_be_visible()
    expect(p.locator('#schedulePlayer iframe')).to_have_count(0)
    p.locator('.sched-play').first.click()
    assert p.evaluate('track.readyState')=='ended'
    expect(p.locator('#schedulePlayer iframe')).to_have_count(1)
    p.click('[data-mini=close]')
    expect(p.locator('#schedulePlayer iframe')).to_have_count(0)
    assert not p.locator('#home').evaluate('e=>e.hasAttribute("data-mini")')


def test_delayed_capture_cannot_restart_after_close(visit):
    p=lobby(visit)
    p.evaluate("""()=>{
      navigator.mediaDevices.getDisplayMedia=()=>new Promise(resolve=>{
        const c=document.createElement('canvas'),s=c.captureStream(10);
        window.pendingTrack=s.getVideoTracks()[0];
        pendingTrack.getSettings=()=>({displaySurface:'browser'});
        window.finish=()=>resolve(s);
      });
    }""")
    p.locator('.sched-play').first.click()
    p.click('[data-mini=tab]')
    p.click('[data-mini=close]')
    p.evaluate('finish()')
    p.wait_for_function('pendingTrack.readyState==="ended"')
    expect(p.locator('#schedulePlayer video')).to_have_count(0)


def test_player_has_its_own_space_and_preserves_fixture_order(visit):
    p=lobby(visit)
    matches=p.locator('.sched-match').all_text_contents()
    for width in [319,1200]:
        p.set_viewport_size({'width':width,'height':750})
        for index in [1,0]:
            p.locator('.sched-play').nth(index).click()
            expect(p.locator('#schedulePlayer')).to_be_visible()
            assert p.locator('.sched-match').all_text_contents()==matches
            player=p.locator('#schedulePlayer').bounding_box()
            grid=p.locator('#homeSchedule').bounding_box()
            axis,size=('x','width') if width>940 else ('y','height')
            assert player[axis]+player[size]<=grid[axis]
            assert grid['x']+grid['width']<=width
        p.click('[data-mini=close]')
        expect(p.locator('#schedulePlayer')).to_be_hidden()
