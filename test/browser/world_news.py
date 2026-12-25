"""Check background headlines and sourced league reference via the real GM menu."""
import os
from playwright.sync_api import expect, sync_playwright

def button(view, label):
    return view.get_by_role('button', name=label, exact=True)

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                     args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:8831/'))
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'View club offer: Bristol Breakers').click()
    button(page, 'Accept job').click()

    def news():
        page.get_by_role('button', name=r'Email', exact=False).filter(has_text='Email').first.click()
        phone = page.get_by_role('dialog', name='GM phone')
        button(phone, 'News').click()
        button(phone, 'World news').click()
        return phone

    phone = news()
    expect(phone.get_by_text('No international reports', exact=False)).to_be_visible()
    button(phone, 'Close phone').click()
    button(page, 'Quick Sim My Next Game').click()
    phone = news()
    scoreboard = phone.get_by_role('article', name='Selected results from other leagues')
    expect(scoreboard.get_by_role('listitem')).to_have_count(4)
    first = scoreboard.inner_text()
    assert all(league in first for league in ('NABL', 'GBL', 'JPL', 'OPS')) or first.count('Round ') == 4
    button(phone, 'Close phone').click()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button(page, 'Continue').click()
    phone = news()
    scoreboard = phone.get_by_role('article', name='Selected results from other leagues')
    assert scoreboard.inner_text() == first
    button(phone, 'Close phone').click()
    button(page, 'Dashboard').click()
    button(page, 'Quick Sim My Next Game').click()
    phone = news()
    assert phone.get_by_role('article', name='Selected results from other leagues').inner_text() != first
    button(phone, 'Close phone').click()

    button(page, 'League').click()
    page.get_by_text('How each league is run', exact=True).click()
    reference = page.get_by_label('How each league is run')
    selector = reference.get_by_role('combobox', name='Competition')
    expect(selector.locator('option')).to_have_count(17)
    selector.select_option('NABL')
    expect(reference).to_contain_text('three-quarters of all governors')
    selector.select_option('JPL')
    expect(reference).to_contain_text('attendance, turnover and venue standards')
    selector.select_option('IB2')
    expect(reference).to_contain_text('go up to the Iberian Basketball League')
    # The fictional leagues do not point players at real ones.
    expect(reference.get_by_role('link')).to_have_count(0)
    assert not errors, errors
    print('Four outside-league headlines advanced with play, stayed identical after reload, and 17 league descriptions were available.')
