"""Exercise the international market, a live bid export, and loan returns in a real Bristol career."""
import json
import os
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173/')
OPTIONS = dict(viewport={'width': 1536, 'height': 1024}, reduced_motion='reduce', accept_downloads=True)
SCREENSHOTS = os.getenv('SCREENSHOT_DIR')
CAREER = 'Bristol transfer desk'


def button(scope, name):
    return scope.get_by_role('button', name=name, exact=True)


def click(scope, name):
    button(scope, name).click()


def saved(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
    expect(page.locator('.save-status[role=alert]')).to_have_count(0)


def reload(page):
    saved(page)
    page.reload()
    button(page, 'Continue').click(timeout=45000)
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()


def capture(page, name, area=None):
    if SCREENSHOTS:
        page.evaluate('document.fonts.ready')
        default = page.viewport_size
        if area and default['width'] >= 1024:
            height = int(area.bounding_box()['height']) + 340
            if height > default['height']:
                page.set_viewport_size({**default, 'height': height})
        if area:
            area.evaluate("el => el.scrollIntoView({block:'center',behavior:'instant'})")
        (area or page).screenshot(path=Path(SCREENSHOTS) / (name + '.png'), animations='disabled')
        if page.viewport_size != default:
            page.set_viewport_size(default)


def fits(page, name):
    market = page.locator('.market-page')
    for width in [1280, 1024, 981, 820, 375, 320]:
        page.set_viewport_size({'width': width, 'height': 812})
        assert market.evaluate('el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth'), (width, name)
        if width == 375:
            capture(page, name + '-mobile', market)
    page.set_viewport_size(OPTIONS['viewport'])


def sim(page):
    click(page, 'Dashboard')
    click(page, 'Quick Sim My Next Game')
    saved(page)


def export(page, destination, name):
    saved(page)
    click(page, 'Main menu')
    click(page, 'Load Game')
    with page.expect_download() as download:
        click(page, 'Export ' + name)
    download.value.save_as(destination)
    return json.loads(Path(destination).read_text())


def recruit(page):
    click(page, 'New GM Career'); click(page, 'Confirm manager profile')
    click(page, 'View club offer: Bristol Breakers')
    page.get_by_label('Career name').fill(CAREER)
    click(page, 'Accept job')
    click(page, 'Transfer market')
    market = page.locator('.market-page')
    expect(market.locator('select').first.locator('option')).to_have_count(18)
    expect(market.locator('.ts-list-head')).to_contain_text('3446')
    capture(page, 'world')
    fits(page, 'world')
    search = market.get_by_label('Search players and clubs')
    search.fill('missing club 404')
    expect(market).to_contain_text('No targets')
    click(market, 'Clear filters')
    click(market, 'Shortlist Aaron Lethbridge')
    market.get_by_label('League', exact=True).select_option('JPL')
    market.get_by_label('Position', exact=True).select_option('PG')
    market.get_by_label('Within budget').check()
    search.fill('Kariya')
    click(market, 'Shortlist Abe Daichi')
    click(market, 'Shortlist')
    expect(market).to_contain_text('2/8 saved')
    click(market, 'Request spacing report for Aaron Lethbridge')
    expect(market).to_contain_text('Report due')
    fits(page, 'scout')
    reload(page)
    click(page, 'Transfer market')
    click(market, 'Shortlist')
    expect(market).to_contain_text('Report due')
    sim(page)
    click(page, 'Transfer market')
    click(market, 'Shortlist')
    expect(market).to_contain_text('Refresh report')
    capture(page, 'report', market)
    print('A saved two-player shortlist received its scout report after game one.', flush=True)

    page.locator('button.gm-phone-quick').filter(has_text='Email').click()
    page.locator('.gm-mail-list button').filter(has_text='Transfer bid for').first.click()
    mail = page.locator('.gm-mail-message')
    approached = mail.locator('h3').inner_text().removeprefix('Transfer bid for ')
    capture(page, 'phone', page.locator('.gm-phone-dialog'))
    click(mail, 'Compare offers')
    expect(market.locator('.market-sell h3.club-identity-title')).to_have_text(approached)
    expect(market.locator('.market-bid')).to_have_count(2)
    expect(market.locator('.market-origin').filter(has_text='Club approach')).to_have_count(2)
    fits(page, 'inbox')
    # Make the demonstration useful even if the first unsolicited approach was for a different player.
    for name in ['Kai Mercer', 'Dante Vale', 'Mason Reid', 'Owen Stroud']:
        click(market, 'Manage offers for ' + name)
        invite = button(market, 'Invite transfer offers')
        if invite.count() and invite.is_enabled():
            invite.click()
            if market.locator('.market-bid').count() > 1:
                break
    expect(market).to_contain_text('Player’s choice')
    capture(page, 'sale', market.locator('.market-sell'))
    click(market, 'Recruit players')
    # Each new save can draw different rivals. Find a contested player using public terms alone.
    for name in ['Aaron Lethbridge', 'Aaron Nolan', 'Abe Makoto', 'Abe Kenta', 'Abe Haruto', 'Abe Hayato', 'Abe Yuto', 'Abe Daichi']:
        search.fill(name)
        fee = market.get_by_label('Transfer fee (£)')
        asking = fee.input_value()
        fee.fill('999999')
        expect(button(market, 'Send offer')).to_be_disabled()
        fee.fill('1000')
        click(market, 'Send offer')
        expect(market.locator('.ts-bids')).to_contain_text('Declined')
        fee.fill(asking)
        market.get_by_label('Promised minutes').select_option('8')
        click(market, 'Update offer')
        if button(market, 'Use counteroffer').count():
            click(market, 'Use counteroffer')
            click(market, 'Update offer')
        if button(market, 'Improve on rival').count():
            break
        click(market, 'Withdraw offer')
    else:
        raise AssertionError('No affordable competing bid appeared')
    rival = market.locator('.ts-challenge').inner_text()
    expect(market).to_contain_text('Outbid')
    capture(page, 'bids')
    capture(page, 'terms', market)
    fits(page, 'terms')
    click(market, 'Withdraw offer')
    expect(market).to_contain_text('Active rival bids')
    click(market, 'Revisit ' + name)
    click(market, 'Send offer')
    expect(market.locator('.ts-challenge')).to_have_text(rival, use_inner_text=True)
    print('Phone opened', approached, 'and a rival still leads for', name, 'after withdrawal and re-entry.', flush=True)
    return name, rival


def win_bidding(page, path):
    player, rival = recruit(page)
    pending = export(page, path, CAREER)
    book = pending['careerHistory']['transferMarket']
    assert book['offer']['status'] == 'outbid' and len(book['bids']) >= 2 and not book['moves']
    reload(page)
    click(page, 'Inbox')
    decisions = page.get_by_label('Transfer decisions')
    expect(decisions.get_by_role('button')).to_have_count(len({b['playerId'] for b in book['bids']}) + 1)
    expect(decisions).to_contain_text('Rival bid leads')
    capture(page, 'decisions', decisions)
    decisions.get_by_role('button').filter(has_text='Compare offers').first.click()
    expect(page.locator('.market-bid').first).to_be_visible()
    page.locator('button.gm-phone-quick').filter(has_text='Email').click()
    page.locator('.gm-mail-list button').filter(has_text='Rival bid leads').click()
    mail = page.locator('.gm-mail-message')
    expect(mail).to_contain_text(book['offer']['rival']['clubName'])
    expect(mail).to_contain_text(player)
    capture(page, 'agent', page.locator('.gm-phone-dialog'))
    click(mail, 'Review negotiation')
    market = page.locator('.market-page')
    expect(market.locator('.ts-challenge')).to_have_text(rival, use_inner_text=True)
    click(market, 'Improve on rival')
    click(market, 'Update offer')
    expect(market).to_contain_text('Agreed in principle')
    expect(button(market, 'Confirm transfer')).to_be_disabled()
    click(market, 'Request medical')
    expect(market).to_contain_text('Medical passed')
    reload(page)
    click(page, 'Transfer market')
    expect(market).to_contain_text('Medical passed')
    capture(page, 'cleared', market)
    click(market, 'Confirm transfer')
    expect(market.locator('.market-log')).to_contain_text(player)
    reload(page)
    click(page, 'Roster')
    expect(button(page, player)).to_be_visible()
    print('Revised terms, medical clearance, signing and cold roster reload passed for', player, flush=True)


def loans(page, path, destination):
    click(page, 'Load Game')
    page.get_by_label('Import a save file').set_input_files(path)
    page.get_by_label('Career name').fill('Bristol loans')
    click(page, 'Import and continue')
    # The import is saved once the career opens. Reloading before that would only test an abandoned import.
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible(timeout=45000)
    reload(page)
    click(page, 'Transfer market')
    market = page.locator('.market-page')
    expect(market).to_contain_text('Outbid')
    click(market, 'Withdraw offer')
    click(market, 'Your players')
    for name in ['Jamie Vale', 'Archie Voss', 'Kian Porter', 'Ellis Ford', 'Kai Mercer']:
        click(market, 'Manage offers for ' + name)
        invite = button(market, 'Invite loan offers')
        if invite.count() and invite.is_enabled():
            invite.click()
            if button(market, 'Accept loan').count():
                break
    else:
        raise AssertionError('No loan offer')
    fits(page, 'loan')
    offers = market.get_by_role('article', name=re.compile('Loan bid from'))
    outside = offers.filter(has_not_text='BSBL')
    international = outside.count() > 0
    offer = outside.first if international else offers.first
    borrower = offer.locator('h4').text_content()
    original_fee = offer.locator('.market-amount b').text_content()
    promised = int(offer.locator('.market-amount small').text_content().split()[0])
    if promised < 28:
        offer.get_by_role('button', name=re.compile('^Ask ')).click()
        fee = offer.get_by_label('Counter fee')
        fee.fill(fee.get_attribute('min'))
        expect(button(offer, 'Send counteroffer')).to_be_disabled()
        promised += 1
        offer.get_by_label('Requested minutes').select_option(str(promised))
        expect(offer.locator('.market-revision span')).to_have_text('Same fee · +1 min/game')
        fits(page, 'counter')
        capture(page, 'counter', offer)
        click(offer, 'Send counteroffer')
        expect(offer).to_contain_text('Opening offer')
        expect(offer.locator('h4')).to_have_text(borrower)
        expect(offer.locator('.market-amount b')).to_have_text(original_fee)
        expect(offer.locator('.market-amount small')).to_have_text(str(promised) + ' min/game')
    click(offer, 'Accept loan')
    click(offer, 'Cancel')
    click(offer, 'Accept loan')
    click(offer, 'Confirm loan')
    expect(market.locator('.market-log')).to_contain_text('Returns at season end to Bristol Breakers')
    expect(market.locator('.market-log article')).to_contain_text(str(promised) + ' min/game')
    click(page, 'Contracts')
    expect(page.get_by_label('Returning loans')).to_contain_text(name)
    click(page, 'Transfer market')
    click(market, 'Recruit players')
    market.get_by_label('Deal type').select_option('loan')
    for newcomer in ['Abe Daichi', 'Abe Haruto', 'Abe Kenta', 'Abe Makoto']:
        market.get_by_label('Search players and clubs').fill(newcomer)
        send = button(market, 'Send offer')
        if send.count() and send.is_enabled():
            send.click()
            break
    else:
        raise AssertionError('No incoming loan target')
    click(market, 'Request medical')
    click(market, 'Confirm loan')
    expect(market.locator('.market-log article')).to_have_count(2)
    reload(page)
    click(page, 'Contracts')
    row = page.locator('.contract-row').filter(has_text=newcomer)
    expect(row).to_contain_text('Borrowed from')
    expect(row.get_by_role('button', name='Release', exact=True)).to_have_count(0)
    sim(page)
    click(page, 'Transfer market')
    click(market, 'Loans & deals')
    outgoing = market.locator('.market-log article').filter(has_text=name)
    expect(outgoing).to_contain_text(borrower)
    expect(outgoing).to_contain_text(original_fee)
    expect(outgoing).to_contain_text(str(promised) + ' min/game')
    if international:
        expect(market).to_contain_text('Host training')
    fits(page, 'deals')
    capture(page, 'loans', market)
    print('Imported live bids. Out on loan:', name, 'In on loan:', newcomer, flush=True)
    # A new buyer opens talks on their own initiative. Check the official
    # signing and supporter reaction independently of the private inbox.
    sim(page)
    sim(page)
    click(page, 'Transfer market')
    click(market, 'Recruit players')
    race = market.get_by_label('Active rival bids')
    expect(race).to_contain_text('Approach')
    expect(race.get_by_role('article')).to_have_count(2)
    capture(page, 'race', market)
    click(race, 'Show all bids')
    expect(race.get_by_role('article')).to_have_count(6)
    capture(page, 'races', race)
    fits(page, 'races')
    candidate = race.get_by_role('article').last
    name_in_play = candidate.locator('h4').text_content()
    click(candidate, 'Shortlist rival target ' + name_in_play)
    saved(page)
    click(candidate, 'Approach ' + name_in_play)
    expect(market.locator('.ts-profile h3')).to_have_text(name_in_play)
    expect(button(market, 'Remove from shortlist ' + name_in_play)).to_be_visible()
    expect(button(market, 'Improve on rival')).to_be_visible()
    page.locator('button.gm-phone-quick').filter(has_text='Email').click()
    phone = page.get_by_role('dialog', name='GM phone')
    click(phone, 'News')
    click(phone, 'World news')
    confirmed = phone.get_by_label('Confirmed transfers')
    expect(confirmed).to_contain_text(newcomer)
    expect(confirmed).to_contain_text(name)
    assert 'min/game' not in confirmed.inner_text()
    capture(page, 'news', phone)
    click(phone, 'Fan feed')
    click(phone, 'Roster')
    expect(phone).to_contain_text('Loan in · ' + newcomer)
    expect(phone).to_contain_text('Loan out · ' + name)
    page.keyboard.press('Escape')
    click(page, 'Dashboard')
    page.get_by_text('Simulation shortcuts', exact=True).click()
    # A full slate can keep the renderer busy until after the click returns.
    button(page, 'Finish Regular Season').click(timeout=120000)
    expect(button(page, 'Open Playoffs')).to_be_visible(timeout=120000)
    click(page, 'Transfer market')
    expect(market).to_contain_text('Window closed')
    click(market, 'Loans & deals')
    expect(market).to_contain_text('Rival signing')
    click(market, 'Loans only')
    expect(market.locator('.market-log article')).to_have_count(2)
    if international:
        expect(market).to_contain_text('development points earned for return')
    capture(page, 'close', market)
    click(market, 'Other clubs')
    expect(market).not_to_contain_text('min/game')
    controls = market.locator('.market-archive')
    controls.get_by_label('Deal league').select_option('JPL')
    deals = market.locator('.market-log article')
    assert deals.count() >= 1
    assert all('JPL' in row for row in deals.all_inner_texts())
    capture(page, 'japan', market)
    click(controls, 'Clear filters')
    expect(controls.get_by_label('Deal league')).to_have_value('')
    click(market, 'All deals')
    click(page, 'Playoffs')
    for stage in ['Quarter-Finals', 'Semi-Finals', 'Final']:
        click(page, 'Simulate ' + stage)
    click(page, 'Summary')
    page.once('dialog', lambda dialog: dialog.accept())
    click(page, 'Start Season 2')
    expect(page.get_by_role('region', name='Club calendar')).to_contain_text('Season 2', timeout=30000)
    reload(page)
    click(page, 'Roster')
    expect(button(page, name)).to_be_visible()
    expect(button(page, newcomer)).to_have_count(0)
    click(page, 'Transfer market')
    click(market, 'Loans & deals')
    expect(market).to_contain_text('Returned to Bristol Breakers')
    click(market, 'Loans only')
    expect(market).to_contain_text('development points on return')
    capture(page, 'return', market)
    after = export(page, destination, 'Bristol loans')
    history = after['careerHistory']
    book = history['transferMarket']
    assert book['season'] == 2 and len(book['moves']) >= 3
    race = json.loads(path.read_text())['careerHistory']['transferMarket']['offer']
    assert [(m['playerId'], m['to']) for m in book['moves'] if m['playerId'] == race['playerId']] == [
        (race['playerId'], race['rival']['clubId'])]
    assert sum('bristol-breakers' in [m['from'], m['to']] for m in book['moves']) == 2
    assert book['bids'] == [] and book['races'] == [] and not book.get('offer')
    assert not after['selectedTeamState'].get('loanedOut')
    for move in book['moves']:
        if move['kind'] == 'loan':
            roster = after['selectedTeamState']['roster'] if move['from'] == 'bristol-breakers' else history['rivalRosters'][move['from']]
            returned = [p for p in roster if p['id'] == move['playerId']]
            assert len(returned) == 1 and not returned[0].get('loan')
            if international and move['from'] == 'bristol-breakers':
                assert move['loanReport']['sessions'] == 19
                assert move['loanReport']['games'] == 0
    print('Bristol finished the season. The standing rival bid settled and both loans returned once.', flush=True)
    # Seven more games give the first set of season-two bids time to settle.
    # Return to the imported slot and exercise the cross-season register.
    reload(page)
    for _ in range(7):
        sim(page)
    reload(page)
    click(page, 'Transfer market')
    click(market, 'Loans & deals')
    seasons = controls.get_by_label('Deal season')
    seasons.select_option('2')
    current = deals.all_inner_texts()
    assert current and all('SEASON 2' in row.upper() for row in current)
    click(market, 'My club')
    expect(market).to_contain_text('No deals match this filter.')
    seasons.select_option('1')
    expect(deals).to_have_count(2)
    assert all('SEASON 1' in row.upper() for row in deals.all_inner_texts())
    capture(page, 'history', market)
    click(controls, 'Clear filters')
    expect(deals).to_have_count(len(current) + len(book['moves']))
    print('Both seasons survived a cold reload and the club and season filters agreed with the export.', flush=True)


with sync_playwright() as runner, TemporaryDirectory() as temp:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    errors = []
    transfer_file = Path(os.environ.get('TRANSFER_EXPORT', Path(temp) / 'market.json'))
    for stage in ['buy', 'loan']:
        page = browser.new_page(**OPTIONS)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_default_timeout(12000)
        try:
            page.goto(URL)
            if stage == 'buy':
                win_bidding(page, transfer_file)
            else:
                loans(page, transfer_file, Path(temp) / 'returns.json')
            assert not errors, errors
        except Exception:
            print(errors, page.locator('body').inner_text()[-1200:])
            capture(page, 'failure')
            raise
        finally:
            page.close()
    browser.close()
