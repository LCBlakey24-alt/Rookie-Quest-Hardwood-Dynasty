"""Actual quarter talk: optional, controller/keyboard discoverable, persists on reload."""
import os
from playwright.sync_api import expect, sync_playwright

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')

def check(browser, width, height, phone):
    options={'viewport':{'width':width,'height':height}, 'reduced_motion':'reduce'}
    if phone: options.update(is_mobile=True,has_touch=True,device_scale_factor=1)
    page=browser.new_page(**options)
    errors=[]
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.set_default_timeout(45000)
    page.goto(URL)
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live'):
        button(name).click()
    page.locator('.match-view').get_by_role('button',name='2D court').click()
    page.get_by_role('combobox',name='Playback speed').select_option('Fast')
    expect(button('Team talk')).to_have_count(0)
    button('Full court').click()
    for _ in range(10):
        button('Play Next Minute').click()
    expect(page.get_by_role('heading',name='End of Q1',exact=True)).to_be_visible()
    before=page.locator('.broadcast-team > strong').all_text_contents()
    button('Team talk').focus()
    page.keyboard.press('Enter')
    modal=page.get_by_role('dialog',name='Team talk · after Q1')
    expect(modal).to_be_visible()
    modal.get_by_role('combobox',name='Choose your approach').select_option('challenge')
    def fit():
        for name in ['Back to match' if modal.get_by_role('button',name='Back to match').count() else 'Not now']:
            target=modal.get_by_role('button',name=name)
            box=target.bounding_box()
            assert box and box['y']>=0 and box['y']+box['height']<=height+1 and box['x']+box['width']<=width+1,box
        box=modal.bounding_box()
        assert box and box['width']<=width and box['height']<=height,box
    fit()
    modal.get_by_role('button',name='Deliver talk').click()
    expect(modal.get_by_role('heading',name='Challenge',exact=True)).to_be_visible()
    expect(modal.get_by_role('button',name='Deliver talk')).to_have_count(0)
    expect(modal.get_by_text('Individual match confidence',exact=False)).to_be_visible()
    fit()
    expect(page.locator('.broadcast-team > strong')).to_have_text(before)
    modal.get_by_role('button',name='Back to match').click()
    expect(button('Team talk result')).to_be_focused()
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    expect(page.locator('.broadcast-team > strong')).to_have_text(before)
    expect(button('Team talk result')).to_be_visible()
    button('Team talk result').click()
    expect(page.get_by_role('heading',name='Challenge',exact=True)).to_be_visible()
    modal.get_by_role('button',name='Back to match').click()
    button('Advance to next period').click()
    expect(page.get_by_role('heading',name='Q2',exact=True)).to_be_visible()
    expect(button('Team talk result')).to_have_count(0)
    if not phone:
        expect(page.get_by_text('Team talk:',exact=False).first).to_be_visible()
        for _ in range(9): button('Play Next Minute').click()
        expect(page.get_by_role('heading',name='Half-time',exact=True)).to_be_visible()
        button('Team talk').click()
        half=page.get_by_role('dialog',name='Team talk · after Q2')
        half.get_by_role('combobox',name='Choose your approach').select_option('skip')
        half.get_by_role('button',name='Confirm skip').click()
        expect(half.get_by_text('Skipped · no effect',exact=False)).to_be_visible()
        half.get_by_role('button',name='Back to match').click()
        button('Advance to next period').click()
        expect(page.get_by_role('heading',name='Q3',exact=True)).to_be_visible()
    assert not errors,errors
    print(f'{width}x{height}: optional interval talk, bounded dialog, unchanged score, persisted one choice and resume passed.',flush=True)
    page.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    check(browser,1280,720,False)
    check(browser,915,412,True)
    browser.close()
