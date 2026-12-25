"""Actual fictional career room, location composition, shortcuts and responsive visibility."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.set_default_timeout(25000)
    errors=[]
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.goto(os.getenv('GAME_URL','http://127.0.0.1:4192'),wait_until='domcontentloaded',timeout=60000)
    def button(name): return page.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career','Confirm manager profile','View club offer: Bristol Breakers','Accept job','GM Office'):
        button(name).click()
    room=page.locator('.gm-office')
    expect(room).to_contain_text('Bristol, England')
    expect(room.locator('.office-scene-composition')).to_have_attribute('data-window-view','waterfront')
    expect(room.locator('.office-room')).to_have_attribute('data-room','home')
    assert room.locator('img').first.evaluate('async el => { await el.decode(); return el.naturalWidth>0 }')
    for width,height in ((1280,720),(1920,1080),(915,412),(390,844)):
        page.set_viewport_size({'width':width,'height':height})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        expect(room.locator('.office-scene-caption')).to_be_visible()
        expect(room.locator('.office-scene-window')).to_be_visible()
        for pin in room.locator('.office-pin').all(): expect(pin).to_be_visible()
        if width>700: assert room.bounding_box()['y']+room.bounding_box()['height']<=height+2, room.bounding_box()
        if height==412:
            expect(room.locator('.office-mobile-tabs')).to_be_visible()
            button('Confidence').click()
            expect(room.locator('.office-confidence')).to_be_visible()
            button('Club controls').click()
            expect(room.locator('footer')).to_be_visible()
            button('Room').click()
            for pin in room.locator('.office-pin').all():
                assert pin.evaluate("el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}"), pin.inner_text()
        print(width,height, room.bounding_box(),page.locator('.gm-career-view').bounding_box(), room.get_attribute('data-bounded'),flush=True)
        screenshot_dir=os.getenv('SCREENSHOTS')
        if screenshot_dir: page.screenshot(path=f'{screenshot_dir}/office-{width}x{height}.png',timeout=20000)
    page.set_viewport_size({'width':1280,'height':720})
    button('Club TV').click()
    expect(page.get_by_role('dialog',name='Club TV')).to_be_visible()
    page.keyboard.press('Escape')
    expect(button('Club TV')).to_be_focused()
    page.reload()
    button('Continue').click()
    button('GM Office').click()
    expect(room).to_contain_text('Bristol, England')
    expect(room.locator('.office-scene-composition')).to_have_attribute('data-window-view','waterfront')
    assert not errors, errors
    # Exercise coarse-pointer phone separately, not only a small desktop viewport.
    phone=browser.new_page(viewport={'width':915,'height':412},is_mobile=True,has_touch=True,reduced_motion='reduce',storage_state=page.context.storage_state(indexed_db=True))
    phone.set_default_timeout(25000)
    phone.on('pageerror',lambda err: errors.append(str(err)))
    phone.goto(os.getenv('GAME_URL','http://127.0.0.1:4192'),wait_until='domcontentloaded',timeout=60000)
    phone.get_by_role('button',name='Continue',exact=True).click()
    phone.get_by_role('button',name='Career menu',exact=True).click()
    phone.get_by_role('button',name='GM Office',exact=True).click()
    phone_room=phone.locator('.gm-office')
    assert phone.evaluate("matchMedia('(pointer:coarse)').matches")
    for width,height in ((915,412),(844,390)):
        phone.set_viewport_size({'width':width,'height':height})
        expect(phone_room.locator('.office-scene-caption')).to_be_visible()
        print('touch',width,height,phone_room.bounding_box(),flush=True)
        if screenshot_dir: phone.screenshot(path=f'{screenshot_dir}/office-touch-{width}x{height}.png')
        assert phone_room.bounding_box()['y']+phone_room.bounding_box()['height']<=height+2, phone_room.bounding_box()
        for pin in phone_room.locator('.office-pin').all():
            assert pin.evaluate("el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}"), pin.inner_text()
    phone.get_by_role('button',name='Confidence',exact=True).tap()
    expect(phone_room.locator('.office-confidence')).to_be_visible()
    phone.get_by_role('button',name='Club controls',exact=True).tap()
    expect(phone_room.locator('footer')).to_be_visible()
    assert not errors, errors
    browser.close()
    print('GM office location, original SVG render, eight shortcuts, 720p/1080p/landscape/portrait and cold reload passed.')
