"""Real BSBL Coach Live: timeout request, grant, held clock, changes, save/resume."""
import os, re
from gm_controller_reach import PAD
from playwright.sync_api import expect,sync_playwright

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')

def exercise(browser,w,h,phone):
    options={'viewport':{'width':w,'height':h},'reduced_motion':'reduce'}
    if phone:options.update(is_mobile=True,has_touch=True,device_scale_factor=1)
    page=browser.new_page(**options)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(45000)
    if not phone: page.add_init_script(PAD)
    page.goto(URL)
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live'):button(name).click()
    page.locator('.match-view').get_by_role('button',name='2D court').click()
    page.get_by_role('combobox',name='Playback speed').select_option('Fast')
    button('Full court').click()
    expect(page.get_by_role('button',name=re.compile('Request timeout'))).to_have_count(0)
    button('Play Next Minute').click()
    request=button('Request timeout · 2 left')
    expect(request).to_be_enabled()
    request.click()
    modal=page.get_by_role('dialog',name=re.compile('^Charged timeout'))
    for _ in range(15):
        if modal.is_visible():break
        if button('Advance to next period').is_visible():
            button('Advance to next period').click()
            if not modal.is_visible() and request.is_visible():request.click()
        else:
            expect(button('Cancel timeout request')).to_be_visible()
            expect(page.get_by_text('Waiting for a legal stoppage at a minute boundary')).to_be_visible()
            button('Play Next Minute').click()
    expect(modal).to_be_visible()
    expect(modal.get_by_text('1 left this window',exact=False)).to_be_visible()
    before=page.locator('.broadcast-team > strong').all_text_contents()
    title=modal.get_by_role('heading').inner_text()
    score=page.locator('.broadcast-clock [aria-label$="on the game clock"]').inner_text()
    def fit():
        box=modal.bounding_box()
        assert box and box['height']<=h and box['width']<=w,box
        end=modal.get_by_role('button',name='End timeout')
        e=end.bounding_box()
        assert e and e['y']>=0 and e['y']+e['height']<=h+1 and e['x']+e['width']<=w+1,e
    fit()
    pace='Slow' if modal.get_by_role('combobox',name='Timeout pace').input_value()=='Fast' else 'Fast'
    defence='Zone' if modal.get_by_role('combobox',name='Timeout defence').input_value()=='Press' else 'Press'
    modal.get_by_role('combobox',name='Timeout pace').select_option(pace)
    modal.get_by_role('combobox',name='Timeout defence').select_option(defence)
    modal.get_by_role('button',name='Substitutions').click()
    substitute=modal.get_by_role('combobox',name='Timeout substitute')
    candidate=substitute.locator('option:not([disabled])').nth(1)
    name=candidate.inner_text().split(' · ')[0]
    candidate_id=candidate.get_attribute('value')
    substitute.select_option(candidate_id)
    expect(modal.get_by_text('Next five:',exact=False)).to_contain_text(name)
    fit()
    expect(page.locator('.broadcast-team > strong')).to_have_text(before)
    expect(page.locator('.broadcast-clock [aria-label$="on the game clock"]')).to_have_text(score)
    page.keyboard.press('Escape')
    expect(modal).to_be_visible() # accidental back cannot skip a charged timeout
    if not phone:
        page.evaluate('window.padInput(1)')
        expect(modal).to_be_visible()
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    expect(modal).to_be_visible()
    expect(modal.get_by_role('heading')).to_have_text(title)
    expect(page.locator('.broadcast-team > strong')).to_have_text(before)
    expect(modal.get_by_role('combobox',name='Timeout pace')).to_have_value(pace)
    expect(modal.get_by_role('combobox',name='Timeout defence')).to_have_value(defence)
    modal.get_by_role('button',name='Substitutions').click()
    expect(modal.get_by_text('Next five:',exact=False)).to_contain_text(name)
    fit()
    modal.get_by_role('button',name='End timeout').click()
    expect(modal).to_have_count(0)
    expect(button('Request timeout · 1 left')).to_be_visible()
    expect(page.locator('.broadcast-team > strong')).to_have_text(before)
    button('Play Next Minute').click()
    expect(page.get_by_text('Charged timeout completed',exact=False).first).to_be_visible()
    expect(page.get_by_text('Pace switched to '+pace,exact=False).first).to_be_visible()
    assert not errors,errors
    print(f'{w}x{h}: actual BSBL stoppage charged, held score/clock, tactics/substitution and saved timeout resumed.',flush=True)
    page.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    exercise(b,1280,720,False)
    exercise(b,915,412,True)
    b.close()
