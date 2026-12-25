"""Exercise a rejected offer, a saved counter and a signed extension in Bristol."""
import os
from playwright.sync_api import expect, sync_playwright
from pathlib import Path

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1366,'height':850},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL','http://127.0.0.1:4173/'))
    def click(name): page.get_by_role('button',name=name,exact=True).click()
    def resume():
        expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
        page.reload()
        click('Continue');click('Contracts')
    def shot(name):
        if os.getenv('SCREENSHOT_DIR'):
            panel.screenshot(path=Path(os.environ['SCREENSHOT_DIR'])/('renewals-'+name+'.png'))
    click('New GM Career'); click('Confirm manager profile');click('View club offer: Bristol Breakers');click('Accept job');click('Contracts');click('Negotiate')
    panel=page.get_by_role('region',name='Renewal talks with Ruben Scott')
    salary=panel.get_by_label('Annual salary (£)')
    send=panel.get_by_role('button',name='Send renewal offer')
    expect(panel).to_be_visible()
    shot('start')
    salary.fill('500000')
    expect(send).to_be_disabled()
    salary.fill('1000')
    send.click()
    expect(panel).to_contain_text('Declined')
    salary.fill('55000')
    panel.get_by_label('Contract length').select_option('2')
    send.click()
    expect(panel).to_contain_text('Counteroffer')
    shot('counter')
    resume()
    expect(panel).to_contain_text('£65,000/year')
    page.set_viewport_size({'width':375,'height':812})
    shot('counter-phone')
    click('Revise offer')
    shot('revise-phone')
    assert panel.evaluate('el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth')
    page.set_viewport_size({'width':320,'height':640})
    assert panel.evaluate('el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth')
    click('Review counteroffer');click('Sign counteroffer')
    expect(panel).to_have_count(0)
    page.set_viewport_size({'width':1366,'height':850})
    resume()
    expect(page.locator('.contract-row').filter(has_text='Ruben Scott')).to_contain_text('8 min/game promised')
    expect(page.get_by_role('article',name='Next season payroll')).to_contain_text('£1,619,000')
    assert not errors,errors
    print('Sign and resume OK')
    b.close()
