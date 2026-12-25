"""A Bristol role dispute, trade enquiry and reconciliation, all through the GM UI."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1470, 'height': 990}, reduced_motion='reduce', accept_downloads=True)
    errors = []
    page.set_default_timeout(60000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173/'))

    def button(label):
        return page.get_by_role('button', name=label, exact=True)

    def click(label):
        button(label).click()

    def resume():
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
        page.reload()
        click('Continue')

    def advance():
        click('Dashboard')
        click('Quick Sim My Next Game')
        click('Dressing room')
        click('Meet Ruben Scott')

    def capture(name, area=None):
        if os.getenv('SCREENSHOT_DIR'):
            page.evaluate('document.fonts.ready')
            (area or page).screenshot(path=Path(os.environ['SCREENSHOT_DIR']) / (name + '.png'), animations='disabled')

    click('New GM Career'); click('Confirm manager profile')
    click('View club offer: Bristol Breakers')
    page.get_by_label('Career name').fill('Bristol dressing room')
    click('Accept job')
    click('Dressing room')
    click('Meet Kai Mercer')
    capture('opening')
    for width in [375, 320]:
        page.set_viewport_size({'width': width, 'height': 812})
        expect(page.get_by_label('Meet with')).to_be_visible()
        assert page.locator('.room-meeting').evaluate('el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth')
    page.set_viewport_size({'width': 1470, 'height': 990})
    click('Pair players')
    click('Promise 24 MPG')
    click('Meet Ruben Scott')
    click('Promise 8 MPG')
    click('Open Tactics')
    page.get_by_role('button',name='Manual minutes',exact=True).click()
    minutes = page.get_by_label('Ruben Scott expected minutes')
    minutes.fill('0')
    advance()
    resume()
    click('Dressing room')
    click('Meet Ruben Scott')
    review = page.locator('.room-talk')
    expect(review).to_contain_text('1 of 3 games')
    capture('progress', review)
    for _ in range(2):
        advance()
    expect(review).to_contain_text('Transfer request')
    capture('request')
    click('Explore trade')
    expect(page.get_by_label('Offer player').locator('option:checked')).to_contain_text('Ruben Scott')
    click('Contracts')
    row = page.locator('.contract-row').filter(has_text='Ruben Scott')
    expect(row).to_contain_text('Renewals on hold')
    expect(row.get_by_role('button', name='Renew', exact=True)).to_have_count(0)
    if os.getenv('DRESSING_ROOM_EXPORT'):
        click('Main menu')
        click('Load Game')
        with page.expect_download() as download:
            click('Export Bristol dressing room')
        download.value.save_as(os.environ['DRESSING_ROOM_EXPORT'])
    resume()
    click('Dressing room')
    click('Meet Kai Mercer')
    capture('pair', page.locator('.room-meeting'))
    page.locator('button.gm-phone-quick').filter(has_text='Email').click()
    page.locator('.gm-mail-list button').filter(has_text='Ruben Scott').filter(has_text='Transfer request').first.click()
    capture('mail', page.locator('.gm-phone-dialog'))
    click('Open one-to-one')
    expect(page.locator('.room-bio h3')).to_have_text('Ruben Scott')
    expect(review).to_contain_text('Transfer request')
    click('Promise 8 MPG')
    click('Open Tactics')
    page.get_by_role('button',name='Manual minutes',exact=True).click()
    minutes.fill('24')
    for _ in range(6):
        advance()
        if 'Transfer request withdrawn' in review.inner_text():
            break
    expect(review).to_contain_text('Transfer request withdrawn')
    capture('withdrawn', page.locator('.room-meeting'))
    resume()
    click('Contracts')
    expect(row.get_by_role('button', name='Negotiate')).to_be_enabled()
    assert not errors, errors
    print('The saved role review led to a transfer request, a trade enquiry and a successful return to negotiations.')
