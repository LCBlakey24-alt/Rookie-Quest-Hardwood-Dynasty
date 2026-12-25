"""Read-only calendar, date purpose badges, paging and keyboard focus."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
URL=os.getenv('GAME_URL','http://127.0.0.1:8790')
OUT=Path(os.getenv('SCREENSHOT_DIR','/tmp'))
OUT.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.set_default_timeout(30000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    b=lambda name:page.get_by_role('button',name=name,exact=True)
    page.goto(URL)
    for name in ('New GM Career','Confirm manager profile','View club offer: Bristol Breakers','Accept job'): b(name).click()
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
    b('Full schedule').click();b('Month view').click()
    modal=page.get_by_role('dialog',name='Season calendar',exact=True)
    expect(modal).to_be_visible()
    expect(modal.get_by_text('Regular league',exact=True)).to_be_visible()
    expect(modal.get_by_text('Scheduled',exact=True)).to_be_visible()
    for _ in range(3):
        if modal.get_by_role('heading',name='October 2026').is_visible():break
        b('Next month').click()
    october31=modal.locator('.full-month-cell:has(time[datetime="2026-10-31"])')
    expect(october31.locator('[data-purpose=holiday]')).to_be_visible()
    october31.click()
    for _ in range(10):
        if modal.get_by_text('Local observance',exact=True).is_visible():break
        b('Next event').click()
    expect(modal.get_by_text('Halloween',exact=True)).to_be_visible()
    expect(modal.get_by_text('Observance only;',exact=False)).to_be_visible()
    assert modal.locator('.full-month-cell [data-purpose=cup]').count()==0
    for width,height in ((1280,720),(1920,1080),(915,412),(844,390)):
        page.set_viewport_size({'width':width,'height':height})
        page.evaluate('document.fonts.ready')
        geometry=modal.evaluate("""el=>({width:el.clientWidth,height:el.clientHeight,scrollWidth:el.scrollWidth,scrollHeight:el.scrollHeight,
          bad:[...el.querySelectorAll('button:not([disabled])')].map(b=>({b:b.innerText,r:b.getBoundingClientRect()})).filter(({r})=>r.width<40||r.height<40||r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1)})""")
        assert geometry['scrollWidth']<=geometry['width']+1 and geometry['scrollHeight']<=geometry['height']+1,(width,height,geometry)
        assert geometry['bad']==[],(width,height,geometry)
        page.screenshot(path=str(OUT/f'calendar-purpose-{width}x{height}.png'))
    page.keyboard.press('Tab')
    assert modal.evaluate('el=>el.contains(document.activeElement)')
    page.keyboard.press('Escape')
    expect(modal).to_have_count(0)
    expect(b('Month view')).to_be_focused()
    page.reload();b('Continue').click();b('Full schedule').click();b('Month view').click()
    expect(modal.get_by_text('Regular league',exact=True)).to_be_visible()
    b('Plan workload').click()
    expect(page.get_by_label('Workload fixture',exact=True)).to_be_visible()
    assert not errors,errors
    print('Calendar purposes, holiday, four landscape sizes, keyboard, cold reload and workload navigation passed.')
    browser.close()
