import io
import math
import os
import re
import struct
import wave

from playwright.sync_api import expect, sync_playwright
from test_social import viewer, URL


def test_record_preview_cancel_and_send():
    with sync_playwright() as api:
        browser=api.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,
            args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
        errors=[]
        def enter(room,width):
            p=browser.new_page(viewport={'width':width,'height':750})
            p.set_default_timeout(7500)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.route(re.compile(r'^https://'),lambda r:r.fulfill(body=''))
            p.add_init_script("""const original=navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices);
              if(original)navigator.mediaDevices.getUserMedia=async c=>{
                const stream=await original(c);window.mic=stream.getAudioTracks()[0];return stream;
              };
              const audio=HTMLMediaElement.prototype.play;
              HTMLMediaElement.prototype.play=function(){
                if(this.src.startsWith('data:audio/'))window.received=this;
                return audio.call(this)
              };""")
            p.goto(URL+'/#mode=guest&room='+room,wait_until='domcontentloaded')
            expect(p.locator('#presence')).to_contain_text('/ 6')
            return p
        a,b,c=enter('NOTES01',746),enter('NOTES01',320),enter('NOTES02',900)
        expect(a.locator('#stage')).to_have_attribute('data-visible-players','1')
        b.click('#watchNow')
        a.keyboard.press('t')
        expect(a.locator('#msg')).to_be_focused()
        a.keyboard.type('mzxc')
        expect(a.locator('#voicePanel')).to_be_hidden()
        a.keyboard.press('Escape')
        a.keyboard.press('z')
        expect(b.locator('#messages')).to_contain_text('kskbl')
        expect(b.locator('#danmuLayer .danmu')).to_be_visible()
        a.keyboard.press('m')
        expect(a.locator('#stopNote')).to_be_visible()
        a.keyboard.press('Escape')
        a.wait_for_function("mic.readyState==='ended'")
        a.click('#recordVoice')
        expect(a.locator('#stopNote')).to_be_visible()
        a.wait_for_timeout(1050)
        a.click('#stopNote')
        expect(a.locator('#notePreview')).to_be_visible()
        a.wait_for_function("mic.readyState==='ended'")
        a.locator('#notePreview').evaluate('audio=>audio.play()')
        expect(b.locator('#messages .note-play')).to_have_count(1)
        a.click('#submitNote')
        expect(a.locator('#messages .note-play')).to_have_count(2)
        expect(b.locator('#noteAlert')).to_contain_text('发来语音')
        b.wait_for_function('window.received?.currentTime>0')
        assert b.evaluate('''async()=>{
          const track=window.received;
          const buffer=await (await fetch(track.src)).arrayBuffer();
          const pcm=await new OfflineAudioContext(1,1,16000).decodeAudioData(buffer);
          return !track.muted && track.volume>0 && pcm.getChannelData(0).some(v=>Math.abs(v)>.001);
        }''')
        b.click('#noteAlert')
        b.wait_for_function('window.received?.currentTime>0')
        expect(c.locator('#messages')).to_be_empty()
        a.click('#recordVoice')
        expect(a.locator('#stopNote')).to_be_visible()
        expect(a.locator('#notePreview')).to_be_visible(timeout=18500)
        assert a.evaluate("mic.readyState==='ended'")
        a.click('#discardNote')
        a.evaluate("""()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('blocked','NotAllowedError')}}""")
        a.click('#recordVoice')
        expect(a.locator('#noteStatus')).to_contain_text('请允许麦克风')
        a.click('#discardNote')
        expect(b.locator('#messages .note-play')).to_have_count(2)
        browser.close()
        assert not errors,errors


def test_local_excerpt_and_room_playback(viewer):
    a,b=viewer('CLIPS01'),viewer('CLIPS01',375)
    # Two distinct tones before/after 7 s make a wrong trim detectable.
    audio=io.BytesIO()
    with wave.open(audio,'wb') as out:
        out.setparams((1,2,24000,0,'NONE',''))
        out.writeframes(b''.join(struct.pack('<h',int(9000*math.sin(2*math.pi*(220 if i<168000 else 880)*i/24000))) for i in range(240000)))
    for index,name,seconds,hz in [(0,'我 Chovy',2,880),(1,'Niceee！',3,220)]:
        a.click('#browsePhrases')
        a.click('#customClips')
        a.select_option('#clipSlot',index=index)
        a.set_input_files('#clipFile',{'name':'test.wav','mimeType':'audio/wav','buffer':audio.getvalue()})
        expect(a.locator('#submitNote')).to_be_visible()
        a.wait_for_function("document.querySelector('#notePreview').duration==="+str(seconds))
        a.click('#submitNote')
        expect(a.locator('#voiceShortcuts button').nth(index)).to_contain_text(name)
        crossings=a.evaluate("""key=>{
          const wav=atob(localStorage.getItem('arena.clip.'+key).split(',')[1]);
          const samples=new Int16Array(Uint8Array.from(wav,c=>c.charCodeAt(0)).buffer,44);
          return samples.filter((s,i)=>s>0&&samples[i-1]<=0).length;
        }""",name)
        assert abs(crossings-hz*seconds)<3
    a.reload(wait_until='domcontentloaded')
    expect(a.locator('#presence')).to_contain_text('2 / 6')
    a.keyboard.press('z')
    expect(b.locator('#messages .note-play')).to_have_text('我 Chovy')
    a.wait_for_timeout(1350)
    a.keyboard.press('x')
    expect(b.locator('#messages .note-play').last).to_have_text('Niceee！')
