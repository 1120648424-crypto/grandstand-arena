import os
import base64
import re
import pytest
from playwright.sync_api import sync_playwright,expect

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')

@pytest.fixture
def viewer():
    with sync_playwright() as api:
        browser=api.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None)
        errors=[]
        def enter(room='TESTDUO',width=900,public=False):
            p=browser.new_page(viewport={'width':width,'height':730})
            p.set_default_timeout(6500)
            p.on('pageerror',lambda error:errors.append(str(error)))
            p.route(re.compile(r'^https://'),lambda r:r.fulfill(content_type='text/html',body='<p>test player</p>'))
            fragment='mode=public&platform=huya&roomId=' +room if public else 'mode=guest&room='+room
            p.goto(URL+'/#'+fragment,wait_until='domcontentloaded')
            expect(p.locator('#presence')).to_contain_text('/ 6')
            return p
        yield enter
        browser.close()
        assert not errors,errors

def menu(p,control):
    p.click('#roomMenu')
    p.click('#'+control)

def test_moving_target_nickname_and_invitation(viewer):
    a,b,c=viewer(),viewer(),viewer()
    expect(a.locator('#presence')).to_have_text('3 / 6 人')
    menu(b,'teamToggle')
    b.fill('#nickname','蓝色看台')
    b.click('#nicknameForm button')
    b.click('#teamPanel .dismiss')
    menu(b,'viewPerson')
    expect(b.locator('#stage')).to_have_attribute('data-perspective','third')
    b.keyboard.down('w')
    try:
        expect(a.locator('#stage')).to_have_attribute('data-walking-players','1')
        expect(c.locator('#stage')).to_have_attribute('data-walking-players','1')
        b.wait_for_timeout(720)
    finally:
        b.keyboard.up('w')
    expect(a.locator('#stage')).to_have_attribute('data-walking-players','0')
    expect(a.locator('#stage')).to_have_attribute('data-visible-players','2')
    a.mouse.click(450,500)
    expect(a.locator('#spectatorName')).to_have_text('蓝色看台')
    expect(a.locator('#spectatorPanel')).not_to_contain_text('抽烟')
    a.click('#spectatorList [data-prop=egg]')
    expect(a.locator('#tossReady')).to_be_visible()
    expect(b.locator('#throwHits')).to_be_empty()
    a.keyboard.press('Escape')
    a.mouse.click(450,500)
    a.locator('#spectatorList').get_by_text('碰杯').click()
    for p in [a,b]:
        expect(p.locator('#fanToast')).to_contain_text('碰杯')
    a.wait_for_timeout(1100)
    a.mouse.click(450,500)
    a.click('#spectatorList button:text("邀请进八角笼")')
    expect(b.locator('#cageRequest')).to_be_visible()
    expect(c.locator('#cageRequest')).to_be_hidden()
    b.click('#cageYes')
    for p in [a,b]:
        expect(p.locator('#stage')).to_have_attribute('data-activity','esports')
    expect(c.locator('#stage')).not_to_have_attribute('data-activity','esports')

