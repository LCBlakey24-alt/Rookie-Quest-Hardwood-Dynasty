"""Find a foreign job from the British league, compare saved clubs and start that career."""
import os
import re

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1500, 'height': 900}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    button('New GM Career').click(); button('Confirm manager profile').click()
    search = page.get_by_role('searchbox', name='Search all clubs')
    cards = page.locator('.team-select-card')
    shortlist = page.get_by_role('button', name=re.compile(r'^Shortlist \d+$'))
    button('Shortlist Bristol Breakers').click()
    search.fill('nabl')
    expect(cards).to_have_count(18)
    load_more = button('Show more clubs')
    load_more.focus()
    load_more.press('Enter')
    expect(cards).to_have_count(30)
    expect(cards.nth(18).locator('[data-club-offer]')).to_be_focused()
    search.fill('missing-city-name')
    expect(page.get_by_role('status')).to_contain_text('No matching clubs')
    search.fill('malaga')
    expect(cards).to_have_count(1)
    button('Shortlist Málaga Mareas').click()
    search.fill('comets orlando')
    button('Shortlist Orlando Comets').click()
    offer = button('View club offer: Orlando Comets')
    offer.click()
    expect(page.locator('.offer-competition')).to_have_text('NABL · GM job offer')
    expect(page.get_by_role('region', name='Opening budget')).to_contain_text('$')
    button('Back to clubs').click()
    expect(offer).to_be_focused()
    expect(search).to_have_value('comets orlando')
    shortlist.click()
    expect(cards).to_have_count(3)
    expect(page.locator('.competition-choice[aria-pressed=true]')).to_have_count(0)
    for club, unit in [('Bristol Breakers', '£'), ('Málaga Mareas', '€'), ('Orlando Comets', '$')]:
        card = cards.filter(has=button(f'Shortlist {club}'))
        expect(card.locator('dl')).to_contain_text('Room for new wages')
        expect(card.locator('dd').nth(1)).to_contain_text(unit)
    page.evaluate('document.fonts.ready')
    if screenshot := os.getenv('SHORTLIST_SCREENSHOT'):
        page.evaluate('window.scrollTo(0, 0)')
        page.screenshot(path=screenshot)
    for width in (390, 320):
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.reload()
    button('New GM Career').click(); button('Confirm manager profile').click()
    shortlist.click()
    expect(cards).to_have_count(3)
    for club in ['Orlando Comets', 'Bristol Breakers', 'Málaga Mareas']:
        button(f'Shortlist {club}').click()
    expect(page.get_by_role('status')).to_contain_text('Your shortlist is empty')
    expect(shortlist).to_be_focused()
    search.fill('comets orlando')
    offer.click()
    button('Accept job').click()
    expect(page.locator('.gm-club-header .league-mark')).to_have_attribute('src', '/league-marks/nabl.svg')
    expect(page.locator('.gm-club-header')).to_contain_text('Orlando')
    assert not errors, errors
    browser.close()
    print('World club search, comparison, persistence, mobile layout and cross-league offer passed.')
