"""Optional career guide: new/old saves, phone landscape, desktop and controller."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4230')
EVIDENCE = os.getenv('TUTORIAL_EVIDENCE')
PREF = 'hardwood-career-guide-v1'
PAD = """(() => {
  const pad = { connected:true, mapping:'standard', buttons:Array.from({length:16},()=>({pressed:false,value:0})), axes:[0,0,0,0] };
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  window.tapPad=async n=>{pad.buttons[n].pressed=true;pad.buttons[n].value=1;await frame();pad.buttons[n].pressed=false;pad.buttons[n].value=0;await frame();};
})()"""

def new_career(page):
    page.goto(URL)
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        page.get_by_role('button',name=name,exact=True).click()
    expect(page.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()

def button(page, label):
    return page.get_by_role('button', name=label, exact=True)

def fits(page, dlg):
    size = page.evaluate('({width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth})')
    box = dlg.bounding_box()
    assert box['x']>=-1 and box['y']>=-1 and box['x']+box['width']<=size['width']+1 and box['y']+box['height']<=size['height']+1, (size, box)
    assert size['scroll'] <= size['width']+1, size
    for el in dlg.locator('button:not([disabled])').all():
        assert el.bounding_box()['height'] >= 43
    return size, box

def screenshot(page, name):
    if EVIDENCE:
        Path(EVIDENCE).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(EVIDENCE)/f'{name}.png'),scale='css')

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    desktop=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    errors=[]
    desktop.on('pageerror',lambda e:errors.append(str(e)))
    desktop.add_init_script(PAD)
    desktop.set_default_timeout(60000)
    new_career(desktop)
    trigger=button(desktop,'Start tutorial')
    expect(trigger).to_be_visible()
    expect(desktop.get_by_role('dialog',name='Tutorial & help')).not_to_be_visible()
    # Controller A opens the focused trigger; B dismisses the optional modal.
    trigger.focus();desktop.evaluate('window.tapPad(0)')
    guide=desktop.get_by_role('dialog',name='Tutorial & help')
    expect(guide).to_be_visible()
    expect(guide.get_by_text('Step 1 of 7',exact=True)).to_be_visible()
    fits(desktop,guide);screenshot(desktop,'tutorial-desktop')
    desktop.evaluate('window.tapPad(1)')
    expect(guide).not_to_be_visible()
    expect(trigger).to_be_focused()
    expect(trigger).to_be_visible()  # closing did not mark the guide completed.
    trigger.click()
    button(guide,'Next').click();expect(guide.get_by_text('Step 2 of 7',exact=True)).to_be_visible()
    button(guide,'Back').click();expect(guide.get_by_text('Step 1 of 7',exact=True)).to_be_visible()
    button(guide,'Skip tutorial').click()
    expect(guide).not_to_be_visible()
    expect(button(desktop,'Tutorial and help')).to_be_visible()
    assert desktop.evaluate(f'localStorage.getItem("{PREF}")')=='dismissed'
    desktop.reload();button(desktop,'Continue').click()
    expect(button(desktop,'Tutorial and help')).to_be_visible()
    expect(guide).not_to_be_visible()
    nav=desktop.get_by_role('navigation',name='Main navigation')
    button(nav,'Tactics').click();button(desktop,'Tutorial and help').click()
    expect(guide.get_by_label('Help topic')).to_be_visible()
    assert guide.get_by_label('Help topic').locator('option:checked').inner_text()=='Tactics'
    expect(guide.get_by_role('heading',name='Tactics',exact=True)).to_be_visible()
    assert 'Draft Room' not in guide.get_by_label('Help topic').locator('option').all_text_contents() # BSBL
    guide.get_by_label('Help topic').select_option(label='Transfer market')
    button(guide,'Open Transfer market').click()
    expect(guide).not_to_be_visible()
    expect(desktop.get_by_role('region',name='Transfer market')).to_be_visible()
    # A pre-existing save without the new preference has no automatic tutorial offer.
    desktop.evaluate(f'localStorage.removeItem("{PREF}")')
    desktop.reload();button(desktop,'Continue').click()
    expect(button(desktop,'Tutorial and help')).to_be_visible()
    assert not errors, errors
    desktop.close()

    for width,height in [(915,412),(844,390),(390,844)]:
        device=p.devices['Galaxy S9+ landscape'].copy()
        device.update(viewport={'width':width,'height':height},screen={'width':width,'height':height},device_scale_factor=1)
        phone=browser.new_page(**device,reduced_motion='reduce')
        phone.set_default_timeout(60000)
        errors=[]
        phone.on('pageerror',lambda e:errors.append(str(e)))
        new_career(phone)
        button(phone,'Start tutorial').tap()
        guide=phone.get_by_role('dialog',name='Tutorial & help')
        expect(guide).to_be_visible()
        fits(phone,guide)
        screenshot(phone,f'tutorial-phone-{width}')
        for i in range(1,7):
            button(guide,'Next').tap()
            expect(guide.get_by_text(f'Step {i+1} of 7',exact=True)).to_be_visible()
        button(guide,'Finish tutorial').tap()
        expect(button(phone,'Tutorial and help')).to_be_visible()
        button(phone,'Tutorial and help').tap()
        guide.get_by_label('Help topic').select_option(label='Live matches')
        expect(guide.get_by_role('heading',name='Live matches',exact=True)).to_be_visible()
        sizes, box=fits(phone,guide)
        button(guide,'Close').tap()
        expect(guide).not_to_be_visible()
        assert not errors,errors
        print(f'{width}x{height} tutorial and help pass: {box}',flush=True)
        phone.close()
    browser.close()
