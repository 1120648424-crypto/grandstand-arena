import os
from playwright.sync_api import sync_playwright,expect
URL=os.getenv('VENUE_TEST_URL','http://127.0.0.1:4173')

def test_seat_expands_player_in_place_and_leave_animates_back():
    with sync_playwright() as p:
        b=p.chromium.launch(channel=os.getenv('PLAYWRIGHT_CHANNEL') or None,headless=True)
        page=b.new_page(viewport={'width':1120,'height':780})
        page.goto(URL+'#mode=guest&room=CINEMATEST')
        expect(page.locator('#presence')).to_have_text('1 / 6 人')
        page.evaluate("""()=>{window.playerNode=document.createElement('iframe');playerNode.className='media-live';playerNode.srcdoc='<p>Live test player</p>';document.querySelector('#screen').replaceChildren(playerNode);window.playerParent=playerNode.parentNode;}""")
        page.evaluate("""() => {
          window.transitions = [];
          new MutationObserver(() => {
            const phase = document.body.dataset.seatTransition;
            if (phase) transitions.push(phase);
          }).observe(document.body, {attributes:true, attributeFilter:['data-seat-transition']});
        }""")
        page.locator('#autoSeat').click()
        page.wait_for_function("transitions.includes('entering')",timeout=15000)
        expect(page.locator('#seatStatus')).to_contain_text('已入座',timeout=15000)
        page.screenshot(path='/tmp/arena-cinema.png')
        bounds=page.locator('#screen').bounding_box()
        assert abs(bounds['x'])<1 and abs(bounds['y'])<1
        assert abs(bounds['width']-1120)<1 and abs(bounds['height']-780)<1
        assert page.evaluate('playerNode===document.querySelector("#screen iframe")&&playerNode.parentNode===playerParent')
        page.locator('#walkToggle').click()
        page.wait_for_function("transitions.includes('leaving')",timeout=3000)
        expect(page.locator('#seatStatus')).to_have_text('在过道')
        assert not page.locator('body').evaluate("b=>b.classList.contains('seat-cinema')")
        assert page.evaluate('playerNode.parentNode===playerParent')
        page.locator('#exitArena').click()
        expect(page.locator('#home')).to_be_visible()
        b.close()
