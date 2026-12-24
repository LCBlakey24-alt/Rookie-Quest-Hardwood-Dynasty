"""Exercise the optional itemized venue package in a disposable Bristol career."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

scope = Path(__file__).with_name("board_directors.py").read_text().split("with sync_playwright() as pw:")[0]
exec(scope.replace('set_default_timeout(8000)', 'set_default_timeout(45000)'))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--disable-dev-shm-usage'])
    page, context, errors = start(browser)
    click = lambda label: button(page, label).click()
    def office():
        click('Arena Management')
        click('Arena development')
    def save():
        wait_save(page)
        return page.evaluate(READ)
    def arena():
        return save()['careerHistory']['arenas']['bristol-breakers']
    def calendar():
        click('Dashboard')
        panel = page.locator('details').filter(has=page.get_by_text('Advance calendar', exact=True))
        if not panel.evaluate('e => e.open'):
            panel.locator('summary').click()
        return panel
    project = page.get_by_role('region', name='Arena development')
    venue = page.locator('.venue-office > header')
    office()
    click('Meet the venue director')
    page.get_by_label('Construction proposal').select_option('standard')
    page.get_by_role('checkbox', name='Training gym', exact=False).check()
    page.get_by_role('checkbox', name='Changing rooms', exact=False).check()
    expect(page.get_by_role('checkbox', name='Front office', exact=False)).to_be_disabled()
    expect(project).to_contain_text('Quoted price £81,000')
    expect(project).to_contain_text('Build time 168 days')
    expect(project).to_contain_text('Owner priority:')
    expect(project).to_contain_text('Board confidence required')
    click('Submit for board approval')
    expect(project).to_contain_text('Submitted facility contract')
    assert arena()['site']['project']['quote']['facilities'] == ['gym', 'locker']
    assert arena()['balance'] == 85000
    page.reload()
    click('Continue')
    office()
    expect(project).to_contain_text('£81,000')
    expect(project).to_contain_text('Training gym')
    for _ in range(4):
        click('Dashboard')
        click('Quick Sim My Next Game')
        office()
        if button(page, 'Sign construction contract').is_visible():
            break
    prior = arena()['balance']
    click('Sign construction contract')
    expect(project).to_contain_text('Under construction')
    signed = arena()
    assert signed['balance'] == prior - 81000
    assert signed['site']['project']['quote']['cost'] == 81000
    assert 'support' not in signed['site']
    expect(venue).to_have_attribute('data-venue-grade', '0')
    page.reload()
    click('Continue')
    office()
    expect(project).to_contain_text('Under construction')
    assert arena()['balance'] == signed['balance']

    # Use actual scheduled calendar work; the construction can cross into the offseason.
    advance = calendar()
    opening = button(page, 'Advance to arena opening')
    if opening.is_visible():
        opening.click()
        expect(advance).to_contain_text('Reached', timeout=90000)
    else:
        page.get_by_text('Simulation shortcuts', exact=True).click()
        page.get_by_label('Select simulation target').select_option('Season End')
        click('Simulate To Key Event')
        expect(page.get_by_role('button', name='Start Season 2', exact=True).or_(page.get_by_role('button', name='Archive season & open job centre', exact=True))).to_be_visible(timeout=90000)
        office()
        if venue.get_attribute('data-venue-grade') == '0':
            advance = calendar()
            expect(opening).to_be_visible()
            opening.click()
            expect(advance).to_contain_text('Reached', timeout=90000)
    office()
    expect(venue).to_have_attribute('data-venue-grade', '1')
    click('Club tour')
    tour = page.get_by_role('region', name='Club tour')
    expect(tour).to_contain_text('Recorded support upgrades: Training gym, Changing rooms')
    expect(tour.locator('figcaption').filter(has_text='Completed facility upgrade')).to_have_count(2)
    final_balance = arena()['balance']
    assert final_balance >= signed['balance']
    page.reload()
    click('Continue')
    office()
    click('Club tour')
    expect(tour).to_contain_text('Recorded support upgrades: Training gym, Changing rooms')
    assert arena()['balance'] == final_balance
    # Persist the resolved site through an actual project action and confirm completion fields.
    click('Arena development')
    click('Meet the venue director')
    assert set(arena()['site']['support']) == {'gym','locker'}
    click('Withdraw proposal')
    assert arena()['balance'] == final_balance
    assert not errors, errors
    print('Quote, board approval, single debit, construction date, completed tour and persistent facility records passed.')
    browser.close()
