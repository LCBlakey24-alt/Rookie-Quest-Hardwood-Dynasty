"""Check inbox priorities and office ordering in a disposable Bristol save."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 1280, 'height': 840})
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4182'))
    button = lambda exact: page.get_by_role('button', name=exact, exact=True)
    nav = lambda exact: page.get_by_role('navigation', name='Main navigation').get_by_role('button', name=exact, exact=True)
    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    nav('Inbox').click()
    expect(page.locator('.gm-inbox-item').filter(has_text='League position:')).to_have_count(0)
    expect(page.locator('.gm-inbox-next').get_by_role('button', name='Review tactics')).to_be_visible()
    # The recommended action is a button under its text, not a bar across the card.
    assert page.locator('.gm-inbox-next').get_by_role('button', name='Review tactics').bounding_box()['width'] < 400
    expect(page.get_by_text('No urgent decisions', exact=True)).to_be_visible()
    # The footnote explains the dash, so it shows only while a row has one.
    nav('Development').click()
    footnote = page.get_by_text('No development record for the latest match.', exact=False)
    gains = page.locator('table.development-data tbody tr td:last-child')
    dashes = lambda: gains.evaluate_all('cells => cells.filter(cell => cell.textContent === "—").length')
    assert dashes() == gains.count() > 0, (dashes(), gains.count())
    expect(footnote).to_have_count(1)
    nav('Dashboard').click()
    button('Quick Sim My Next Game').click()
    nav('Development').click()
    assert dashes() < gains.count(), 'Nobody has a development record after a game'
    expect(footnote).to_have_count(1 if dashes() else 0)
    nav('Inbox').click()
    result = page.locator('.gm-inbox-item').filter(has_text='View results')
    expect(result).to_have_count(1)
    expect(result.get_by_text('Urgent', exact=True)).to_have_count(0)
    expect(result.get_by_text('Due R', exact=False)).to_have_count(0)
    expect(page.locator('.gm-inbox-next').get_by_role('button', name='View results')).to_have_count(0)
    nav('Board & Finance').click()
    budget = page.get_by_role('heading', name='Player payroll budget')
    arena = page.get_by_role('heading', name='Arena operations')
    expect(budget).to_be_visible()
    expect(arena).to_be_visible()
    assert budget.bounding_box()['y'] < arena.bounding_box()['y']
    expect(page.get_by_text('Estimated Transfer Pot', exact=True)).to_have_count(0)
    browser.close()
