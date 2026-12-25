"""Make a club-to-club trade outside the BSBL through the real UI, then confirm it survives a reload."""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8790')


def button(scope, label):
    return scope.get_by_role('button', name=label, exact=True)


def wait_save(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)


def start(page, league, club):
    page.goto(URL)
    page.evaluate('indexedDB.deleteDatabase("hardwood-dynasty-careers")')
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    toggle = button(page, 'Change league')
    if toggle.is_visible() and toggle.get_attribute('aria-expanded') != 'true':
        toggle.click()
    button(page, league).click()
    button(page, f'View club offer: {club}').click()
    button(page, 'Accept job').click()
    expect(page.locator('.gm-career-view')).to_be_visible()
    wait_save(page)


def trade(page, league, rival, outgoing, incoming, deadline):
    button(page, 'Trade Centre').click()
    centre = page.locator('section.trade-centre')
    expect(centre).to_contain_text(f'{league} · One contracted player per club · Through Round {deadline}.')
    form = page.get_by_role('group', name='Propose a player swap')
    form.get_by_role('combobox', name='Other club').select_option(rival)
    form.get_by_role('combobox', name='Offer player').select_option(outgoing)
    form.get_by_role('combobox', name='Request player').select_option(incoming)
    button(page, 'Send trade offer').click()
    expect(page.get_by_label('Current offer')).to_contain_text('Awaiting their reply')
    # The reply arrives after the next simulated prep slot, as BSBL replies arrive the next day.
    button(page, 'Dashboard').click()
    button(page, 'Advance Prep Slot').first.click()
    wait_save(page)
    button(page, 'Trade Centre').click()
    expect(page.get_by_label('Current offer')).to_contain_text('Accepted in principle')
    expect(page.locator('details.trade-correspondence')).to_contain_text(re.compile(r'Prep slot \d before game 1'))
    button(page, 'Confirm player swap').click()
    expect(button(page, 'Confirm player swap')).to_have_count(0)
    wait_save(page)


def roster_names(page):
    button(page, 'Roster').click()
    return page.locator('.gm-career-view').inner_text()


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    # North America: Orlando send Amari Avery to Boston for Adrian Rhodes.
    start(page, 'NABL · US & Canada', 'Orlando Comets')
    button(page, 'League').click()
    page.locator('summary', has_text='Competition rules').click()
    expect(page.locator('.league-screen')).to_contain_text('One-for-one player swaps with clubs in this league through Round 60.')
    trade(page, 'NABL', 'nabl-bos', 'nabl-orl-p1', 'nabl-bos-p1', 60)
    text = roster_names(page)
    assert 'Adrian Rhodes' in text and 'Amari Avery' not in text, 'Orlando roster did not change'
    page.reload()
    button(page, 'Continue').click()
    text = roster_names(page)
    assert 'Adrian Rhodes' in text and 'Amari Avery' not in text, 'Orlando trade was lost on reload'

    # France: the same Trade Centre and rules in a national league.
    start(page, 'FPL · France', 'Paris Muses')
    trade(page, 'FPL', 'fpl-02', 'fpl-01-p1', 'fpl-02-p1', 20)
    text = roster_names(page)
    assert 'Pascal Perret' in text and 'Adrien Aubert' not in text, 'Paris roster did not change'

    assert not errors, errors
    browser.close()
    print('NABL and FPL trades: offer, reply after a prep slot, confirmation, roster change and reload passed.')
