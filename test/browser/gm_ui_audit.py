"""Smoke the GM audit fixes in fresh Bristol and Orlando careers."""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4182')
# Actions wider than 25rem on the open page, folded sections included. A lone action in a wide panel stops at 24rem.
# A ticket-price card keeps its full-width button: the card, not the page, sets its width.
WIDE = """() => {
  document.querySelectorAll('.gm-career-view details:not([open])').forEach(d => { d.open = true; });
  const limit = 25 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  return [...document.querySelectorAll('.gm-career-view :is(.primary-action, .secondary-action, .gm-inbox-open, .tactical-control > .option-button)')]
    .filter(b => !b.closest('.gm-price-option'))
    .map(b => [b.innerText.trim().replace(/\\s+/g, ' ').slice(0, 40), Math.round(b.getBoundingClientRect().width)])
    .filter(([, width]) => width > limit);
}"""
# A label wider than its button is cut off or runs over the next control.
CLIPPED = """() => [...document.querySelectorAll('.gm-career-view button')]
  .filter(b => b.getClientRects().length && b.scrollWidth > b.clientWidth + 1)
  .map(b => [b.innerText.trim().replace(/\\s+/g, ' ').slice(0, 40), b.clientWidth, b.scrollWidth])"""
# How many rows each match instruction's choices take. At desktop width, one.
CHOICE_ROWS = """() => [...document.querySelectorAll('.tactical-control > .option-row')].map(row =>
  new Set([...row.children].map(choice => Math.round(choice.getBoundingClientRect().top))).size)"""
# Left edges of the two leads and of the labels in the grids under them. The advisers come first.
STAFF_COLUMNS = """() => ['.staff-leads > label', '.staff-practice-grid > label'].map(selector =>
  [...document.querySelectorAll(selector)].map(label => Math.round(label.getBoundingClientRect().left)))"""
# How far apart, top to bottom, the controls of a month toolbar sit. They share one row.
TOOLBAR = """() => [...document.querySelectorAll('.full-month-toolbar')].map(bar => {
  const mids = [...bar.children].map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; });
  return Math.round(Math.max(...mids) - Math.min(...mids));
})"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                args=['--no-sandbox', '--disable-dev-shm-usage'])
    for club, width in [('Bristol Breakers', 1280), ('Orlando Comets', 1440)]:
        page = browser.new_page(viewport={'width': width, 'height': 840}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        button = lambda name: page.get_by_role('button', name=name, exact=True)
        nav = lambda name: page.get_by_role('navigation', name='Main navigation').get_by_role('button', name=name, exact=True)
        if club == 'Bristol Breakers':
            button('Load Game').click()
            expect(page.get_by_text('No named careers saved in this browser yet.')).to_be_visible()
            button('Start a GM career').click()
        else:
            button('New GM Career').click(); button('Confirm manager profile').click()
            page.get_by_role('button', name=re.compile('NABL')).first.click()
        offer_button = button(f'View club offer: {club}')
        card = page.get_by_role('article').filter(has=offer_button)
        quoted = card.locator('dt').filter(has_text='Room for new wages').locator('..').locator('dd').inner_text()
        offer_button.click()
        offer = page.get_by_role('region', name='Opening budget')
        expect(offer.locator('dt').filter(has_text='Room for new wages').locator('..').locator('dd')).to_have_text(quoted)
        button('Accept job').click()
        expect(page.locator('.gm-club-header')).to_be_visible()
        pages = [label for label in page.locator('button.nav-item:not([disabled])').evaluate_all('els => els.map(el => el.getAttribute("aria-label"))')
                 if label not in (None, 'Settings', 'Main menu')]
        assert len(pages) > 15, pages
        for label in pages:
            nav(label).click()
            assert page.evaluate(WIDE) == [], (club, label, page.evaluate(WIDE))
            assert page.evaluate(CLIPPED) == [], (club, label, page.evaluate(CLIPPED))
            if label == 'Tactics':
                assert set(page.evaluate(CHOICE_ROWS)) == {1}, (club, page.evaluate(CHOICE_ROWS))
            if label == 'Staff':
                leads, advisers = page.evaluate(STAFF_COLUMNS)
                assert len(leads) == 2 and leads[0] < leads[1] and advisers[:2] == leads, (club, leads, advisers)
            if label == 'Schedule':
                button('Month view').click()
            if label in ('Schedule', 'Training'):
                rows = page.evaluate(TOOLBAR)
                assert rows and max(rows) <= 12, (club, label, rows)
            if label == 'Schedule':
                button('Close calendar').click()
        nav('Summary').click()
        expect(page.get_by_role('heading', name='Season recap pending')).to_be_visible()
        assert 'final season verdict' not in page.locator('main').inner_text()
        nav('Analytics').click()
        expect(page.get_by_text('Play your first league game to see shooting', exact=False)).to_be_visible()
        if club == 'Orlando Comets':
            nav('Draft Room').click()
            expect(page.get_by_text('The draft opens after the NABL Finals.')).to_be_visible()
            expect(button('Run lottery and open draft')).to_be_disabled()
            rules = page.get_by_text('Lottery rules', exact=True)
            rules.click()
            expect(page.get_by_role('status', name='Active lottery weights')).to_be_visible()
            nav('College Basketball').click()
            expect(page.get_by_text('College competition rules', exact=True)).to_be_visible()
            button('Prospect board').click()
            expect(page.get_by_text('Eligible players must still meet the draft entry rules.', exact=False)).to_be_visible()
        # After one game the margin chart has a single bar. Its zero line runs the length of the chart.
        nav('Dashboard').click()
        button('Quick Sim My Next Game').click()
        nav('Analytics').click()
        assert page.locator('.analytics-margin-axis').bounding_box()['width'] >= 300, page.locator('.analytics-margin-axis').bounding_box()
        expect(page.locator('.analytics-margin-strip rect title')).to_have_text(re.compile(r'^(Won|Lost) by \d+$'))
        assert page.evaluate(CLIPPED) == [], (club, 'Analytics after a game', page.evaluate(CLIPPED))
        page.reload()
        button('Continue').click()
        expect(page.locator('.gm-club-header')).to_be_visible()
        assert not errors, errors
        page.close()
    browser.close()
    print('Bristol and Orlando: career setup, quotes, no stretched action or cut-off label on any page, month toolbars and match '
          'instructions in one row, staff leads above their advisers, season summary, analytics before and after a game, and reload. '
          'Orlando draft and college checks passed.')
