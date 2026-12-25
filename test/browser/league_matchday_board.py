"""Price and play a home gate outside the BSBL, and read the board's review, through the real UI and a reload."""
import os
import re
from datetime import date
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8790')
EPOCH = date(1970, 1, 1).toordinal()
READ = """() => new Promise((resolve, reject) => {
 const open = indexedDB.open('hardwood-dynasty-careers');
 open.onerror = () => reject(open.error);
 open.onsuccess = () => {
   const db = open.result, tx = db.transaction(['careers', 'selection']);
   tx.onerror = () => reject(tx.error);
   const current = tx.objectStore('selection').get('current');
   current.onsuccess = () => {
     const row = tx.objectStore('careers').get(current.result);
     tx.oncomplete = () => { db.close(); resolve(row.result?.latest); };
   };
 };
}).then(async raw => {
 if (!raw) throw Error('No selected career snapshot');
 const prefix = 'hardwood-gzip-v1:';
 if (!raw.startsWith(prefix)) return JSON.parse(raw);
 const bytes = Uint8Array.from(atob(raw.slice(prefix.length)), c => c.charCodeAt(0));
 const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return JSON.parse(await new Response(stream).text());
})"""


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


def game_day(page):
    """The next game's date on the Club calendar, as a day number."""
    iso = page.get_by_role('region', name='Club calendar').locator('time').first.get_attribute('datetime')
    return date.fromisoformat(iso).toordinal() - EPOCH


def career(page, league, club, arena, money, directors):
    page.goto(URL)
    page.evaluate('indexedDB.deleteDatabase("hardwood-dynasty-careers")')
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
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
        played = game_day(page)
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
    # The receipts are folded away until the GM asks for them.
    receipts = matchday.get_by_text('Recent matchday receipts', exact=True)
    receipts.click()
    receipt = matchday.get_by_role('list', name='Matchday receipts').get_by_role('listitem')
    expect(receipt).to_contain_text(opponent)
    expect(receipt).to_contain_text(premium + ' each')
    seen = receipt.inner_text()
    expect(board).to_contain_text(re.compile(r'Regular-season wins: \d+ / \d+, after [1-9]\d* of \d+ games'))
    reload(page)
    finance.click()
    expect(matchday).to_contain_text('1 home game recorded')
    receipts.click()
    assert receipt.inner_text() == seen
    expect(board).to_contain_text(re.compile(r'after [1-9]\d* of \d+ games'))
    return seen, played


# The standard and premium ticket are the same two prices in every league, shown in the league's own currency.
PRICES = {'$': ('$22.50', '$32.50'), '€': ('€20.70', '€29.90'), 'A$': ('A$35.10', 'A$50.70')}


