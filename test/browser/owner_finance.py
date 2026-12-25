"""Exercise a completed BSBL season, its GM phone letter, and a reload."""
import os
import re
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1280, 'height':800})
    page.set_default_timeout(20000)
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(os.environ.get('GAME_URL', 'http://127.0.0.1:48929/'), wait_until='domcontentloaded', timeout=60000)
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        button(name).click()
    if button('GM Office').is_visible():
        button('GM Office').click()
    if button('Match preview').is_visible():
        button('Match preview').click()
    page.get_by_text('Simulation shortcuts', exact=True).click()
    page.get_by_label('Select simulation target').select_option('Season End')
    button('Simulate To Key Event').click()
    start = button('Start Season 2')
    expect(start).to_be_visible(timeout=65000)
    if not start.is_enabled():
        button('Contracts').click()
        page.locator('.contract-row').filter(has_text='Ruben Scott').get_by_role('button', name='Renew').click()
        button('Summary').click()
    expect(start).to_be_enabled()
    start.click()

    phone = page.get_by_role('dialog', name='GM phone')
    subject = 'Season 1 financial review and new budget'
    mail = phone.get_by_role('button', name=re.compile(subject))
    page.get_by_role('button', name=re.compile(r'^Email(?:,|$)')).click()
    expect(mail).to_have_count(1)
    mail.click()
    expect(phone.get_by_role('heading', name=subject)).to_be_visible()
    expect(phone.get_by_text('not total profit or loss', exact=False)).to_be_visible()
    phone.get_by_role('button', name='Close phone').click()
    button('Board & Finance').click()
    expect(page.get_by_text('Annual owner review · Season 1', exact=True)).to_be_visible()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload(wait_until='domcontentloaded', timeout=60000)
    button('Continue').click()
    page.get_by_role('button', name=re.compile(r'^Email(?:,|$)')).click()
    expect(mail).to_have_count(1)
    assert not mail.get_attribute('aria-label').startswith('Unread.')
    print('Full Bristol season: annual finance email and Board copy appeared once, and email read state survived reload.')
    browser.close()
