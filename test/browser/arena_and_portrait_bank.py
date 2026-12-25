"""Exercise a paid home event across a halftime reload and a rookie signing with a curated headshot."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1366, 'height': 900}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:3000'))
    def button(label):
        return page.get_by_role('button', name=label, exact=True)
    def reload_gm():
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
        page.reload()
        button('Continue').click()
    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    button('Board & Finance').click()
    office = page.get_by_role('region', name='Arena operations')
    office.get_by_role('button', name='Seating').click()
    page.get_by_label('Explore installation level').select_option('3')
    button('Install for £27,000').click()
    expect(office).to_contain_text('£58,000')
    expect(office).to_contain_text('2,700')
    expect(button('Installed')).to_be_disabled()
    expect(office.locator('.venue-item img')).to_have_js_property('complete', True)
    if dest := os.getenv('ARENA_SCREENSHOT'):
        office.screenshot(path=dest)
    button('Event nights').click()
    page.get_by_label('Choose event night').select_option('throwback')
    button('Book for £7,500').click()
    expect(office).to_contain_text('£50,500')
    expect(button('Booked for this game')).to_be_disabled()
    reload_gm()
    button('Board & Finance').click()
    expect(office).to_contain_text('£50,500')
    button('Event nights').click()
    if dest := os.getenv('EVENTS_SCREENSHOT'):
        office.screenshot(path=dest)
    button('Dashboard').click()
    for _ in range(8):
        home = page.locator('.gm-fixture-club').filter(has=page.get_by_text('Home', exact=True))
        if 'Bristol' in home.locator('.club-wordmark').text_content():
            break
        button('Quick Sim My Next Game').click()
        button('Dashboard').click()
    else:
        raise AssertionError('Managed home game missing')
    button('Sim to Half-Time').click()
    expect(page.get_by_text('2,700 seats · Throwback night')).to_be_visible()
    page.get_by_text('Inside the arena', exact=True).click()
    expect(page.locator('.arena-interior figure')).to_have_count(6)
    expect(page.locator('.arena-interior')).to_contain_text('Contour seats')
    reload_gm()
    expect(page.get_by_text('2,700 seats · Throwback night')).to_be_visible()
    button('Keep Plan').click()
    button('Board & Finance').click()
    receipt = page.get_by_label('Last arena night')
    expect(receipt).to_contain_text('Throwback night')
    text = receipt.inner_text()
    reload_gm()
    button('Board & Finance').click()
    expect(receipt).to_have_text(text, use_inner_text=True)
    button('Event nights').click()
    page.get_by_label('Choose event night').select_option('throwback')
    expect(button('Book for £7,500')).to_be_enabled()
    button('Main menu').click()
    button('Solo Player Career').click()
    expect(page.locator('.solo-faces button')).to_have_count(6)
    expect(page.get_by_label('Portrait number')).to_have_count(0)
    button('Headshot 2').click()
    page.get_by_label('Player name').fill('River Ellis')
    button('Sign rookie contract').click()
    page.reload()
    button('Solo Player Career').click()
    page.get_by_role('button', name='River Ellis', exact=False).click()
    button('Change headshot').click()
    expect(button('Headshot 2')).to_have_attribute('aria-pressed','true')
    button('Headshot 6').click()
    button('Save headshot').click()
    expect(page.locator('.solo-card image').first).to_have_attribute('href', '/art/portraits/rookies/6.webp')
    # A player signed in the previous gallery build keeps that chosen face across games.
    page.evaluate("""() => {
      const key=Object.keys(localStorage).find(k=>k.startsWith('hardwood-solo-v1:'));
      const save=JSON.parse(localStorage[key]);save.face=999999;localStorage[key]=JSON.stringify(save);
    }""")
    page.reload()
    button('Solo Player Career').click()
    page.get_by_role('button', name='River Ellis', exact=False).click()
    expect(page.locator('.solo-card svg[data-portrait-key^="studio-bank1-"] image[href^="blob:"]')).to_have_count(1)
    button('Train & simulate fixture').click()
    expect(page.get_by_label('Latest player result')).to_be_visible()
    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':800})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors, errors
    browser.close()
    print('Arena purchase, paid event, halftime reload, repeat booking and curated solo headshots passed.')