def test_room_sharing_is_exclusive_and_released(viewer):
    a,b=viewer('123884',public=True),viewer('123884',375,public=True)
    menu(a,'roomShare')
    a.fill('#sharedUrl','https://www.huya.com/660000')
    a.click('#linkForm button')
    expect(a.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/660000')
    menu(b,'roomShare')
    expect(b.locator('#shareNote')).to_contain_text('www.huya.com')
    expect(b.locator('#linkForm')).to_be_hidden()
    expect(b.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/123884')
    b.click('#followLink')
    expect(b.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/660000')
    assert b.locator('#screen').evaluate('s=>s.inert')
    late=viewer('123884',public=True)
    menu(late,'roomShare')
    expect(late.locator('#linkForm')).to_be_hidden()
    a.click('#exitArena')
    expect(late.locator('#linkForm')).to_be_visible()
    expect(b.locator('#screen iframe')).to_have_attribute('src','https://liveshare.huya.com/iframe/123884')
    late.fill('#sharedUrl','https://example.org/movie')
    late.click('#linkForm button')
    expect(late.locator('#openShared')).to_have_attribute('href','https://example.org/movie')
    expect(late.locator('#followLink')).to_be_hidden()
    late.click('#stopLink')
    expect(late.locator('#openShared')).to_be_hidden()

def test_gas_and_reorder_persist(viewer):
    a,b=viewer('GAS123'),viewer('GAS123')
    a.click('#extraReactions')
    a.click('[data-type=gas]')
    for p in [a,b]:
        expect(p.locator('[data-reaction-effect=gas]')).to_be_visible()
    a.click('#extraReactions')
    a.click('#sortActions')
    a.get_by_role('button',name='上移以下犯上 · 0').click()
    a.click('#orderDone')
    a.reload(wait_until='domcontentloaded')
    expect(a.locator('.actions [data-type]').first).to_have_attribute('data-type','upset')
    a.click('#extraReactions')
    a.click('#sortActions')
    a.click('#orderReset')
    expect(a.locator('.actions [data-type]').first).to_have_attribute('data-type','smoke')

def test_sports_to_forecast(viewer):
    p=viewer('SPORT01',1150)
    g=dict(sport='football',left='A队',right='B队',a=1,b=0,phase='live',start='2026-12-14T12:00Z',
           updated=1797200000000,clock="67'",seconds=4020,source='ESPN',id='football-1',league='英超')
    p.route('**/arena-schedule',lambda r:r.fulfill(json={'games':[g],'unavailable':[]}))
    p.click('#statsToggle')
    p.click('#stats button:text("足球")')
    p.click('.sport-card button:text("预览与预测")')
    expect(p.locator('#fixtureMeta')).to_contain_text('ESPN')
    p.click('#fixtureClose')
    p.click('.sport-card button:text("阿橙分析")')
    expect(p.locator('#acLog')).to_contain_text('A队')
    expect(p.locator('#acLog')).to_contain_text('67 分钟')
    expect(p.locator('#acMinute')).to_have_value('67')

def test_shared_movie_controls_and_release(viewer):
    a,b=viewer('123881',public=True),viewer('123881',public=True)
    clip=a.evaluate("""async()=>{
        const c=document.createElement('canvas');c.width=180;c.height=120;
        const g=c.getContext('2d'),stream=c.captureStream(15);
        const rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
        const chunks=[];
        const done=new Promise(resolve=>rec.onstop=resolve);
        rec.ondataavailable=e=>chunks.push(e.data);
        rec.start();
        for(let i=0;i<52;i++){
          g.fillStyle='hsl('+i*7+' 70% 55%)';g.fillRect(0,0,180,120);
          await new Promise(r=>setTimeout(r,75));
        }
        rec.stop();await done;
        stream.getTracks().forEach(t=>t.stop());
        const buf=await new Blob(chunks).arrayBuffer();
        return btoa(String.fromCharCode(...new Uint8Array(buf)));
    }""")
    url='https://video.test/watch.webm'
    media=base64.b64decode(clip)
    def serve_movie(route):
        # A seekable VOD server must respond to the media element's byte ranges.
        header=route.request.headers.get('range')
        start=int(header.split('=')[1].split('-')[0]) if header else 0
        headers={'Accept-Ranges':'bytes','Content-Length':str(len(media)-start)}
        if header:
            headers['Content-Range']=f'bytes {start}-{len(media)-1}/{len(media)}'
        route.fulfill(status=206 if header else 200,content_type='video/webm',headers=headers,body=media[start:])
    for p in [a,b]:
        p.route(url,serve_movie)
    menu(a,'roomShare')
    a.fill('#sharedUrl',url)
    a.click('#linkForm button')
    a.wait_for_function("document.querySelector('#screen video')?.currentTime>.05")
    menu(b,'roomShare')
    b.click('#followLink')
    b.wait_for_function("document.querySelector('#screen video')?.currentTime>.05")
    a.locator('#screen video').evaluate('v=>v.pause()')
    b.wait_for_function("document.querySelector('#screen video').paused",timeout=1800)
    a.locator('#screen video').evaluate('v=>v.currentTime=2.2')
    b.wait_for_function("Math.abs(document.querySelector('#screen video').currentTime-2.2)<.45",timeout=2100)
    a.locator('#screen video').evaluate('v=>v.play()')
    b.wait_for_function("!document.querySelector('#screen video').paused",timeout=1300)
    menu(a,'roomShare')
    a.click('#stopLink')
    for p in [a,b]:
        expect(p.locator('#screen video')).to_have_count(0)


@pytest.mark.parametrize('style',['fan','milk-dragon'])
def test_remote_leg_joints_and_idle_recovery(viewer,style):
    page=viewer('POSE123')
    result=page.evaluate("""async style=>{
        const T=await import('./vendor/three.js');
        const {createVenuePlayers}=await import('./venue-players.js');
        const group=new T.Group(),stage=document.createElement('div');
        const peers=createVenuePlayers(group,stage,new Map([[6,group]]));
        const start=performance.now(),eye=new T.Vector3(0,1.6,10.2);
        const walker={id:'p',appearance:{style},position:{x:0,z:9,yaw:0}};
        peers.sync([walker],'me',6,'esports');
        const body=peers.model('p'),bones={};
        body.traverseVisible(o=>{if(o.name)bones[o.name]=o;});
        peers.react('p','clap');
        let left=false,right=false,knee=0,overlap=false;
        for(let i=0;i<7;i++){
            peers.move('p',{x:0,z:9-.32*(i+1),yaw:0});
            const at=performance.now();
            for(let f=1;f<=5;f++){
                peers.animate(at+f*16, .016,eye,false);
                const l=bones.hipL.rotation.x,r=bones.hipR.rotation.x;
                if(l>.25&&r<-.25)left=true;
                if(r>.25&&l<-.25)right=true;
                knee=Math.max(knee,bones.kneeL.rotation.x,bones.kneeR.rotation.x);
                overlap||=body.userData.action==='clap'&&body.userData.gait.weight>.7;
            }
        }
        for(let i=0;i<55;i++)peers.animate(start+3000+i*16,.016,eye,false);
        const rest=[bones.hipL,bones.hipR,bones.kneeL,bones.kneeR].map(b=>b.rotation.x);
        const idle=body.userData.action==='idle'&&!peers.needsFrame(start+4000);
        peers.sync([],'me',6,'esports');
        return {left,right,knee,overlap,rest,idle,removed:!group.children.length};
    }""",style)
    assert result['left'] and result['right'] and result['overlap'],result
    assert result['knee']>.45
    assert result['rest']==[0,0,0,0] and result['idle'] and result['removed'],result

def test_duo_contact_and_cleanup(viewer):
    page=viewer('REACH12')
    result=page.evaluate("""async()=>{
        const T=await import('./vendor/three.js');
        const {supporter,setSupporterAction}=await import('./supporter.js');
        const {duoEffects}=await import('./duo-effects.js');
        const world=new T.Group(),a=supporter(0),b=supporter(1);
        a.userData.onFloor=b.userData.onFloor=true;
        a.position.x=-.35;b.position.x=.35;
        world.add(a,b);
        const duo=duoEffects(world,id=>id==='a'?a:b,
            (id,action)=>setSupporterAction(id==='a'?a:b,action));
        function frame(elapsed){
            const now=performance.now()+elapsed;
            duo.restoreFacing();
            for(const p of [a,b])p.userData.animate(now);
            duo.animate(now);
        }
        duo.play('击掌','a','b');
        frame(760);
        const gap=a.userData.handPoint(new T.Vector3()).distanceTo(b.userData.handPoint(new T.Vector3()));
        duo.play('碰杯','a','b');
        frame(600);
        const [one,two]=world.children[2].children;
        const cups=one.position.distanceTo(two.position);
        frame(2500);
        return {gap,cups,remaining:world.children.length,active:duo.active(),
            angles:[a.rotation.y,b.rotation.y],locations:[a.position.x,b.position.x]};
    }""")
    assert .05<result['gap']<.14,result
    assert .18<result['cups']<.2,result
    assert result['remaining']==2 and not result['active']
    assert result['angles']==[0,0] and result['locations']==[-.35,.35]


def test_overlapping_peers_stay_visible_pickable_and_settle(viewer):
    page=viewer('SPACE01')
    result=page.evaluate("""async()=>{
      const T=await import('./vendor/three.js');
      const {createVenuePlayers}=await import('./venue-players.js');
      const group=new T.Group(),stage=document.createElement('div');
      const peers=createVenuePlayers(group,stage,new Map([[6,group]]));
      const eye=new T.Vector3(0,1.6,10.2),start=performance.now();
      const roster=['a','b','c','d','e'].map(id=>({id,appearance:{style:'fan'},position:{x:0,z:10.2,yaw:0}}));
      peers.sync(roster,'me',6,'esports');
      peers.animate(start,.016,eye,false);
      const bodies=roster.map(({id})=>peers.model(id));
      const points=[eye,...bodies.map(body=>body.position.clone())];
      const spaced=points.every((p,i)=>points.slice(0,i).every(q=>p.distanceTo(q)>.71));
      const cam=new T.PerspectiveCamera(75,1.4,.1,100);
      cam.position.copy(eye);cam.updateMatrixWorld();
      const picks=points.slice(1).map(p=>peers.pick(p.clone().add(new T.Vector3(0,1.2,0)).project(cam),cam));
      peers.animate(start+100,.016,eye,false,eye,Math.PI);
      const fixed=bodies.every((b,i)=>b.visible&&b.position.equals(points[i+1]));
      const visible=stage.dataset.visiblePlayers;
      peers.sync(roster.slice(0,1),'me',6,'esports');
      peers.move('a',{x:0,z:7.7,yaw:0});
      for(let i=1;i<=150;i++)peers.animate(start+i*16,.016,eye,false);
      const end=peers.model('a').position;
      return {visible,spaced,picks,fixed,x:end.x,z:end.z,idle:!peers.needsFrame(start+3000)};
    }""")
    assert result==dict(visible='5',spaced=True,picks=['a','b','c','d','e'],fixed=True,x=0,z=7.7,idle=True),result
