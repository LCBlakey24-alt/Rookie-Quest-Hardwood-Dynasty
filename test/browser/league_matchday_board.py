"""Price and play a home gate outside the BSBL, and read the board's review, through the real UI and a reload."""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8790')


def button(scope, label):
    return scope.get_by_role('button', name=label, exact=True)


def wait_save(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)


def fixture_club(page, side):
    participant = page.locator('.gm-fixture-club').filter(has=page.get_by_text(side, exact=True))
    return ' '.join(participant.locator('.club-wordmark').text_content().split())


def reload(page):
    wait_save(page)
    page.reload()
    button(page, 'Continue').click()
    expect(page.locator('.gm-career-view')).to_be_visible()


def career(page, league, club, arena, money, directors):
    page.goto(URL)
    page.evaluate('indexedDB.deleteDatabase("hardwood-dynasty-careers")')
    page.goto(URL)
    button(page, 'New GM Career').click()
    toggle = button(page, 'Change league')
    if toggle.is_visible() and toggle.get_attribute('aria-expanded') != 'true':
        toggle.click()
    button(page, league).click()
    button(page, f'View club offer: {club}').click()
    offer = page.get_by_role('region', name='Club offer')
    expect(offer).to_contain_text(re.compile(r'\d+ wins'))
    expect(offer).to_contain_text(re.compile(r'From \d+ regular-season games'))
    button(page, 'Accept job').click()
    expect(page.locator('.gm-career-view')).to_be_visible()
    wait_save(page)

    finance = button(page, 'Board & Finance')
    finance.click()
    board = page.get_by_role('article', name='Board of directors')
    amount = re.escape(money) + r'[\d,]+'
    expect(board).to_contain_text(re.compile(f'Player wages: {amount} / {amount} per year'))
    expect(board.get_by_role('list', name='Board correspondence')).to_contain_text(re.compile(f'annual player wage ceiling {amount}'))
    expect(board).not_to_contain_text('£')
    expect(board).not_to_contain_text(' FU')
    expect(page.get_by_role('region', name='Board directors', exact=True)).to_have_count(1 if directors else 0)
    expect(page.get_by_role('region', name='Governor briefing', exact=True)).to_have_count(0 if directors else 1)

    matchday = page.get_by_role('article', name='Matchday finances')
    expect(matchday).to_contain_text('0 home games recorded')
    expect(matchday).to_contain_text(arena)
    standard, premium = PRICES[money]
    expect(matchday).to_contain_text('Unpriced games use ' + standard)
    expect(matchday).not_to_contain_text('£')
    expect(matchday).not_to_contain_text(' FU')
    opponent = matchday.get_by_role('heading', name=re.compile('^Next home game')).inner_text().split(': ', 1)[1]
    button(matchday, f'Set {premium} tickets').click()
    expect(matchday).to_contain_text('Current price: ' + premium)
    reload(page)
    finance.click()
    expect(matchday).to_contain_text('Current price: ' + premium)

    dashboard = button(page, 'Dashboard')
    for _ in range(8):
        dashboard.click()
        if fixture_club(page, 'Home') == club:
            assert fixture_club(page, 'Away') == opponent, (fixture_club(page, 'Away'), opponent)
            button(page, 'Quick Sim My Next Game').click()
            break
        button(page, 'Quick Sim My Next Game').click()
        wait_save(page)
        finance.click()
        expect(matchday).to_contain_text('0 home games recorded')
    else:
        raise AssertionError(f'{club}: no first home game found')
    wait_save(page)
    finance.click()
    expect(matchday).to_contain_text('1 home game recorded')
    receipt = matchday.get_by_role('list', name='Matchday receipts').get_by_role('listitem')
    expect(receipt).to_contain_text(opponent)
    expect(receipt).to_contain_text(premium + ' each')
    seen = receipt.inner_text()
    expect(board).to_contain_text(re.compile(r'Regular-season wins: \d+ / \d+, after [1-9]\d* of \d+ games'))
    reload(page)
    finance.click()
    expect(matchday).to_contain_text('1 home game recorded')
    assert receipt.inner_text() == seen
    expect(board).to_contain_text(re.compile(r'after [1-9]\d* of \d+ games'))
    return seen


# The standard and premium ticket are the same two prices in every league, shown in the league's own currency.
PRICES = {'$': ('$22.50', '$32.50'), '€': ('€20.70', '€29.90')}


def director_meeting(page):
    """Book, attend and reload a board-director meeting on a prep-slot calendar."""
    button(page, 'Board & Finance').click()
    panel = page.get_by_role('region', name='Board directors', exact=True)
    name = panel.get_by_role('article', name='Finance director').locator('strong').inner_text()
    panel.get_by_role('button', name=re.compile('^Book finance director')).first.click()
    expect(panel.get_by_label('Scheduled board meeting')).to_contain_text('Meeting confirmed.')
    expect(page.get_by_role('region', name='Club calendar')).to_contain_text('Board: ' + name)
    reload(page)
    button(page, 'Dashboard').click()
    for _ in range(6):
        if button(page, 'Open board meeting').count():
            break
        button(page, 'Advance Prep Slot').first.click()
        wait_save(page)
    button(page, 'Open board meeting').first.click()
    page.get_by_label('Bring evidence on').select_option('Payroll')
    button(page, 'Attend meeting').click()
    expect(panel.get_by_role('status')).to_contain_text('Attended.')
    reload(page)
    button(page, 'Board & Finance').click()
    expect(panel).to_contain_text('Attended')


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # NABL keeps its Governor briefing as the board meeting; other leagues meet their directors.
    print('Orlando', career(page, 'NABL · US & Canada', 'Orlando Comets', 'Lake Eola Observatory', '$', directors=False))
    print('Paris', career(page, 'FPL · France', 'Paris Muses', 'Palais des Deux Rives', '€', directors=True))
    director_meeting(page)
    assert not errors, errors
    browser.close()
print('Ticket prices, home receipts, board reviews and a director meeting ran outside the BSBL and survived reloads.')