def director_meetings(page, club_id, played):
    """Book, attend, skip and reload board-director meetings on a prep-slot calendar. `played` is the last game's date."""
    finance = button(page, 'Board & Finance')
    dashboard = button(page, 'Dashboard')
    dock = page.locator('.gm-continue')
    panel = page.get_by_role('region', name='Board directors', exact=True)
    scheduled = panel.get_by_label('Scheduled board meeting')

    def book(role, played):
        """Book the first open slot and check its date falls after the last game and before the next."""
        dashboard.click()
        tip_off = game_day(page)
        finance.click()
        offers = panel.get_by_role('button', name=re.compile(f'^Book {role} director'))
        expect(offers.first).to_be_visible()
        labels = [offer.inner_text() for offer in offers.all()]
        # A prep-slot league has no Tuesday or Thursday: every offer names its slot and its date.
        assert all(re.fullmatch(f'Book {role} director · Prep slot [24] · \\w{{3}} \\d+ \\w+', label) for label in labels), labels
        slot = re.search(r'Prep slot (\d)', labels[0]).group(1)
        offers.first.click()
        expect(scheduled).to_contain_text('Meeting confirmed.')
        expect(scheduled.get_by_role('heading')).to_contain_text('Prep slot ' + slot)
        wait_save(page)
        pending = page.evaluate(READ)['careerHistory']['boardDirectors'][club_id]['pending']
        assert pending['day'] == int(slot) - 1, pending
        # The stored date is a real day before the game, and the heading and the offer both show that day.
        assert played < pending['date'] < tip_off, (played, pending, tip_off)
        booked = date.fromordinal(pending['date'] + EPOCH)
        expect(scheduled.get_by_role('heading')).to_contain_text(f'{booked.day} {booked:%b}')
        assert f'{booked.day} {booked:%b}' in labels[0], (labels[0], booked)
        name = panel.get_by_role('article', name=role.capitalize() + ' director').locator('strong').inner_text()
        expect(page.get_by_role('region', name='Club calendar')).to_contain_text('Board: ' + name)
        return pending

    def reach(pending):
        """Continue to the meeting's slot. Continue then opens the meeting and never advances past it."""
        dashboard.click()
        for _ in range(pending['day'] - page.evaluate(READ)['managerRoutine']['day']):
            expect(dock).to_have_text(re.compile('Advance Prep Slot'))
            dock.click()
            wait_save(page)
        expect(dock).to_have_text(re.compile('Go to board meeting'))
        expect(page.locator('#gm-continue-detail')).to_contain_text('Meeting due now')
        button(page, 'Roster').click()
        expect(dock).to_have_text(re.compile('Go to board meeting'))
        dock.click()
        expect(scheduled).to_contain_text('Meeting due now.')
        expect(scheduled).to_be_in_viewport()
        # On the meeting's own page the decision belongs to its buttons, and Space lands on the first one.
        expect(dock).to_have_count(0)
        page.evaluate('document.activeElement.blur()')
        page.keyboard.press('Space')
        expect(page.get_by_label('Bring evidence on')).to_be_focused()
        assert page.evaluate(READ)['careerHistory']['boardDirectors'][club_id]['pending'] == pending

    attended = book('finance', played)
    reload(page)
    reach(attended)
    page.get_by_label('Bring evidence on').select_option('Payroll')
    button(page, 'Attend meeting').click()
    expect(panel.get_by_role('status')).to_contain_text('Attended.')
    expect(dock).to_have_text(re.compile('Advance Prep Slot'))
    reload(page)
    finance.click()
    expect(panel).to_contain_text('Attended')

    # A fresh game week, so the second director's slots are open again.
    dashboard.click()
    played = game_day(page)
    button(page, 'Quick Sim My Next Game').click()
    wait_save(page)
    skipped = book('development', played)
    reach(skipped)
    before = page.evaluate(READ)['managerRoutine']['day']
    button(page, 'Skip meeting').click()
    expect(panel.get_by_role('status')).to_contain_text('Missed.')
    expect(panel.get_by_role('status')).to_contain_text('Trust -5')
    wait_save(page)
    saved = page.evaluate(READ)
    office = saved['careerHistory']['boardDirectors'][club_id]
    assert saved['managerRoutine']['day'] == before + 1, (saved['managerRoutine']['day'], before)
    assert 'pending' not in office and [row['status'] for row in office['recent']] == ['Attended', 'Missed'], office
    assert office['trust']['development'] == 45, office['trust']
    assert office['recent'][-1]['date'] == skipped['date']
    reload(page)
    finance.click()
    expect(panel.get_by_role('status')).to_contain_text('Missed.')
    expect(panel.get_by_role('article', name='Development director')).to_contain_text('Already met this season')
    assert page.evaluate(READ)['careerHistory']['boardDirectors'][club_id] == office


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # NABL keeps its Governor briefing as the board meeting; other leagues meet their directors.
    print('Orlando', career(page, 'NABL · US & Canada', 'Orlando Comets', 'Lake Eola Observatory', '$', directors=False)[0])
    receipt, played = career(page, 'FPL · France', 'Paris Muses', 'Palais des Deux Rives', '€', directors=True)
    print('Paris', receipt)
    director_meetings(page, 'fpl-01', played)
    # Oceania plays twice a week, so its slots share two or three clear days between games.
    receipt, played = career(page, 'OPS · Australia & New Zealand', 'Sydney Fanfare', 'Bennelong Brass Hall', 'A$', directors=True)
    print('Sydney', receipt)
    director_meetings(page, 'ops-01', played)
    assert not errors, errors
    browser.close()
print('Ticket prices, home receipts and board reviews ran outside the BSBL; director meetings were dated, opened by Continue, '
      'attended, skipped once and survived reloads.')
