import os
from playwright.sync_api import sync_playwright, expect

URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')
INSTRUMENT='''window.renderProbe={draws:0};
for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
 const base=WebGL2RenderingContext.prototype[name];
 WebGL2RenderingContext.prototype[name]=function(...args){renderProbe.draws++;return base.apply(this,args)};
}'''


def launch(p):
    return p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)


def test_idle_scene_stops_drawing_and_editor_batches_input():
    with sync_playwright() as p:
        browser=launch(p)
        page=browser.new_page(viewport={'width':1365,'height':900})
        page.add_init_script(INSTRUMENT)
        appearances=[]
        page.on('request',lambda r:appearances.append(r.url) if '/arena-room/action?' in r.url and 'action=appear' in r.url else None)
        page.goto(URL)
        expect(page.locator('#presence')).to_have_text('请选择观赛厅')
        page.wait_for_timeout(300)
        start=page.evaluate('renderProbe.draws')
        page.wait_for_timeout(400)
        assert page.evaluate('renderProbe.draws')==start
        page.goto(URL+'?perf=1#mode=guest&room=PERFTEST&capacity=16')
        expect(page.locator('#presence')).to_have_text('1 / 16 人')
        page.wait_for_timeout(600)
        start=page.evaluate('renderProbe.draws')
        page.wait_for_timeout(400)
        assert page.evaluate('renderProbe.draws')==start
        page.locator('#teamToggle').click()
        page.locator('[data-editor-view="face"]').click()
        page.wait_for_timeout(200)
        appearances.clear()
        draws=page.evaluate('''async ()=>{
          renderProbe.draws=0;
          const input=document.querySelector('#faceControls input');
          for(let i=0;i<40;i++){input.value=i;input.dispatchEvent(new Event('input'));}
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          return renderProbe.draws;
        }''')
        assert 0<draws<150, f'Unexpected editor redraw volume: {draws}'
        page.wait_for_timeout(200)
        assert len(appearances)==1
        assert page.evaluate('ARENA_APPEARANCE.faceWidth')==39
        browser.close()


def test_auto_seat_and_keyboard_cancel_release_reservation():
    with sync_playwright() as p:
        browser=launch(p)
        page=browser.new_page(viewport={'width':1365,'height':900})
        page.goto(URL+'#mode=guest&room=QUICKSEAT')
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        page.locator('#autoSeat').click()
        expect(page.locator('#seatStatus')).to_contain_text('已入座',timeout=15000)
        expect(page.locator('#autoSeat')).to_have_text('换个座位')
        page.locator('#walkToggle').click()
        expect(page.locator('#seatStatus')).to_have_text('在过道')
        page.locator('#roomCapacity').select_option('16')
        expect(page.locator('#seatStatus')).to_have_text('在过道')
        page.locator('#openSeatMap').click()
        page.locator('[data-seat="B03"]').click()
        expect(page.locator('#seatStatus')).to_contain_text('正在前往')
        page.keyboard.press('w')
        expect(page.locator('#seatStatus')).to_have_text('在过道')
        page.locator('#openSeatMap').click()
        expect(page.locator('[data-seat="B03"]')).to_have_attribute('data-state','available')
        browser.close()


def test_stage_click_closes_panel_and_escape_closes_popover_first():
    with sync_playwright() as p:
        browser=launch(p)
        page=browser.new_page(viewport={'width':1365,'height':900})
        page.goto(URL+'#mode=guest&room=PANELTEST')
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        page.locator('#chatToggle').click()
        expect(page.locator('#chatPanel')).to_be_visible()
        page.locator('#browsePhrases').click()
        page.keyboard.press('Escape')
        expect(page.locator('#phrasePicker')).to_be_hidden()
        expect(page.locator('#chatPanel')).to_be_visible()
        page.locator('#stage').click(position={'x':15,'y':100})
        expect(page.locator('#chatPanel')).to_be_hidden()
        browser.close()


def test_camera_motion_uses_batched_geometry_and_small_footer_stays_usable():
    with sync_playwright() as p:
        browser=launch(p)
        page=browser.new_page(viewport={'width':1365,'height':900})
        page.add_init_script(INSTRUMENT)
        page.goto(URL+'#mode=guest&room=DRAWTEST&capacity=16')
        expect(page.locator('#presence')).to_have_text('1 / 16 人')
        page.wait_for_timeout(500)
        page.mouse.move(650,400)
        page.mouse.down()
        result=page.evaluate('''async()=>{
          const stage=document.querySelector('#stage');
          const original=document.querySelector('#screen').parentElement.style.transform;
          const first=renderProbe.draws;let frames=0;
          await new Promise(resolve=>{function tick(){
            frames++;
            stage.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',pointerId:1,clientX:650+Math.sin(frames*.07)*20,clientY:400}));
            if(frames<40)requestAnimationFrame(tick);else resolve();
          }requestAnimationFrame(tick)});
          return {draws:renderProbe.draws-first,frames,changed:original!==document.querySelector('#screen').parentElement.style.transform};
        }''')
        page.mouse.up()
        assert result['changed']
        assert 0<result['draws']/result['frames']<80
        for width in [320,390]:
            page.set_viewport_size({'width':width,'height':844})
            for selector in ['#autoSeat','#openSeatMap','#mute']:
                bounds=page.locator(selector).bounding_box()
                assert 0<=bounds['x'] and bounds['x']+bounds['width']<=width
                assert bounds['y']+bounds['height']<=844
            page.locator('#mute').click()
        expect(page.locator('#crowdMuteState')).to_have_text('开')
        browser.close()
