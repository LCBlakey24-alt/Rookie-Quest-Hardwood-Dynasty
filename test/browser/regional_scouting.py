"""Real scouting assignment, country map, escalating wage supplement and delayed report."""
import os
import re
from playwright.sync_api import expect,sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1366,'height':768},reduced_motion='reduce')
    page.set_default_timeout(60000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'),wait_until='domcontentloaded')
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    nav=lambda name:page.get_by_role('navigation',name='Main navigation').get_by_role('button',name=name,exact=True)
    button('New GM Career').click();button('View club offer: Bristol Breakers').click();button('Accept job').click()
    nav('Transfer market').click();button('Scouting').click();expect(page.get_by_role('region',name='World scouting assignments')).to_be_visible()
    button('North America').click();expect(page.get_by_role('img',name='North America map')).to_be_visible()
    page.get_by_role('combobox',name='Scouting country').select_option('United States')
    duration=page.get_by_role('combobox',name='Scouting duration');duration.select_option('1')
    wages=page.locator('.regional-book dt').filter(has_text='Additional scout wages').locator('..').locator('dd')
    amount=lambda s:int(re.sub(r'[^0-9]','',s))
    short=amount(wages.inner_text());duration.select_option('2');assert amount(wages.inner_text())>short
    duration.select_option('1');button('Confirm assignment').click()
    expect(page.locator('.regional-missions summary')).to_have_count(1)
    expect(button('Confirm assignment')).to_be_disabled()
    expect(page.locator('.regional-missions summary')).to_contain_text('Due')
    page.locator('.regional-missions summary').click();expect(page.get_by_text('Report is not available yet.',exact=False)).to_be_visible()
    nav('Dashboard').click();button('Quick Sim My Next Game').click()
    nav('Transfer market').click();button('Scouting').click()
    expect(page.locator('.regional-missions summary')).to_contain_text('Report available',timeout=60000)
    page.locator('.regional-missions summary').click();expect(page.get_by_role('button',name='Find in market').first).to_be_visible()
    page.get_by_role('button',name='Find in market').first.click();expect(page.locator('.ts-knowledge')).to_contain_text('Scouted player')
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0,timeout=60000)
    page.reload(wait_until='domcontentloaded');button('Continue').click();nav('Transfer market').click();button('Scouting').click()
    expect(page.locator('.regional-missions summary')).to_have_count(1);expect(page.locator('.regional-missions summary')).to_contain_text('Report available')
    assert not errors,errors
    print('Map, country assignment, increasing wages, duplicate booking rejection, delayed report, player knowledge and saved ledger all passed.',flush=True)
    browser.close()
