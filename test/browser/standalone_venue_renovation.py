"""Verify a standalone support renovation at an existing community arena."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

scope = Path(__file__).with_name("board_directors.py").read_text().split("with sync_playwright() as pw:")[0]
exec(scope.replace('Bristol Breakers', 'London Lionsgate').replace('set_default_timeout(8000)', 'set_default_timeout(45000)'))
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage'])
    page,context,errors=start(browser)
    click=lambda label: button(page,label).click()
    def office():
        click('Arena Management')
        click('Arena development')
    def arena():
        wait_save(page)
        return page.evaluate(READ)['careerHistory']['arenas']['london-lionsgate']
    office()
    venue=page.locator('.venue-office > header')
    project=page.get_by_role('region',name='Arena development')
    expect(venue).to_have_attribute('data-venue-grade','1')
    cap=venue.get_by_text('Capacity',exact=True).locator('..').locator('dd').inner_text()
    click('Plan standalone support renovation')
    page.get_by_label('Construction proposal').select_option('standard')
    expect(button(page,'Submit for board approval')).to_be_disabled()
    page.get_by_role('checkbox',name='Changing rooms',exact=False).check()
    expect(project).to_contain_text('Quoted price £12,000')
    expect(project).to_contain_text('Build time 21 days')
    click('Submit for board approval')
    quote=arena()['site']['project']['quote']
    assert quote['facilities']==['locker'] and quote['cost']==12000
    for _ in range(4):
        click('Dashboard')
        click('Quick Sim My Next Game')
        office()
        if button(page,'Sign construction contract').is_visible():break
    expect(project).to_contain_text('£6,000 deposit')
    expect(project).to_contain_text('£6,000 reserved for opening')
    prior=arena()['balance']
    click('Sign construction contract')
    expect(project).to_contain_text('ring-fenced until opening')
    signed=arena()
    assert signed['balance']==prior-12000
    click('Dashboard')
    advance=page.locator('details').filter(has=page.get_by_text('Advance calendar',exact=True))
    if not advance.evaluate('e => e.open'):advance.locator('summary').click()
    click('Advance to arena opening')
    expect(advance).to_contain_text('Reached',timeout=90000)
    office()
    expect(venue).to_have_attribute('data-venue-grade','1')
    assert venue.get_by_text('Capacity',exact=True).locator('..').locator('dd').inner_text()==cap
    click('Club tour')
    tour=page.get_by_role('region',name='Club tour')
    expect(tour).to_contain_text('Recorded support upgrades: Changing rooms')
    closing=arena()['balance']
    assert closing>=signed['balance']
    page.reload()
    click('Continue')
    office()
    click('Club tour')
    expect(tour).to_contain_text('Recorded support upgrades: Changing rooms')
    assert arena()['balance']==closing
    click('Arena development')
    click('Plan standalone support renovation')
    expect(page.get_by_role('checkbox',name='Changing rooms',exact=False)).to_have_count(0)
    assert arena()['site']['support']['locker']==signed['site']['project']['deadline']
    click('Withdraw proposal')
    assert arena()['balance']==closing
    assert not errors,errors
    browser.close()
    print('Standalone community renovation: itemized quote, two ring-fenced payment stages, unchanged capacity, completed records and reload.')
