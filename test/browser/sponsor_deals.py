"""A company asks for a place for its logo. Signing puts the logo there at once: on the shirt, on the floor, in the 3D hall and
at the start of every replay. Each home game pays once, and it all survives a cold reload. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/sponsor_deals.py"""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
SHOTS = os.getenv('SPONSOR_SCREENSHOTS')
SAVED = """() => new Promise((done, fail) => { const open = indexedDB.open('hardwood-dynasty-careers'); open.onerror = () => fail(open.error);
  open.onsuccess = () => { const db = open.result, name = db.objectStoreNames[0], all = db.transaction(name).objectStore(name).getAll();
    all.onsuccess = () => { const raw = all.result.map(row => typeof row === 'string' ? row : row?.raw ?? row?.value ?? JSON.stringify(row)).find(text => text.includes('"partners"')); done(raw ?? null); db.close(); }; }; })"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # The same career every time, so the same companies call: a shirt, both sides of centre court and the replays.
    page.add_init_script('crypto.getRandomValues = values => values.fill(1)')
    page.goto(URL)
    button = lambda name, within=page: within.get_by_role('button', name=name, exact=True)
    menu = page.get_by_role('navigation', name='Main navigation')
    office = page.get_by_role('region', name='Arena operations')
    sponsors = page.get_by_role('region', name='Sponsors')
    pounds = lambda text: int(re.search(r'£([\d,]+)', text)[1].replace(',', ''))
    shot = lambda name, what=page: SHOTS and what.screenshot(path=f'{SHOTS}/{name}.png')

    def open_sponsors():
        if not button('Arena Management', menu).is_visible():
            button('Club', menu).click()
        button('Arena Management', menu).click()
        button('Sponsors', office).click()
        expect(sponsors).to_be_visible()

    def reload_career():
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
        page.reload()
        button('Continue').click()

    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        button(name).click()

    # The inbox passes on every request in the companies' own words.
    button('Inbox', menu).click()
    expect(page.get_by_text('3 companies want to sponsor the club').first).to_be_visible()
    open_sponsors()
    offers = {card.get_attribute('data-spot'): card for card in sponsors.locator('article').all()}
    assert sorted(offers) == ['centre', 'front', 'replays'], offers
    names = {spot: card.get_attribute('aria-label') for spot, card in offers.items()}
    card = lambda spot: sponsors.locator(f'article[data-spot={spot}]')
    expect(card('replays')).to_contain_text(f"{names['replays']} wants its logo on every replay.")
    shot('offers', office)

    # One company can be asked for more; its reply depends on game-calendar progress.
    balance = lambda: page.locator(".venue-office header dl").inner_text()
    awaiting_fund = pounds(balance())
    button('Ask for more', card('front')).click()
    said = sponsors.get_by_role('status')
    expect(said).to_contain_text('Counteroffer sent')
    expect(card('front')).to_have_count(0)
    correspondence=sponsors.get_by_role('region',name='Sponsor correspondence')
    expect(correspondence).to_contain_text('Awaiting reply')
    assert pounds(balance()) == awaiting_fund
    reload_career()
    open_sponsors()
    expect(correspondence).to_contain_text('Awaiting reply')
    expect(card('front')).to_have_count(0)
    assert pounds(balance()) == awaiting_fund
    button('Dashboard', menu).click()
    button('Quick Sim My Next Game').click()
    open_sponsors()
    expect(correspondence).to_contain_text(re.compile('Sponsor (improved|held to)'))
    expect(card('front')).to_be_visible()
    expect(button('Ask for more', card('front'))).to_be_disabled()

    # Signing pays the fee once, into the arena fund, and moves the deal into the list.
    balance = lambda: page.locator(".venue-office header dl").inner_text()
    before = pounds(balance())
    fees = 0
    nightly = 0
    for spot in ('front', 'centre', 'replays'):
        terms = card(spot).locator('dd').all_inner_texts()
        fees += pounds(terms[0]); nightly += pounds(terms[1])
        button('Sign', card(spot)).click()
        expect(card(spot)).to_have_count(0)
    assert pounds(balance()) == before + fees, (balance(), before, fees)
    expect(sponsors.locator('tbody tr')).to_have_count(3)
    expect(sponsors).to_contain_text(f'Together they pay £{nightly:,} into the arena fund for each home game.')
    shot('signed', office)

    # A cold reload keeps the money, the deals and the answers. Nothing can be signed twice.
    reload_career()
    open_sponsors()
    assert pounds(balance()) == before + fees
    expect(sponsors.locator('tbody tr')).to_have_count(3)
    expect(sponsors.locator('article')).to_have_count(0)

    # Binding printed sponsorship terms cannot be ended or instantly replaced.
    expect(sponsors.get_by_role('button',name=re.compile('End the deal|End early|to end it'))).to_have_count(0)
    expect(sponsors.get_by_text('Fixed term',exact=True)).to_have_count(3)
    expect(sponsors).to_contain_text('No early replacement')
    assert pounds(balance()) == before + fees

    # Play a home game. The floor carries the company on both sides of centre court, and the shirt has the other.
    button('Dashboard', menu).click()
    for _ in range(8):
        home = page.locator('.gm-fixture-club').filter(has=page.get_by_text('Home', exact=True))
        if 'Bristol' in home.locator('.club-wordmark').text_content():
            break
        button('Quick Sim My Next Game').click()
        button('Dashboard', menu).click()
    else:
        raise AssertionError('Managed home game missing')
    open_sponsors()
    fund_before = pounds(balance())
    button('Dashboard', menu).click()
    button('Coach Live').click()
    floor = page.locator('.court-stage [data-partner]')
    page.wait_for_function('document.querySelectorAll(".court-stage [data-partner]").length >= 4')
    on_floor = [mark.get_attribute('data-partner') for mark in floor.all()]
    assert on_floor.count(names['centre']) == 2, (names, on_floor)
    assert names['front'] not in on_floor and names['replays'] not in on_floor, on_floor
    page.locator('.match-view').get_by_role('button', name='3D match').click()
    expect(page.locator('.court-panel .court-stage')).to_have_attribute('data-dimension', '3d', timeout=60000)
    page.wait_for_timeout(1500)
    shot('hall', page.locator('.court-panel .court-stage'))
    page.locator('.court-panel .court-stage').get_by_role('button', name='2D court').click()

    # An instant replay opens with the company that bought the replays. The play waits for it, then starts by itself.
    button('Play Next Minute').click()
    page.wait_for_function('document.querySelector(".court-replay-open")?.disabled === false', timeout=60000)
    page.locator('.court-replay-open').first.click()
    replay = page.get_by_role('dialog', name='Match replay')
    opening = replay.get_by_role('button', name=f"This replay is brought to you by {names['replays']}. Start the replay")
    expect(opening).to_be_visible()
    if SHOTS: page.wait_for_timeout(500)
    shot('replay')
    ball = "() => document.querySelector('dialog [data-ball]')?.getAnimations()[0]?.currentTime ?? 0"
    assert page.evaluate(ball) < 60, 'the play waits behind the card'
    expect(opening).to_have_count(0, timeout=6000)
    expect(replay.locator('.replay-partner-line img')).to_have_attribute('alt', names['replays'])
    shot('replay-running')
    button('Back to match', replay).click()
    # Opened again, a press goes straight to the play.
    page.locator('.court-replay-open').first.click()
    opening.click()
    expect(opening).to_have_count(0)
    button('Back to match', replay).click()

    # With reduced motion the card is left out, and the company is still named.
    page.emulate_media(reduced_motion='reduce')
    page.locator('.court-replay-open').first.click()
    expect(replay.locator('.replay-partner-line img')).to_have_attribute('alt', names['replays'])
    expect(opening).to_have_count(0)
    button('Back to match', replay).click()

    # Play on to the end. The night pays exactly once, and says so.
    results = button('View Results')
    onward = page.get_by_role('button', name=re.compile('^(Finish this minute|Play Next Minute|Advance to next period)$'))
    for _ in range(70):
        if results.count():
            break
        onward.click()
    results.click()
    open_sponsors()
    receipt = page.get_by_label('Last arena night')
    paid = re.search(r'£([\d,]+) from sponsors', receipt.inner_text())
    operations = int(re.search(r'£([\d,]+) facility income', receipt.inner_text())[1].replace(',', ''))
    paid = int(paid[1].replace(',', ''))
    assert paid >= nightly, (paid, nightly)
    settled = pounds(balance())
    assert settled == fund_before + paid + operations, (settled, fund_before, paid, operations)
    reload_career()
    open_sponsors()
    assert pounds(balance()) == settled
    button('Dashboard', menu).click()

    assert not errors, errors
    browser.close()
