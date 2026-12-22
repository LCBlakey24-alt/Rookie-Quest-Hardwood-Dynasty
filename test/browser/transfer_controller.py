"""Follow a live market export with the game's D-pad focus graph in both display densities.

Set TRANSFER_EXPORT to a career produced by transfer_market.py. Import it into fresh
profiles so neither this run nor the earlier season simulation can alter the fixture.
"""
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from gm_controller_reach import AUDIT, PAD, URL


def audit(browser, layout, source):
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)
    market = page.locator('.market-page')
    failures = []
    total = 0

    def confirm(button):
        expect(button).to_be_enabled()
        button.focus()
        page.evaluate('window.padInput(0)')

    def press(index):
        page.evaluate('i => window.padInput(i)', index)

    def click(name, scope=page):
        button = scope.get_by_role('button', name=name, exact=True)
        if scope == page:
            button.click()
        else:
            confirm(button)

    def check(name, minimum):
        nonlocal total
        result = page.evaluate(AUDIT, '.content-area')
        assert result['count'] >= minimum, (layout, name, result)
        if result['unreachable']:
            failures.append((name, result['unreachable']))
        print(layout, name, result, flush=True)
        total += result['count']

    click('Load Game')
    page.get_by_label('Import a save file').set_input_files(source)
    page.get_by_label('Career name').fill('Transfer controller audit')
    click('Import and continue')
    click('Inbox')
    decisions = page.get_by_label('Transfer decisions')
    expect(decisions).to_contain_text('Rival bid leads')
    check('Inbox', 4)
    confirm(decisions.get_by_role('button').filter(has_text='Compare offers').first)
    bids = market.locator('.market-bid')
    first, second = bids.first, bids.nth(1)
    accept = first.get_by_role('button', name=re.compile('^Accept '))
    expect(accept).to_be_focused()
    press(0)
    expect(first.get_by_role('button', name='Cancel')).to_be_focused()
    # A double tap on Accept must only dismiss the confirmation.
    press(0)
    expect(accept).to_be_focused()
    check('Incoming bids', 15)
    ask = first.get_by_role('button', name=re.compile('^Ask '))
    confirm(ask)
    fee = first.get_by_label('Counter fee')
    expect(fee).to_be_focused()
    check('Counteroffer', 15)
    # B reverts the active number edit before closing a draft. Two clubs
    # may be in negotiation at once and only the selected draft should close.
    other = second.get_by_role('button', name=re.compile('^Ask '))
    confirm(other)
    other_fee = second.get_by_label('Counter fee')
    expect(other_fee).to_be_focused()
    value = other_fee.input_value()
    press(0)
    press(15)
    assert int(other_fee.input_value()) > int(value)
    press(1)
    expect(other_fee).to_be_focused()
    expect(other_fee).to_have_value(value)
    press(1)
    expect(other).to_be_focused()
    expect(fee).to_be_visible()
    fee.press('Escape')
    expect(ask).to_be_focused()
    expect(market.locator('.market-confirm')).to_have_count(0)
    click('Shortlist', market)
    check('Shortlist', 8)
    click('Recruit players', market)
    check('Competing bid', 8)
    concede = market.get_by_role('button', name=re.compile('^Concede to '))
    confirm(concede)
    expect(market.get_by_role('button', name='Cancel')).to_be_focused()
    press(1)
    expect(concede).to_be_focused()
    click('Improve on rival', market)
    click('Update offer', market)
    expect(market).to_contain_text('Agreed in principle')
    check('Medical request', 8)
    click('Request medical', market)
    expect(market).to_contain_text('Medical passed')
    expect(market.locator('.ts-clearance')).to_be_focused()
    check('Registration', 8)
    click('Confirm transfer', market)
    expect(market.locator('.market-notice')).to_be_focused()
    expect(market.locator('.market-log article')).to_have_count(1)
    check('Completed deal', 9)
    click('Recruit players', market)
    check('Recruitment', 15)
    for _ in range(3):
        click('Dashboard')
        click('Quick Sim My Next Game')
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
    click('Transfer market')
    click('Recruit players', market)
    bids = market.get_by_label('Active rival bids')
    click('Show all bids', bids)
    expect(bids.get_by_role('article')).to_have_count(6)
    check('All rival bids', 25)
    confirm(bids.get_by_role('button', name=re.compile('^Approach ')).last)
    expect(market.get_by_role('button', name='Improve on rival')).to_be_visible()
    click('Loans & deals', market)
    click('My club', market)
    check('Filtered register', 10)
    assert not failures, failures
    assert not errors, errors
    page.close()
    print(f'{layout}: {total} controls reachable on live market screens.', flush=True)


if __name__ == '__main__':
    fixture = Path(os.environ['TRANSFER_EXPORT'])
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        for density in ('Compact', 'TV'):
            audit(browser, density, fixture)
        browser.close()
