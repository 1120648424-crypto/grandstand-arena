from playwright.sync_api import expect
from test_social import viewer


def step_forward(p):
    p.keyboard.down('w')
    try:
        p.wait_for_timeout(730)
    finally:
        p.keyboard.up('w')


def test_throw_at_live_player_and_return(viewer):
    a,b,c=viewer('TOSS01'),viewer('TOSS01',375),viewer('TOSS01')
    expect(a.locator('#presence')).to_have_text('3 / 6 人')
    step_forward(b)
    expect(a.locator('#stage')).to_have_attribute('data-visible-players','1')
    expect(a.locator('#stage')).to_have_attribute('data-walking-players','0')
    for prop,name in [('tomato','番茄'),('leaf','菜叶'),('bottle','水瓶'),('egg','鸡蛋')]:
        if prop=='leaf':
            a.click('#extraReactions')
            a.click('#throwTray [data-prop=leaf]')
            expect(a.locator('#tossReady')).to_be_visible()
            a.mouse.click(450,500)
        else:
            a.mouse.click(450,500)
            expect(a.locator('#spectatorName')).to_have_text('观众 2')
            if prop=='tomato':
                a.screenshot(path='/tmp/arena-items.png')
            a.click('#spectatorList [data-prop='+prop+']')
        expect(a.locator('#handView')).to_have_attribute('data-gesture','扔'+name)
        expect(b.locator('#fanToast')).to_contain_text('观众 1 向你扔了'+name)
        expect(c.locator('#throwFeed')).to_contain_text('观众 1 → 观众 2 · '+name)
        expect(b.locator('#throwHits [data-hit='+prop+']')).to_be_visible()
        expect(a.locator('#throwHits')).to_be_empty()
        expect(c.locator('#throwHits')).to_be_empty()
        expect(c.locator('#gestureReply')).to_be_hidden()
        if prop=='tomato':
            b.wait_for_timeout(180)
            b.screenshot(path='/tmp/arena-tomato.png')
            a.screenshot(path='/tmp/arena-splat.png')
        if prop=='bottle':
            b.click('#gestureReply')
            expect(a.locator('#throwHits [data-hit=bottle]')).to_be_visible()
            expect(a.locator('#gestureReply')).to_contain_text('扔回水瓶')
            expect(a.locator('#throwHits')).to_be_empty()
    a.click('#exitArena')
    expect(b.locator('#gestureReply')).to_be_hidden()
    expect(b.locator('#throwHits')).to_be_empty()
    assert b.evaluate("JSON.parse(localStorage.getItem('arena.fan.v1')).points")==20


def test_armed_roster_and_cancel(viewer):
    a,b=viewer('TOSS02',375),viewer('TOSS02')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    a.click('#extraReactions')
    a.screenshot(path='/tmp/arena-tray.png')
    a.click('#throwTray [data-prop=tomato]')
    a.keyboard.press('Escape')
    expect(a.locator('#tossReady')).to_be_hidden()
    a.click('#extraReactions')
    a.click('#throwTray [data-prop=bottle]')
    a.click('#pickFromRoom')
    expect(a.locator('#spectatorName')).to_contain_text('扔水瓶')
    a.locator('#spectatorList button').first.click()
    expect(b.locator('#throwHits [data-hit=bottle]')).to_be_visible()
    expect(a.locator('#tossReady')).to_be_hidden()
    expect(a.locator('#spectatorPanel')).to_be_hidden()


def test_concurrent_flights_follow_moving_head(viewer):
    p=viewer('TOSS03')
    r=p.evaluate("""async()=>{
        const T=await import('./vendor/three.js');
        const {duoEffects}=await import('./duo-effects.js');
        const {supporter,setSupporterAction}=await import('./supporter.js');
        const {items}=await import('./throwables.mjs');
        const world=new T.Scene(),peer=[supporter(0),supporter(1),supporter(2)];
        peer.forEach((m,i)=>{m.position.x=i*2;m.userData.onFloor=true;world.add(m)});
        const duo=duoEffects(world,i=>peer[i],(i,v)=>setSupporterAction(peer[i],v));
        for(const [i,item] of items.entries())duo.play(item.value,i%2,2);
        const start=performance.now();
        const frame=ms=>{
            duo.restoreFacing();
            peer.forEach(m=>m?.userData.animate(start+ms));
            duo.animate(start+ms);
        };
        frame(480);
        const roots=items.map(i=>world.getObjectByName('throw-'+i.id));
        const flying=roots.every(o=>o.children[0].visible&&!o.children[1].visible);
        peer[2].position.x=5;
        frame(1190);
        const hits=roots.map(o=>o.children[1].visible&&Math.abs(o.children[1].children[0].position.x-5)<.15);
        peer[2]=null;
        frame(1230);
        return {flying,hits,active:duo.active(),left:world.children.length};
    }""")
    assert r==dict(flying=True,hits=[True]*4,active=False,left=3),r


def test_seated_throw_from_roster_and_reply(viewer):
    a,b=viewer('TOSS04',375),viewer('TOSS04',375)
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    a.click('#autoSeat')
    expect(a.locator('#seatStatus')).to_contain_text('已入座',timeout=15000)
    a.click('#extraReactions')
    a.click('#throwTray [data-prop=egg]')
    expect(a.locator('#spectatorName')).to_contain_text('扔鸡蛋')
    a.locator('#spectatorList button').first.click()
    expect(b.locator('#gestureReply')).to_be_visible()
    reply=b.locator('#gestureReply').bounding_box()
    for selector in ['#gameHud','#walking']:
        bounds=b.locator(selector).bounding_box()
        assert reply['y']+reply['height']<bounds['y']
    b.click('#gestureReply')
    expect(a.locator('#throwHits [data-hit=egg]')).to_be_visible()
    expect(a.locator('#seatStatus')).to_contain_text('已入座')
    expect(a.locator('#gestureReply')).to_be_visible()
    a.click('#showTools')
    a.click('#exitArena')
    expect(a.locator('#throwHits')).to_be_empty()
    expect(a.locator('#gestureReply')).to_be_hidden()
