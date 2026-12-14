from playwright.sync_api import expect
from test_social import viewer,menu


def test_wardrobe_and_gesture_in_same_room(viewer):
    a,b=viewer('EXTRAS'),viewer('EXTRAS')
    b.add_init_script("""window.EventSource=class extends EventSource{
        constructor(...args){
            super(...args);
            this.addEventListener('room',e=>window.snapshot=JSON.parse(e.data));
            this.addEventListener('reaction',e=>window.reaction=JSON.parse(e.data));
        }
    }""")
    b.reload(wait_until='domcontentloaded')
    expect(b.locator('#presence')).to_have_text('2 / 6 人')
    menu(a,'teamToggle')
    a.click('[data-editor-view=outfit]')
    a.select_option('#team','北京国安')
    a.fill('#kitNumber','07')
    a.click('[data-editor-view=accessories]')
    for key,value in [('tone','wheat'),('paint','bars'),('glasses','team')]:
        a.select_option('#'+key,value)
    b.wait_for_function("""window.snapshot?.players.some(({appearance:p})=>
      p?.team==='北京国安' && p.kitNumber==='07' && p.paint==='bars' && p.glasses==='team' && p.tone==='wheat')""")
    a.locator('#jerseyPreview').screenshot(path='/tmp/look-face.png')
    a.click('#looks summary')
    a.fill('#lookName','主场 07')
    a.click('#saveLook button')
    a.get_by_text('客场夜蓝',exact=True).click()
    expect(a.locator('#glasses')).to_have_value('sun')
    a.locator('#savedLooks button').first.click()
    expect(a.locator('#kitNumber')).to_have_value('07')
    expect(a.locator('#glasses')).to_have_value('team')
    a.click('[data-preview-action=upset]')
    a.wait_for_timeout(600)
    a.locator('#jerseyPreview').screenshot(path='/tmp/look-sign.png')
    a.click('#teamPanel .dismiss')
    assert a.locator('.actions [data-type]').evaluate_all("els=>els.slice(0,2).map(e=>e.dataset.type)")==['smoke','upset']
    a.click('.actions [data-type=upset]')
    expect(a.locator('#handView')).to_have_attribute('data-gesture','以下犯上')
    b.wait_for_function("window.reaction?.type==='upset'")
    a.wait_for_timeout(420)
    a.screenshot(path='/tmp/look-first.png')
    expect(a.locator('#handView')).to_be_hidden()
    a.keyboard.press('0')
    expect(a.locator('#handView')).to_have_attribute('data-gesture','以下犯上')
    a.wait_for_timeout(400)
    a.click('.actions [data-type=clap]')
    expect(a.locator('#handView')).to_be_hidden()
    a.reload(wait_until='domcontentloaded')
    menu(a,'teamToggle')
    a.click('#looks summary')
    expect(a.locator('#savedLooks')).to_contain_text('主场 07')
    a.once('dialog',lambda d:d.accept())
    a.locator('#savedLooks button').last.click()
    expect(a.locator('#savedLooks button')).to_have_count(0)


def test_remote_hand_pose_and_release(viewer):
    p=viewer('HAND02')
    poses=p.evaluate("""async ()=>{
      const {supporter,setSupporterAction}=await import('./supporter.js');
      return ['fan','bear','milk-dragon','faker-squirrel','theshy-goat'].map(style=>{
        const model=supporter(0);
        model.userData.setAppearance({style,gender:'female',outfit:'hoodie'});
        model.userData.onFloor=true;
        setSupporterAction(model,'upset');
        const sample=ms=>{
          model.userData.animate(model.userData.actionStart+ms);
          const palms=[];
          model.traverseVisible(o=>{
            if(o.name==='upset-hand'){
              const pos=name=>o.getObjectByName(name).getWorldPosition(o.position.clone());
              palms.push({x:pos('palm').x,z:pos('thumb').z,up:pos('index').y>pos('palm').y});
            }
          });
          return palms;
        };
        const held=sample(650),released=sample(2400);
        return {style,held,released};
      });
    }""")
    for pose in poses:
        right,left=pose['held']
        assert -.115<right['x']<0<left['x']<.115,pose
        assert left['up'] and not right['up'] and left['z']>right['z'],pose
        assert pose['released']==[]


def test_first_person_hands_follow_both_players(viewer):
    a,b=viewer('COLORS01'),viewer('COLORS01')
    expect(a.locator('#presence')).to_have_text('2 / 6 人')
    for p,tone in [(a,'cocoa'),(b,'ivory')]:
        menu(p,'teamToggle')
        p.click('[data-editor-view=accessories]')
        p.select_option('#tone',tone)
        p.click('#teamPanel .dismiss')
    a.evaluate("""async ()=>{
        const T=await import('./vendor/three.js');
        window.renderedColors={};
        const before=T.Scene.prototype.onBeforeRender;
        T.Scene.prototype.onBeforeRender=function(renderer,...rest){
            const id=renderer.domElement.id;
            if(id==='handView'||id==='smokeView'){
                const seen=new Set();
                this.traverseVisible(o=>{
                    if(o.material?.color)seen.add(o.material.color.getHexString());
                });
                window.renderedColors[id]=[...seen];
            }
            return before.call(this,renderer,...rest);
        };
    }""")
    a.click('#smokeAction')
    a.wait_for_function("window.renderedColors.smokeView?.includes('764632')")
    expect(a.locator('#smokeView')).to_be_hidden()
    menu(a,'roomSocial')
    a.locator('#spectatorList button').first.click()
    a.locator('#spectatorList').get_by_text('碰杯').click()
    a.wait_for_function("""['764632','ffdbc6'].every(c=>window.renderedColors.handView?.includes(c))""")
