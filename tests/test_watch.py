import base64
import os
import re

import pytest
from playwright.sync_api import sync_playwright, expect

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4176')

@pytest.fixture
def page():
    with sync_playwright() as api:
        browser=api.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None)
        p=browser.new_page(viewport={'width':785,'height':750},has_touch=True)
        p.set_default_timeout(7000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.context.route(re.compile(r'^https://'),lambda r:r.fulfill(content_type='text/html',body="""
            <body style="background:#123c55;color:white;margin:15%">Test stream</body>"""))
        yield p
        browser.close()
        assert not errors,errors

def enter(p,platform='huya'):
    p.goto(URL+'#mode=public&platform='+platform+'&roomId=556677',wait_until='domcontentloaded')
    expect(p.locator('#presence')).to_have_text('1 / 6 人')
    expect(p.locator('#watchNow')).to_be_enabled()

def test_focused_stream_survives_resize_fullscreen_and_seating(page):
    p=page
    enter(p)
    p.evaluate("window.original=document.querySelector('#screen iframe')")
    p.click('#watchNow')
    expect(p.locator('#watchName')).to_contain_text('556677')
    expect(p.locator('#walking')).to_be_hidden()
    for w in [320,375,651,785,1360]:
        p.set_viewport_size({'width':w,'height':750})
        rect=p.locator('#screen iframe').bounding_box()
        assert abs(rect['width']-w)<1 and abs(rect['height']-750)<1 and abs(rect['x'])<1
        assert p.locator('#watchBar').evaluate('el=>el.scrollWidth<=el.clientWidth')
    p.click('#watchFull')
    p.wait_for_function("document.fullscreenElement===document.documentElement")
    p.click('#watchFull')
    p.wait_for_function("!document.fullscreenElement")
    expect(p.locator('#watchBar')).to_be_hidden(timeout=4500)
    p.tap('#watchReveal')
    expect(p.locator('#watchBack')).to_be_visible()
    p.keyboard.press('Escape')
    expect(p.locator('#walkTools')).to_be_visible()
    p.click('#autoSeat')
    expect(p.locator('#seatStatus')).to_contain_text('已入座',timeout=16000)
    p.keyboard.press('v')
    expect(p.locator('#watchBar')).to_be_visible()
    expect(p.locator('#seatCat')).to_be_hidden()
    p.click('#watchBack')
    expect(p.locator('#seatStatus')).to_contain_text('已入座')
    assert p.evaluate("original===document.querySelector('#screen iframe')")
    p.click('#walkToggle')
    expect(p.locator('#seatStatus')).to_have_text('在过道')

def test_tab_only_cast_prompt_and_cancel(page):
    p=page
    p.add_init_script("navigator.mediaDevices.getDisplayMedia=async()=>{throw new DOMException('Canceled','NotAllowedError')}")
    for service,host in [('douyu','www.douyu.com'),('douyin','live.douyin.com')]:
        enter(p,service)
        expect(p.locator('#screen a')).to_have_attribute('href','https://'+host+'/556677')
        p.click('#watchNow')
        p.locator('#screen').get_by_text('投屏到看台').click()
        expect(p.locator('#castFeedback')).to_contain_text('未共享画面')
        p.click('#watchBack')
        p.click('#exitArena')
        expect(p.locator('#castFeedback')).to_have_count(0)

def test_retry_restore_original_and_failed_switch(page):
    p=page
    enter(p)
    p.click('#watchNow')
    p.click('#watchSource')
    p.evaluate("window.original=document.querySelector('#screen iframe')")
    with p.expect_popup() as popup:
        p.click('#official')
    popup.value.close()
    assert p.evaluate("original===document.querySelector('#screen iframe')")
    p.select_option('#streamPlatform','video')
    p.fill('#streamId','https://invalid.test/bad.mp4')
    p.click('#connectSource')
    expect(p.locator('#sourceNotice')).to_contain_text('保留原画面')
    assert p.evaluate("original===document.querySelector('#screen iframe')")
    p.select_option('#streamPlatform','bili')
    p.fill('#streamId','https://live.bilibili.com/666?from=copy')
    p.click('#connectSource')
    expect(p.locator('#watchName')).to_contain_text('666')
    p.click('#watchSource')
    p.click('#restoreRoom')
    expect(p.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/556677')
    p.evaluate("window.original=document.querySelector('#screen iframe')")
    p.click('#watchRetry')
    assert p.evaluate("original!==document.querySelector('#screen iframe')")
    p.click('#watchBack')
    p.click('#exitArena')
    expect(p.locator('#screen iframe,#screen video')).to_have_count(0)

def test_tab_capture_ends_and_restores_source(page):
    p=page
    p.add_init_script("""navigator.mediaDevices.getDisplayMedia=async()=>{
        let canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
        canvas.getContext('2d').fillRect(0,0,300,150);
        let stream=canvas.captureStream(10);
        window.track=stream.getVideoTracks()[0];
        track.getSettings=()=>({displaySurface:'browser'});
        return stream;
    }""")
    enter(p)
    p.click('#castNow')
    expect(p.locator('#screen video')).to_be_visible()
    p.click('#sourceSwitch')
    p.click('#endMirror')
    expect(p.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/556677')
    assert p.evaluate("track.readyState==='ended'")

def test_direct_video_plays_in_place_and_releases_on_exit(page):
    p=page
    enter(p)
    clip=p.evaluate("""async()=>{
        const c=document.createElement('canvas');c.width=320;c.height=180;
        const g=c.getContext('2d'),stream=c.captureStream(24);
        const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
        const data=new Promise(resolve=>rec.ondataavailable=e=>resolve(e.data));
        rec.start();
        for(let i=0;i<24;i++){
          g.fillStyle='hsl('+i*12+' 70% 55%)';g.fillRect(0,0,320,180);
          await new Promise(r=>setTimeout(r,45));
        }
        rec.stop();
        const blob=await data;
        stream.getTracks().forEach(t=>t.stop());
        const buf=await blob.arrayBuffer();
        return btoa(String.fromCharCode(...new Uint8Array(buf)));
    }""")
    p.route('https://video.test/**',lambda r:r.fulfill(content_type='video/webm',body=base64.b64decode(clip)))
    p.click('#sourceSwitch')
    p.select_option('#streamPlatform','video')
    p.fill('#streamId','https://video.test/sports.webm')
    p.click('#connectSource')
    p.wait_for_function("document.querySelector('#screen video')?.currentTime>0.05")
    p.evaluate("window.movie=document.querySelector('#screen video')")
    p.click('#watchNow')
    assert p.evaluate("movie===document.querySelector('#screen video')")
    p.click('#watchBack')
    p.click('#exitArena')
    assert p.evaluate("movie.paused&&!movie.hasAttribute('src')&&!movie.isConnected")

def test_bili_state_from_active_official_frame_only(page):
    p=page
    enter(p,'bili')
    expect(p.locator('#watchStatus')).to_have_text('官方播放器')
    expect(p.locator('#watchOfficial')).to_have_attribute('href','https://live.bilibili.com/556677')
    frame=p.locator('#screen iframe').element_handle().content_frame()
    expect(frame.locator('body')).to_have_text('Test stream')
    for event,label in [({'type':'MutePlay'},'静音播放'),({'type':'playing'},'正在播放'),
                        ({'type':'paused'},'已暂停'),({'type':'liveStateChange','value':{'status':0}},'未开播')]:
        frame.evaluate("msg=>parent.postMessage('playerOperation-'+JSON.stringify(msg),'*')",event)
        expect(p.locator('#watchStatus')).to_have_text(label)
    frame.evaluate("parent.postMessage('playerOperation-{','*')")
    p.evaluate("""async()=>{window.postMessage('playerOperation-{"type":"playing"}','*');
        await new Promise(r=>setTimeout(r,30))}""")
    expect(p.locator('#watchStatus')).to_have_text('未开播')

def test_hls_live_edge_and_bounded_reconnect(page):
    p=page
    p.add_init_script("""window.streams=[];
    window.Hls=class {
        static Events={ERROR:'error'};
        static isSupported(){return true}
        constructor(){streams.push(this)}
        on(type,fn){this.fail=()=>fn(type,{fatal:true})}
        loadSource(url){this.url=url}
        destroy(){this.destroyed=true}
        attachMedia(video){
            this.levels=[{height:360},{height:720}];this.currentLevel=1;
            this.latestLevelDetails={live:true};
            this.liveSyncPosition=95;
            Object.defineProperties(video,{
                currentTime:{value:75,writable:true},
                seekable:{value:{length:1,start:()=>45,end:()=>100}}
            });
            video.play=async()=>video.dispatchEvent(new Event('playing'));
            video.dispatchEvent(new Event('canplay'));
            video.dispatchEvent(new Event('timeupdate'));
            if(streams.length>1)this.fail();
        }
    }""")
    enter(p)
    p.click('#watchNow')
    p.click('#watchSource')
    p.select_option('#streamPlatform','video')
    p.fill('#streamId','https://stream.test/live.m3u8')
    p.click('#connectSource')
    expect(p.locator('#watchQuality option').first).to_have_text('自动 · 720p')
    p.select_option('#watchQuality','0')
    assert p.evaluate('streams[0].nextLevel===0')
    expect(p.locator('#sourceQuality')).to_have_value('0')
    p.click('#jumpLive')
    assert p.locator('#screen video').evaluate('v=>v.currentTime')==95
    expect(p.locator('#jumpLive')).to_be_hidden()
    p.evaluate("streams[0].fail()")
    expect(p.locator('#watchStatus')).to_have_text('正在重连')
    expect(p.locator('#watchStatus')).to_have_text('连接失败',timeout=9000)
    expect(p.locator('#watchQuality')).to_be_hidden()
    assert p.evaluate("streams.length===3&&streams.every(s=>s.destroyed)")
    p.click('#screen .media-slate button:text("切换直播源")')
    p.click('#restoreRoom')
    expect(p.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/556677')

def test_first_connection_can_be_replaced_before_first_frame(page):
    p=page
    p.add_init_script("""window.Hls=class {
        static Events={ERROR:'error'};
        static isSupported(){return true}
        on(type,fn){window.delayedError=()=>fn(type,{fatal:true})}
        loadSource(){}
        attachMedia(){}
        destroy(){window.detached=true}
    }""")
    enter(p,'douyu')
    p.click('#watchNow')
    p.click('#watchSource')
    p.select_option('#streamPlatform','video')
    p.fill('#streamId','https://stream.test/live.m3u8')
    p.click('#connectSource')
    expect(p.locator('#screen')).to_contain_text('等待首帧')
    p.click('#restoreRoom')
    p.evaluate('delayedError()')
    assert p.evaluate('window.detached')
    expect(p.locator('#watchStatus')).to_have_text('等待投屏')
    expect(p.locator('#watchOfficial')).to_have_attribute('href','https://www.douyu.com/556677')

def test_paste_and_direct_watch_loads_once_and_preserves_player(page):
    p=page
    loads=[]
    p.on('request',lambda r:loads.append(r.url) if 'live-activity-player.html' in r.url else None)
    p.goto(URL,wait_until='domcontentloaded')
    p.fill('#publicRoomId','https://live.bilibili.com/23058?from=share')
    expect(p.locator('#publicPlatform')).to_have_value('bili')
    p.click('#directWatch')
    expect(p.locator('#watchBack')).to_be_visible()
    expect(p.locator('#watchStatus')).to_have_text('官方播放器')
    expect(p.locator('#presence')).to_have_text('1 / 6 人')
    assert p.locator('#screen iframe').bounding_box()['width']==785
    p.evaluate("window.original=document.querySelector('#screen iframe')")
    p.click('#watchBack')
    expect(p.locator('#walkTools')).to_be_visible()
    p.wait_for_function("document.querySelector('#screen iframe').getBoundingClientRect().width<700")
    p.click('#watchNow')
    assert p.evaluate("original===document.querySelector('#screen iframe')")
    assert len(loads)==1
    p.click('#watchSource')
    for url,kind in [('https://www.douyu.com/989898','douyu'),
                     ('https://cdn.example.com/test.m3u8?token=test','video'),
                     ('https://www.huya.com/55555','huya')]:
        p.fill('#streamId',url)
        expect(p.locator('#streamPlatform')).to_have_value(kind)
        expect(p.locator('#streamId')).to_have_value(url)
    p.click('#close')
    expect(p.locator('#watchName')).to_contain_text('23058')
    p.click('#watchBack')
    p.click('#exitArena')

def test_host_links_and_invalid_invitation(page):
    p=page
    p.goto(URL,wait_until='domcontentloaded')
    p.click('[data-tab=guest]')
    p.fill('#inviteCode','?')
    p.click('#guestJoin')
    expect(p.locator('#inviteCodeError')).to_be_visible()
    p.fill('#inviteCode','TEST123')
    expect(p.locator('#inviteCodeError')).to_be_hidden()
    p.click('[data-tab=host]')
    p.fill('#hostRoomId','https://live.douyin.com/8889999')
    expect(p.locator('#hostPlatform')).to_have_value('douyin')
    p.click('#hostCreate')
    expect(p.locator('#roomCodeBar b')).to_have_text(re.compile('^[A-Z0-9]{6}$'))
    expect(p.locator('#watchOfficial')).to_have_attribute('href','https://live.douyin.com/8889999')

def test_edge_reveals_controls_over_embedded_player(page):
    p=page
    loads=[]
    p.on('request',lambda r:loads.append(r.url) if 'liveshare.huya.com' in r.url else None)
    enter(p)
    p.click('#watchNow')
    p.mouse.move(120,260)
    expect(p.locator('#watchBar')).to_be_hidden(timeout=5000)
    if p.evaluate("matchMedia('(any-hover:hover) and (any-pointer:fine)').matches"):
        p.mouse.move(85,5)
    else:
        p.tap('#watchReveal')
    expect(p.locator('#watchBack')).to_be_visible()
    assert len(loads)==1
    p.click('#watchSource')
    for w,h in [(785,365),(320,600)]:
        p.set_viewport_size({'width':w,'height':h})
        expect(p.locator('#connectSource')).to_be_in_viewport(ratio=1)
        expect(p.locator('#mirror')).to_be_in_viewport(ratio=1)
