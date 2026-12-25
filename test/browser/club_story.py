"""A question in Results follows the GM into the phone, record book and dossier."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1512, 'height': 1024}, reduced_motion='reduce')
    page.set_default_timeout(35000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def check(node, filename):
        expect(node).to_be_visible()
        if os.getenv('SCREENSHOT_DIR'):
            node.screenshot(path=Path(os.environ['SCREENSHOT_DIR']) / (filename + '.png'))
        page.set_viewport_size({'width': 360, 'height': 800})
        assert node.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), filename
        page.set_viewport_size({'width': 1512, 'height': 1024})

    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job',
                 'Quick Sim My Next Game', 'Results'):
        button(name).click()
    interview = page.locator('.club-interview')
    interview.locator('summary').click()
    expect(interview.get_by_role('button')).to_have_count(3)
    name = interview.locator('.guest-line strong').inner_text()
    choice = interview.get_by_role('button').last
    quote = choice.inner_text()
    assert name in quote
    check(interview, 'interview')
    choice.click()
    expect(interview.locator('blockquote')).to_contain_text(quote)
    expect(interview.locator('.studio-response')).to_contain_text(name)
    trust = interview.locator('.studio-response').inner_text().split('Trust ')[-1]
    check(interview, 'reaction')
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('Results').click()
    interview.locator('summary').click()
    expect(interview.locator('blockquote')).to_contain_text(quote)
    expect(interview.get_by_role('button')).to_have_count(0)

    button('GM Office').click()
    button('Phone').click()
    phone = page.get_by_role('dialog', name='GM phone')
    phone.get_by_role('button', name='Texts').first.click()
    phone.get_by_role('button', name=name).first.click()
    thread = phone.get_by_role('region', name='Conversation with ' + name)
    expect(thread).to_contain_text('Trust ' + trust)
    check(phone, 'club-phone')
    button('Close phone').click()
    button('Roster').first.click()
    button(name).click()
    expect(page.locator('.gm-profile-identity')).to_contain_text('Trust ' + trust)
    expect(page.locator('.player-ledger')).to_contain_text('1 GP')
    check(page.locator('.gm-profile'), 'dossier')
    button('Dashboard').click()
    button('Quick Sim My Next Game').click()
    button('Summary').click()
    book = page.locator('.club-record-book')
    book.locator('summary').click()
    expect(book.locator('.story-match').first).to_be_visible()
    check(book, 'record-book')
    button('Milestones').click()
    expect(book).to_contain_text('Longest winning streak')
    button('Press archive').click()
    book.locator('.story-quotes summary').click()
    expect(book.locator('blockquote')).to_contain_text(quote)
    check(book, 'archive')
    assert not errors, errors
    print('Saved interview, text, trust, player totals and club book verified for', name)
    browser.close()
