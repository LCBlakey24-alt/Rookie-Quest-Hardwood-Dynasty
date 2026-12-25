"""Social replay from settled game, no fake Quick Sim clips and no shared preference mutation."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--enable-unsafe-swiftshader'])
    p=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    p.set_default_timeout(60000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'))
    button=lambda name:p.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):
        button(name).click()
    phone=p.get_by_role('dialog',name='GM phone')
    def news(source):
        p.locator('.gm-phone-launch').click()
        phone.get_by_role('button',name='News',exact=True).click()
        phone.get_by_role('button',name=source,exact=True).click()
    news('World news')
    expect(phone.get_by_role('region',name='Club replay clips')).to_contain_text('No verified match clips')
    phone.get_by_role('button',name='Close phone',exact=True).click()
    button('Coach Live').click()
    for _ in range(80):
        if button('View Results').count(): break
        button('Advance to next period' if button('Advance to next period').count() else 'Play Next Minute').click()
    button('View Results').click()
    expect(button('Watch replay')).to_be_visible()
    expect(p.get_by_text('Saving career…',exact=True)).to_have_count(0)
    p.evaluate("localStorage.setItem('hardwood-court-camera','tactical')")
    for source,region in [('World news','Club replay clips'),('Fan feed','Fan replay clips')]:
        news(source)
        clips=phone.get_by_role('region',name=region)
        trigger=clips.locator('button.gm-clip-cover').first
        expect(trigger).to_be_visible()
        trigger.click()
        dialog=p.get_by_role('dialog',name='Social match clip')
        expect(dialog).to_be_visible()
        expect(dialog).to_contain_text('Reconstruction of a recorded play')
        expect(dialog).to_contain_text('Reduced motion')
        assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth + 1')
        # Bristol starts without a purchased corner camera. A fictional fan post
        # must not circumvent the recorded entitlement.
        expect(dialog.locator('.court-broadcast')).to_have_attribute('data-camera','broadcast')
        expect(dialog.get_by_label('Court camera').locator('option[value=corner]')).to_have_count(0)
        dialog.get_by_role('button',name='Close clip').click()
        expect(trigger).to_be_focused()
        phone.get_by_role('button',name='Close phone',exact=True).click()
    assert p.evaluate("localStorage.getItem('hardwood-court-camera')")=='tactical'
    assert not errors, errors
    browser.close()
    print('Verified actual club and fan replay clips, source framing, unchanged camera preference, and focus restoration.')
