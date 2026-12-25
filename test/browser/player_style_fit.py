"""Real managed player role preference, evidence, conversation/cooldown and reload."""
import os,re
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')

def check(browser,w,h):
    page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
    page.set_default_timeout(45000)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script(PAD)
    page.goto(URL)
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(name).click()
    def open_room():
        nav=page.get_by_role('navigation',name='Main navigation')
        group=nav.get_by_role('button',name='Squad',exact=True)
        if group.get_attribute('aria-expanded')=='false':group.click()
        nav.get_by_role('button',name='Dressing room',exact=True).click()
        button('Meet Kai Mercer').click()
    open_room()
    trigger=button('Discuss offensive play style')
    pref_before=trigger.inner_text()
    trust_before=page.locator('.room-numbers dd').first.inner_text()
    trigger.focus()
    page.evaluate('window.padInput(0)')
    modal=page.get_by_role('dialog',name='Offensive play style · Kai Mercer')
    expect(modal).to_be_visible()
    expect(modal.get_by_text('Strongest estimated fit:',exact=False)).to_be_visible()
    expect(modal.locator('.room-style-ratings > div')).to_have_count(4)
    def fit():
        box=modal.bounding_box()
        assert box and box['x']>=0 and box['y']>=0 and box['x']+box['width']<=w+1 and box['y']+box['height']<=h+1,box
        close=modal.get_by_role('button',name='Close style discussion').bounding_box()
        assert close and close['y']+close['height']<=h+1,close
    fit()
    modal.get_by_role('button',name='Discussion',exact=True).click()
    dropdown=modal.get_by_role('combobox',name='Proposed offensive style')
    expect(dropdown).to_be_enabled()
    target=dropdown.locator('option:checked').inner_text()
    expect(modal.get_by_text('Estimated fit',exact=False)).to_be_visible()
    fit()
    modal.get_by_role('button',name='Review film').click()
    response=modal.get_by_role('status')
    expect(response).to_contain_text(re.compile('Style accepted|Style declined'))
    response_saved=response.inner_text()
    expect(modal.get_by_role('button',name='Review film')).to_have_count(0)
    expect(modal.get_by_text('Next conversation in 3 games.',exact=True)).to_be_visible()
    modal.get_by_role('button',name='Role fit',exact=True).click()
    fit()
    if 'Style accepted' in response_saved:
        expect(modal.locator('.room-style-summary p').first).to_contain_text(target)
    modal.get_by_role('button',name='Close style discussion').click()
    expect(trigger).to_be_focused()
    if 'Style accepted' in response_saved:expect(trigger).to_contain_text(target)
    else:expect(trigger).to_have_text(pref_before)
    assert page.locator('.room-numbers dd').first.inner_text()!=trust_before
    pref_after=trigger.inner_text()
    trust_after=page.locator('.room-numbers dd').first.inner_text()
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
    page.reload()
    page.get_by_role('button',name='Continue',exact=True).click()
    open_room()
    expect(trigger).to_have_text(pref_after)
    expect(page.locator('.room-numbers dd').first).to_have_text(trust_after)
    trigger.click()
    modal.get_by_role('button',name='Discussion',exact=True).click()
    expect(modal.get_by_role('status')).to_have_text(response_saved)
    expect(modal.get_by_role('button',name='Review film')).to_have_count(0)
    modal.get_by_role('button',name='Close style discussion').click()
    button('Open Tactics').click()
    button('Player roles').click()
    button('Set roles').click()
    player = page.get_by_label('Choose role player')
    player.select_option(player.locator('option').filter(has_text='Kai Mercer').get_attribute('value'))
    role=page.get_by_role('combobox',name='Kai Mercer offensive role')
    expect(role).to_be_visible()
    expect(role.locator('option:checked')).to_contain_text('Automatic')
    expected='Balanced' if 'Balanced' in pref_after else pref_after.split(' · ')[1]
    expect(role.locator('xpath=..')).to_contain_text('Prefers '+expected)
    assert not errors,errors
    print(f'{w}x{h}: role-fit evidence, gamepad open, recorded conversation/cooldown, cold reload and actual tactics preference agreed.',flush=True)
    page.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    check(browser,1280,720)
    check(browser,1920,1080)
    browser.close()
